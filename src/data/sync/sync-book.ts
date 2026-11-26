import type { CurrencyFile } from "../../domain/currency";
import type { MetaRecords } from "../../domain/meta-records";
import { referencedCurrencies } from "../../domain/transaction-action";
import { currenciesFrom } from "../storage/currency-metadata";
import type { EventRecord } from "../storage/event-record";
import type { LedgerStore, MetaRow } from "../storage/store";
import { download } from "./download";
import type { RemoteView } from "./download";
import { applyDownload, remoteBinding } from "./reconcile";
import type { LogSync, SyncRemote } from "./remote";
import { RemoteRequestError } from "./remote";
import { prepareBatch, writeFile } from "./upload";
import type { Batch } from "./upload";
import { RemoteVersionChanged, strongTag } from "./versions";
import { emptyRemoteMetadata, metadataVisible, nextMetadataUpload } from "./metadata-sync";

function currencyMetadata(meta: readonly MetaRow[], pending: readonly EventRecord[], remote: CurrencyFile | undefined) {
  const used = referencedCurrencies(pending.flatMap(({ changes }) => changes));
  const missing = [...used].filter((key) => !remote || !Object.hasOwn(remote, key));
  if (remote && !missing.length) return;

  const local = currenciesFrom(meta);
  const keys = remote ? missing : [...new Set([...Object.keys(local), ...missing])];
  const patch = Object.fromEntries(keys.map((key) => {
    if (!Object.hasOwn(local, key)) throw new Error(`Missing currency definition: ${key}`);
    const record = meta.find((row) => row.type === "currency" && row.key === key);
    return [key, record?.value ?? local[key]];
  }));
  return { group: "currency", patch };
}

/** Downloads and applies remote events before reserving and verifying local uploads. */
export async function syncBook(store: LedgerStore, dav: SyncRemote, log: LogSync) {
  return store.withSyncLock(async () => {
    log("Start sync", { ledger: store.name, directory: dav.directory });
    const initial = await store.read();
    const bound = remoteBinding(initial.meta);
    if (bound && bound !== dav.directory) throw new Error(`This local ledger is linked to ${bound}. Choose a different ledger name for another directory.`);

    let files = await dav.ensureBook();
    let rejected: string | undefined;
    let awaiting: Batch | undefined;
    let awaitingMetadata: { group: string; patch: MetaRecords } | undefined;
    let failures = 0;
    let downloadRetries = 0;
    let lastRejectedWrite: Error | undefined;
    while (true) {
      let remote: RemoteView;
      try {
        remote = await download(dav, files, await store.read(), log);
      } catch (error) {
        const moved = error instanceof RemoteVersionChanged || (error instanceof RemoteRequestError && error.status === 412);
        if (!moved || ++downloadRetries >= 3) throw error;
        log("Remote changed during download; refresh directory", { message: error.message }, "warn");
        files = await dav.list();
        continue;
      }
      downloadRetries = 0;
      await applyDownload(store, dav, remote, log, rejected);
      if (lastRejectedWrite) throw lastRejectedWrite;
      if (awaitingMetadata) {
        const { group, patch } = awaitingMetadata;
        if (!metadataVisible(patch, remote.metadata.get(group) ?? emptyRemoteMetadata)) {
          throw new Error(`The written meta-${group} records are not visible remotely. Sync again to verify.`);
        }
        log("Verify uploaded metadata", { file: `meta-${group}`, keys: Object.keys(patch) }, "success");
        awaitingMetadata = undefined;
        failures = 0;
      }
      if (awaiting) {
        if (!awaiting.entries.every((event) => remote.events.has(event.id))) {
          throw new Error("The PUT response succeeded but its events are not yet visible remotely. Sync again to verify.");
        }
        log("Verify uploaded event IDs and positions", awaiting.entries.map(({ id }) => ({ id, index: remote.events.get(id)?.index })), "success");
        awaiting = undefined;
        failures = 0;
      }
      rejected = undefined;

      const snapshot = await store.read();
      const pending = snapshot.events.filter(({ status }) => status !== "uploaded");
      const metadata = nextMetadataUpload(snapshot.meta, remote.metadata)
        ?? (pending.length ? currencyMetadata(snapshot.meta, pending, remote.currencies) : undefined);
      if (metadata) {
        const { group, patch } = metadata;
        const { current, base } = remote.metadata.get(group) ?? emptyRemoteMetadata;
        const file = `meta-${group}`;
        log("Publish metadata", { file, keys: Object.keys(patch), base });
        try {
          await writeFile(dav, file, JSON.stringify({ ...current, ...patch }, null, 2), base, log);
          awaitingMetadata = metadata;
        } catch (error) {
          if (!(error instanceof RemoteVersionChanged || error instanceof RemoteRequestError && error.status === 412)) throw error;
          if (++failures >= 3) throw error;
        }
        files = await dav.list();
        continue;
      }
      if (!pending.length) {
        log("Sync complete", { nextIndex: remote.nextIndex, appliedEvents: remote.events.size }, "success");
        return;
      }

      const batch = await prepareBatch(store, remote, log);
      if (!batch) continue;
      log("Assemble complete block", { file: batch.file, length: batch.outgoing.length, appended: batch.entries.length });
      try {
        await writeFile(dav, batch.file, JSON.stringify(batch.outgoing, null, 2), batch.base, log);
        awaiting = batch;
      } catch (error) {
        if (!(error instanceof RemoteVersionChanged) && !(error instanceof RemoteRequestError && error.status === 412)) throw error;
        if (batch.retry && batch.base !== null && !strongTag(batch.base)) throw error;
        rejected = batch.file;
        if (++failures >= 3) lastRejectedWrite = error;
        log("Write precondition rejected; refresh remote before retry", { file: batch.file, message: error.message }, "warn");
      }
      files = await dav.list();
    }
  });
}
