import { readCurrencyDefinitions } from "../../domain/currency";
import type { CurrencyFile } from "../../domain/currency";
import { isMetaRecords } from "../../domain/meta-records";
import { validateChange } from "../../domain/transaction-action";
import { currenciesFrom } from "../storage/currency-metadata";
import type { EventRecord } from "../storage/event-record";
import type { LedgerSnapshot } from "../storage/store";
import type { EventSyncState, MetaSyncState } from "../storage/sync-state";
import { remoteShape } from "../ledger/events";
import { validateEvents } from "../ledger/remote-event";
import type { Events, RemoteEvent } from "../ledger/remote-event";
import type { EventChunk } from "./event-chunk";
import type { LogSync, RemoteFile, SyncRemote } from "./remote";
import { capacity, eventStart, isEventSyncState, metadataType } from "./layout";
import { hashVersion, RemoteVersionChanged, sameTag, strongTag } from "./versions";
import { emptyRemoteMetadata, metadataGroup } from "./metadata-sync";
import type { RemoteMetadata } from "./metadata-sync";

export interface Chunk extends EventChunk {
  file: string;
  version: string;
  etag: string | null;
  contentVersion?: string;
}

export interface RemoteView {
  chunks: Chunk[];
  nextIndex: number;
  events: Map<string, EventRecord & { status: "uploaded" }>;
  metaVersions: MetaSyncState[];
  metadata: ReadonlyMap<string, RemoteMetadata>;
  currencies?: CurrencyFile;
}

async function readResource(dav: SyncRemote, file: RemoteFile, log: LogSync) {
  const { text, etag: received } = await dav.get(file.name);
  const listed = file.etag;
  const agrees = !listed || (!!received && sameTag(listed, received));
  if (!agrees && listed) {
    const fresh = (await dav.list()).find(({ name }) => name === file.name);
    if (!fresh?.etag || !sameTag(listed, fresh.etag)) {
      throw new RemoteVersionChanged(`Remote version changed during download: ${file.name}`);
    }
    log("Verified listing version after GET", { file: file.name, listed, received });
  }
  const contentVersion = await hashVersion(text);
  return {
    text,
    version: listed ?? received ?? contentVersion,
    etag: agrees ? strongTag(received) : null,
    contentVersion,
  };
}

async function readMeta(dav: SyncRemote, files: readonly RemoteFile[], log: LogSync) {
  const metaVersions: MetaSyncState[] = [];
  const metadata = new Map<string, RemoteMetadata>();
  for (const file of files) {
    const { name, collection } = file;
    const type = metadataType(name);
    if (collection || !type || type === "system") continue;
    const { text, version, etag, contentVersion } = await readResource(dav, file, log);
    const data: unknown = JSON.parse(text);
    if (!isMetaRecords(data)) {
      throw new Error(`Metadata file must contain a keyed JSON object: ${name}`);
    }
    metaVersions.push({ file: `meta-${type}`, version });
    log("Read metadata", { file: name, version, keys: Object.keys(data) });
    const group = metadataGroup(type);
    const prior = metadata.get(group) ?? emptyRemoteMetadata;
    metadata.set(group, type === group ? { ...prior, current: data, base: etag ?? contentVersion }
      : { ...prior, legacy: data });
  }
  return { metaVersions, metadata };
}

async function readChunk(
  dav: SyncRemote, file: RemoteFile, start: number, state: EventSyncState | undefined, currencies: CurrencyFile,
  cached: ReadonlyMap<number, RemoteEvent>, needsFreshContent: boolean, log: LogSync,
): Promise<Chunk> {
  if (!needsFreshContent && file.etag && state?.version && sameTag(file.etag, state.version)) {
    const previous = Array.from({ length: state.length }, (_, i) => cached.get(start + i));
    if (previous.every((row) => row !== undefined)) {
      const version = file.etag;
      log("Reuse same-version block", { file: file.name, version, length: state.length });
      return { file: file.name, start, version, etag: null, entries: previous };
    }
  }

  const { text, etag, version, contentVersion } = await readResource(dav, file, log);
  let entries: Events;
  try {
    entries = validateEvents(JSON.parse(text), currencies);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    throw new Error(`WebDAV GET did not return valid JSON for ${file.name}. Check the logged response body.`, { cause: error });
  }
  return {
    file: file.name, start, version, etag, contentVersion, entries,
  };
}

