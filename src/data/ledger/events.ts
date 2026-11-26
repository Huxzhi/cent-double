import type { RemoteEvent } from "./remote-event";
import type { EventRecord } from "../storage/event-record";
import { projectEvents } from "./projection";
import { equalJson } from "../json-equal";

export function remoteShape({ id, changes }: RemoteEvent): RemoteEvent {
  return { id, changes };
}

export function equalEvents(a: RemoteEvent, b: RemoteEvent): boolean {
  return a.id === b.id && equalJson(a.changes, b.changes);
}

export function compactPending(events: readonly EventRecord[]) {
  const confirmed = events.filter((row) => row.status === "uploaded");
  const pending = events.filter((row) => row.status === "pending").sort((a, b) => a.id.localeCompare(b.id));
  const current = new Map(projectEvents(confirmed).map((row) => [row.id, row.relatedTransactionIds ?? []]));
  const kept: typeof pending = [];
  const discarded: string[] = [];
  let previous: string | undefined;

  for (const event of pending) {
    let compressibleId: string | undefined;
    if (event.changes.length === 1) {
      const change = event.changes[0];
      const id = change.payload.transactionId;
      const oldRefs = current.get(id) ?? [];
      const newRefs = change.action === "set" ? change.payload.relatedTransactionIds ?? [] : [];
      const changesExistence = current.has(id) !== (change.action === "set");
      const affectsIncoming = changesExistence && [...current.values()].some((refs) => refs.includes(id));
      if (!affectsIncoming && [...oldRefs].sort().join(",") === [...newRefs].sort().join(",")) compressibleId = id;
    }
    if (compressibleId && previous === compressibleId) discarded.push(kept.pop()!.id);
    kept.push(event);
    previous = compressibleId;
    for (const change of event.changes) {
      if (change.action === "remove") current.delete(change.payload.transactionId);
      else current.set(change.payload.transactionId, change.payload.relatedTransactionIds ?? []);
    }
  }
  return { kept, discarded };
}
