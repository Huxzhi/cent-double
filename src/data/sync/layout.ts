import type { EventSyncState, SyncState } from "../storage/sync-state";

export const capacity = 1000;
const eventPrefix = "events-";
const metadataPrefix = "meta-";

export function fileFor(index: number) {
  return `${eventPrefix}${Math.floor(index / capacity) * capacity}`;
}

export function eventStart(file: string): number | undefined {
  if (!file.startsWith(eventPrefix)) return undefined;
  const suffix = file.slice(eventPrefix.length);
  return /^(0|[1-9]\d*)$/.test(suffix) ? Number(suffix) : undefined;
}

export function isEventSyncState(state: SyncState): state is EventSyncState {
  return "length" in state;
}

export function metadataType(file: string): string | undefined {
  return file.startsWith(metadataPrefix) ? file.slice(metadataPrefix.length) : undefined;
}

export function isLedgerFile(file: string) {
  return file.startsWith(eventPrefix) || file.startsWith(metadataPrefix);
}