export async function download(dav: SyncRemote, files: RemoteFile[], local: LedgerSnapshot, log: LogSync): Promise<RemoteView> {
  const { metaVersions, metadata } = await readMeta(dav, files, log);
  const currencyDoc = metadata.get("currency");
  const currencies = currencyDoc && readCurrencyDefinitions(currencyDoc.current);
  const definitions = currencies ?? currenciesFrom(local.meta);
  const currencyVersion = metaVersions.find(({ file }) => file === "meta-currency")?.version;
  const previousCurrencyVersion = local.syncState.find(({ file }) => file === "meta-currency")?.version ?? undefined;
  const currencyChanged = currencyVersion && previousCurrencyVersion ? !sameTag(currencyVersion, previousCurrencyVersion)
    : currencyVersion !== previousCurrencyVersion;
  const eventStates = new Map(local.syncState.filter(isEventSyncState).map((state) => [state.file, state]));
  const listing = files.flatMap((file) => {
    const start = eventStart(file.name);
    return file.collection || start === undefined ? [] : [{ file, start }];
  })
    .sort((a, b) => a.start - b.start);
  const cached = new Map(local.events.filter((event) => event.status === "uploaded")
    .map((event) => [event.index, remoteShape(event)]));
  const chunks: Chunk[] = [];
  const events = new Map<string, EventRecord & { status: "uploaded" }>();
  let nextIndex = 0;

  log("Compare file versions", { remote: listing.map(({ file }) => file), local: local.syncState });
  for (const { file, start } of listing) {
    if (!Number.isSafeInteger(start) || start !== nextIndex || start % capacity !== 0) {
      throw new Error(`Expected a contiguous block starting at ${nextIndex}, found ${file.name}.`);
    }
    const state = eventStates.get(file.name);
    const needsFreshContent = state?.uploadBaseVersion !== undefined
      || (file === listing.at(-1)?.file && local.events.some(({ status }) => status !== "uploaded"));
    const chunk = await readChunk(dav, file, start, state, definitions, cached, needsFreshContent, log);
    if (chunk.entries.length > capacity) {
      throw new Error(`Block must contain at most ${capacity} events: ${file.name}`);
    }
    chunks.push(chunk);
    for (const [offset, event] of chunk.entries.entries()) {
      if (events.has(event.id)) throw new Error(`Event ID occurs twice in remote history: ${event.id}`);
      if (currencyChanged && chunk.contentVersion === undefined) {
        for (const change of event.changes) validateChange(change, definitions);
      }
      events.set(event.id, { ...event, status: "uploaded", index: start + offset });
    }
    nextIndex += chunk.entries.length;
  }

  const applied = [...eventStates.values()].filter(({ version }) => version !== null);
  const actual = new Map(chunks.map(({ file, version }) => [file, version]));
  const firstChanged = [...new Set([
    ...chunks.filter(({ file, version }) => !applied.some((row) => row.file === file && row.version && sameTag(row.version, version))).map(({ file }) => file),
    ...applied.filter(({ file }) => !actual.has(file)).map(({ file }) => file),
  ])].sort((a, b) => (eventStart(a) ?? Infinity) - (eventStart(b) ?? Infinity))[0];
  log("Download comparison complete", { firstChanged, nextIndex, files: chunks.map(({ file, version, start, entries }) => ({
    file, version, start, length: entries.length,
  })) });
  return { chunks, nextIndex, events, metaVersions, currencies, metadata };
}
