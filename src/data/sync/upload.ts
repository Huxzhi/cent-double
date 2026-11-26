import type { Events } from "../ledger/remote-event";
import { validateChange } from "../../domain/transaction-action";
import { currenciesFrom } from "../storage/currency-metadata";
import type { EventRecord } from "../storage/event-record";
import type { LedgerStore } from "../storage/store";
import { compactPending, remoteShape } from "../ledger/events";
import type { Chunk, RemoteView } from "./download";
import { capacity, fileFor, isEventSyncState } from "./layout";
import type { LogSync, SyncRemote } from "./remote";
import { RemoteRequestError } from "./remote";
import { hashVersion, RemoteVersionChanged, sameTag, strongTag } from "./versions";

export interface Batch {
  file: string;
  base: string | null;
  entries: Events;
  outgoing: Events;
  indices: number[];
  retry: boolean;
}

function matchesUploadBase(chunk: Chunk | undefined, base: string | null) {
  if (base === null) return chunk === undefined;
  if (!chunk) return false;
  if (!strongTag(base)) return chunk.contentVersion === base;
  return chunk.etag ? chunk.etag === base : sameTag(chunk.version, base);
}

function buildBatch(remote: RemoteView, selected: readonly EventRecord[], base: string | null, retry = false): Batch {
  const file = fileFor(remote.nextIndex);
  const prefix = remote.chunks.find((chunk) => chunk.file === file)?.entries ?? [];
  const entries = selected.map(remoteShape);
  return {
    file, base, entries, retry, outgoing: [...prefix, ...entries],
    indices: entries.map((_, i) => remote.nextIndex + i),
  };
}

export async function prepareBatch(store: LedgerStore, remote: RemoteView, log: LogSync): Promise<Batch | undefined> {
  const state = await store.read();
  const definitions = remote.currencies ?? currenciesFrom(state.meta);
  const uploading = state.events.filter((event) => event.status === "uploading").sort((a, b) => a.index - b.index);
  if (uploading.length) {
    const file = fileFor(remote.nextIndex);
    const stored = state.syncState.filter(isEventSyncState).find((row) => row.file === file);
    const chunk = remote.chunks.find((chunk) => chunk.file === file);
    if (!stored || stored.uploadBaseVersion === undefined
      || !matchesUploadBase(chunk, stored.uploadBaseVersion)
      || !uploading.every((event, offset) => event.index === remote.nextIndex + offset && fileFor(event.index) === file)) {
      throw new Error("The previous upload is unresolved. Its original remote file or position can no longer be verified for retry.");
    }
    for (const event of uploading) for (const change of event.changes) validateChange(change, definitions);
    const batch = buildBatch(remote, uploading, stored.uploadBaseVersion, true);
    log("Retry previous reserved batch", { file, base: batch.base, indices: batch.indices, entries: batch.entries });
    return batch;
  }

  if (!state.events.some(({ status }) => status === "pending")) return;
  const file = fileFor(remote.nextIndex);
  const chunk = remote.chunks.find((entry) => entry.file === file);
  const base = chunk?.etag ?? chunk?.contentVersion ?? null;
  if (chunk && base === null) throw new Error(`The latest content of ${file} must be downloaded before an append.`);

  const reservation = await store.update((local) => {
    const { kept, discarded } = compactPending(local.events);
    const slots = capacity - (remote.nextIndex % capacity);
    const selected = kept.slice(0, slots);
    for (const event of selected) for (const change of event.changes) validateChange(change, definitions);
    const batch = buildBatch(remote, selected, base);
    const discardedIds = new Set(discarded);
    const reserved = new Map(selected.map((event, index) => [event.id, batch.indices[index]]));
    local.events = local.events.filter(({ id }) => !discardedIds.has(id)).map((event) => {
      const index = reserved.get(event.id);
      return index === undefined ? event : { ...remoteShape(event), status: "uploading", index };
    });
    const applied = local.syncState.filter(isEventSyncState).find((row) => row.file === file);
    local.syncState = local.syncState.filter((row) => row.file !== file);
    local.syncState.push(applied?.version
      ? { ...applied, uploadBaseVersion: base }
      : { file, version: null, length: 0, uploadBaseVersion: base });
    return { batch, discarded };
  });

  log("Compact pending operations", { discarded: reservation.discarded });
  const { batch } = reservation;
  log("Reserve upload indices", { file: batch.file, base, indices: batch.indices, entries: batch.entries });
  return batch;
}

export async function writeFile(dav: SyncRemote, file: string, text: string, base: string | null, log: LogSync) {
  if (base !== null && !strongTag(base)) {
    const current = await dav.get(file).catch((error: unknown) => {
      if (error instanceof RemoteRequestError && error.status === 404) {
        throw new RemoteVersionChanged(`Remote file disappeared before upload: ${file}`, { cause: error });
      }
      throw error;
    });
    if (await hashVersion(current.text) !== base) {
      throw new RemoteVersionChanged(`Remote content changed before upload: ${file}`);
    }
    log("Single-writer PUT after content check", { file, version: base }, "warn");
  }
  await dav.put(file, text, base);
}
