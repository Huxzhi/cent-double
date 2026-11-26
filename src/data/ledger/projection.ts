import type { TransactionProjection } from "../../domain/transaction-projection";
import type { EventRecord } from "../storage/event-record";

export function projectEvents(events: readonly EventRecord[]): TransactionProjection[] {
  const rows = new Map<string, TransactionProjection>();
  const incoming = new Map<string, Set<string>>();
  const confirmed = events.filter((event) => event.status === "uploaded").sort((a, b) => a.index - b.index);
  const local = events.filter((event) => event.status !== "uploaded").sort((a, b) => a.id.localeCompare(b.id));

  function neighbors(ids: readonly string[], affected: Set<string>) {
    for (const id of ids) {
      const row = rows.get(id);
      if (!row) continue;
      for (const other of row.relatedTransactionIds ?? []) affected.add(other);
      for (const other of incoming.get(id) ?? []) affected.add(other);
    }
  }

  function apply(event: EventRecord, confirmedIndices?: Map<string, number | null>) {
    const ids = event.changes.map(({ payload }) => payload.transactionId);
    const affected = new Set(ids);
    if (event.status === "uploaded") neighbors(ids, affected);
    for (const change of event.changes) {
      const { transactionId } = change.payload;
      for (const other of rows.get(transactionId)?.relatedTransactionIds ?? []) {
        const references = incoming.get(other);
        references?.delete(transactionId);
        if (!references?.size) incoming.delete(other);
      }
      if (change.action === "remove") {
        rows.delete(transactionId);
        continue;
      }
      const { transactionId: id, ...data } = change.payload;
      rows.set(id, { ...data, id, index: confirmedIndices?.get(id) ?? null });
      for (const other of data.relatedTransactionIds ?? []) {
        const references = incoming.get(other) ?? new Set();
        references.add(id);
        incoming.set(other, references);
      }
    }
    if (event.status === "uploaded") {
      neighbors(ids, affected);
      for (const id of affected) {
        const row = rows.get(id);
        if (row) rows.set(id, { ...row, index: event.index });
      }
    }
  }

  for (const event of confirmed) apply(event);
  const indices = new Map([...rows].map(([id, row]) => [id, row.index]));
  for (const event of local) apply(event, indices);
  return [...rows.values()];
}
