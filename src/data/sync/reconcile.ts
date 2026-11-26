import type { EventRecord } from "../storage/event-record";
import type { EventSyncState } from "../storage/sync-state";
import type { LedgerStore, MetaRow } from "../storage/store";
import { equalEvents, remoteShape } from "../ledger/events";
import type { RemoteView } from "./download";
import type { LogSync, SyncRemote } from "./remote";
import { fileFor, isEventSyncState } from "./layout";
import { strongTag } from "./versions";
import { applyMetadata } from "./metadata-sync";

const directoryKey = "webdavDirectory";

export function remoteBinding(meta: readonly MetaRow[]): string | undefined {
  const value = meta.find(({ type, key }) => type === "system" && key === directoryKey)?.value;
  return typeof value === "string" ? value : undefined;
}

function baseInvalidated(remote: RemoteView, state: EventSyncState) {
  const chunk = remote.chunks.find(({ file }) => file === state.file);
  const base = state.uploadBaseVersion;
  if (base === null) return !!chunk;
  // A changed file cannot invalidate a PUT that was sent without a precondition.
  if (!strongTag(base ?? null)) return false;
  if (!chunk) return true;
  return !!chunk.etag && chunk.etag !== base;
}

export async function applyDownload(store: LedgerStore, dav: SyncRemote, remote: RemoteView, log: LogSync, rejected?: string) {
  const result = await store.update((local) => {
    const oldBatch = local.syncState.filter(isEventSyncState).find(({ uploadBaseVersion }) => uploadBaseVersion !== undefined);
    const rolledBack: string[] = [];
    const confirmed: { id: string; index: number }[] = [];
    const retainBatch = oldBatch && rejected !== oldBatch.file && !baseInvalidated(remote, oldBatch);
    const unknown: EventRecord[] = [];
    for (const event of local.events) {
      if (event.status === "uploaded") continue;
      const match = remote.events.get(event.id);
      if (match) {
        if (!equalEvents(event, match)) throw new Error(`Remote event ID has different content: ${event.id}`);
        confirmed.push({ id: match.id, index: match.index });
        continue;
      }
      if (event.status === "uploading") {
        if (!oldBatch || fileFor(event.index) !== oldBatch.file) throw new Error("Upload state does not match its reserved file.");
        if (!retainBatch) {
          rolledBack.push(event.id);
          unknown.push({ ...remoteShape(event), status: "pending", index: null });
          continue;
        }
      }
      unknown.push(event);
    }

    local.events = [...remote.events.values(), ...unknown];
    local.meta = [
      ...applyMetadata(local.meta, remote.metadata),
      { type: "system", key: directoryKey, value: dav.directory },
    ];
    const eventState: EventSyncState[] = remote.chunks.map(({ file, version, entries }) => ({ file, version, length: entries.length }));
    if (oldBatch && retainBatch && unknown.some(({ status }) => status === "uploading")) {
      const uploadBaseVersion = oldBatch.uploadBaseVersion!;
      const index = eventState.findIndex(({ file }) => file === oldBatch.file);
      if (index >= 0) eventState[index] = { ...eventState[index], uploadBaseVersion };
      else eventState.push({ file: oldBatch.file, version: null, length: 0, uploadBaseVersion });
    }
    local.syncState = [...eventState, ...remote.metaVersions];
    return { confirmed, rolledBack, syncState: local.syncState, retainedLocal: unknown.length };
  });

  log("Commit remote events and rebuild projection", {
    received: remote.events.size, nextIndex: remote.nextIndex, ...result,
  }, "success");
  if (result.rolledBack.length) log("Release stale reservation and return events to pending", result.rolledBack, "warn");
}
