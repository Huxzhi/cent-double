import { openDB } from "idb";
import type { DBSchema, IDBPDatabase } from "idb";
import type { Attachment } from "../../domain/attachment";
import { validateNewAttachments } from "./attachments";
import type { MetaRecords } from "../../domain/meta-records";
import { equalJson } from "../json-equal";
import { v7 } from "uuid";
import { accountGroup } from "../../domain/account";
import { validateChange } from "../../domain/transaction-action";
import type { TransactionAction } from "../../domain/transaction-action";
import type { TransactionProjection } from "../../domain/transaction-projection";
import type { EventRecord } from "./event-record";
import type { SyncState } from "./sync-state";
import type { LedgerSnapshot, MetaRow, OpenBook } from "./store";
import { accountRows, legacyAccountGroup, seedAccounts } from "../ledger/accounts";
import { projectEvents } from "../ledger/projection";
import { currenciesFrom } from "./currency-metadata";
import { indexTransaction, queryTransactions, readReportTransactions, readTransaction, readTransactionDates, searchTransactions } from "./transactions";
import type { StoredTransaction } from "./transactions";

interface LedgerDb extends DBSchema {
  events: { key: string; value: EventRecord; indexes: { byStatus: EventRecord["status"] } };
  transactions: { key: string; value: StoredTransaction; indexes: { byAccount: [string, number, string]; byTime: [number, string]; byDay: string } };
  syncState: { key: string; value: SyncState };
  meta: { key: [string, string]; value: MetaRow };
  attachments: { key: string; value: Attachment };
}

export type BookDb = IDBPDatabase<LedgerDb>;

const snapshotStores = ["events", "syncState", "meta"] as const;

function openDatabase(name: string) {
  return openDB<LedgerDb>(name, 3, {
    upgrade(db, oldVersion, _newVersion, tx) {
      if (oldVersion < 1) {
        db.createObjectStore("events", { keyPath: "id" });
        db.createObjectStore("transactions", { keyPath: "id" });
        db.createObjectStore("syncState", { keyPath: "file" });
        db.createObjectStore("meta", { keyPath: ["type", "key"] });
        db.createObjectStore("attachments", { keyPath: "id" });
      }
      if (oldVersion < 3) {
        tx.objectStore("events").createIndex("byStatus", "status");
        const transactions = tx.objectStore("transactions");
        if (oldVersion === 2) transactions.deleteIndex("byAccount");
        transactions.createIndex("byAccount", "accountOrderKeys", { multiEntry: true });
        transactions.createIndex("byTime", ["orderTime", "id"]);
        transactions.createIndex("byDay", "day");
        if (oldVersion > 0) {
          void tx.done.catch(() => {}); // The open request reports any upgrade failure.
          void (async () => {
            for (let cursor = await transactions.openCursor(); cursor; cursor = await cursor.continue()) {
              const { accountKeys: _oldKeys, ...row } = cursor.value as StoredTransaction & { accountKeys?: readonly string[] };
              await cursor.update(indexTransaction(row));
            }
          })().catch(() => {
            try { tx.abort(); } catch { /* already finished */ }
          });
        }
      }
    },
  });
}

async function readLedger(db: BookDb): Promise<LedgerSnapshot> {
  const tx = db.transaction(snapshotStores);
  const [events, syncState, meta] = await Promise.all([
    tx.objectStore("events").getAll(),
    tx.objectStore("syncState").getAll(),
    tx.objectStore("meta").getAll(),
  ]);
  await tx.done;
  return { events, syncState, meta };
}

async function updateLedger<T>(db: BookDb, update: (snapshot: LedgerSnapshot) => T, attachments: readonly Attachment[] = []): Promise<T> {
  const tx = db.transaction([...snapshotStores, "transactions", ...(attachments.length ? ["attachments" as const] : [])], "readwrite");
  const [eventStore, stateStore, metaStore, viewStore] = [
    tx.objectStore("events"), tx.objectStore("syncState"), tx.objectStore("meta"), tx.objectStore("transactions"),
  ];
  try {
    const [events, syncState, meta] = await Promise.all([eventStore.getAll(), stateStore.getAll(), metaStore.getAll()]);
    const snapshot = { events, syncState, meta };
    const result = update(snapshot);
    const rows = projectEvents(snapshot.events);
    await Promise.all([eventStore.clear(), stateStore.clear(), metaStore.clear(), viewStore.clear()]);
    await Promise.all([
      ...snapshot.events.map((row) => eventStore.put(row)),
      ...snapshot.syncState.map((row) => stateStore.put(row)),
      ...snapshot.meta.map((row) => metaStore.put(row)),
      ...rows.map((row) => viewStore.put(indexTransaction(row))),
      ...attachments.map((attachment) => tx.objectStore("attachments").add(attachment)),
    ]);
    await tx.done;
    return result;
  } catch (error) {
    try { tx.abort(); } catch { /* already finished */ }
    await tx.done.catch(() => {});
    throw error;
  }
}

async function saveChange(db: BookDb, change: TransactionAction, expected?: TransactionProjection, attachments: readonly Attachment[] = []) {
  // File reads and hashing must finish before opening the IndexedDB transaction.
  await validateNewAttachments(change, attachments);
  return updateLedger(db, (snapshot) => {
    const current = projectEvents(snapshot.events).find(({ id }) => id === change.payload.transactionId);
    if (JSON.stringify(current) !== JSON.stringify(expected)) {
      throw new Error("This transaction was changed elsewhere. Reload it before editing.");
    }
    validateChange(change, currenciesFrom(snapshot.meta));
    const latest = snapshot.events.filter(({ status }) => status !== "uploaded")
      .map(({ id }) => id).sort().at(-1);
    const latestTime = latest ? Number.parseInt(latest.replaceAll("-", "").slice(0, 12), 16) : 0;
    const event: EventRecord = {
      id: v7({ msecs: Math.max(Date.now(), latestTime + 1) }),
      status: "pending",
      index: null,
      changes: [change],
    };
    snapshot.events.push(event);
    return event;
  }, attachments);
}

async function readView(db: BookDb): ReturnType<OpenBook["readView"]> {
  const tx = db.transaction(["events", "meta"]);
  const byStatus = tx.objectStore("events").index("byStatus");
  const [queued, uploading, meta] = await Promise.all([
    byStatus.getAll("pending"),
    byStatus.getAll("uploading"),
    tx.objectStore("meta").getAll(),
  ]);
  await tx.done;
  const pending = [...queued, ...uploading];
  return {
    view: {
      pending: new Set(pending.flatMap(({ changes }) => changes.map(({ payload }) => payload.transactionId))),
      pendingCount: pending.length,
    },
    meta,
  };
}

function requireMetaKey(key: string) {
  if (!key) throw new Error("A metadata record needs a key.");
}

function metaJson(value: unknown): unknown {
  const json = JSON.stringify(value);
  if (json === undefined) throw new Error("A metadata record needs a JSON value.");
  return JSON.parse(json);
}

async function writeMetadata<T>(db: BookDb, type: string, edit: (records: MetaRecords, current: MetaRow[]) => {
  rows: MetaRow[];
  result: T;
}): Promise<T> {
  if (!type || type === "system" || type === legacyAccountGroup) throw new Error(`Invalid metadata group: ${type}`);
  const tx = db.transaction("meta", "readwrite");
  try {
    const current = await tx.store.getAll(IDBKeyRange.bound([type], [type, []]));
    const { rows, result } = edit(Object.fromEntries(current.map(({ key, value }) => [key, value])), current);
    await Promise.all(rows.map((row) => tx.store.put(row)));
    await tx.done;
    return result;
  } catch (error) {
    try { tx.abort(); } catch { /* already finished */ }
    await tx.done.catch(() => {});
    throw error;
  }
}

export async function openBook(name: string): Promise<OpenBook> {
  const db = await openDatabase(name);
  try {
    const tx = db.transaction("meta", "readwrite");
    const meta = await tx.store.getAll();
    const legacy = meta.filter(({ type }) => type === legacyAccountGroup);
    const migrated = [...accountRows(meta).values()].filter(({ type }) => type === legacyAccountGroup)
      .map((row) => ({ ...row, type: accountGroup }));
    await Promise.all([
      ...[...seedAccounts(meta), ...migrated].map((row) => tx.store.put(row)),
      ...legacy.map(({ type, key }) => tx.store.delete([type, key])),
    ]);
    await tx.done;
  } catch (error) {
    db.close();
    throw error;
  }
  return {
    name: db.name,
    read: () => readLedger(db),
    update: (edit) => updateLedger(db, edit),
    readView: () => readView(db),
    queryTransactions: (query) => queryTransactions(db, query),
    readTransaction: (id) => readTransaction(db, id),
    readTransactionDates: () => readTransactionDates(db),
    readReportTransactions: (filters) => readReportTransactions(db, filters),
    searchTransactions: (keyword, matchingKinds) => searchTransactions(db, keyword, matchingKinds),
    save: (change, expected, attachments) => saveChange(db, change, expected, attachments),
    readAttachment: (id) => db.get("attachments", id),
    async updateMeta(type, key, edit) {
      requireMetaKey(key);
      await writeMetadata(db, type, (records) => ({
        rows: [{ type, key, value: metaJson(edit(records)), pending: true }],
        result: undefined,
      }));
    },
    insertMissingMeta(type, defaults, { onlyWhenEmpty = false, replaceNull = false, replaceUnchanged = {} } = {}) {
      return writeMetadata(db, type, (records, current) => {
        if (onlyWhenEmpty && Object.keys(records).length) return { rows: [], result: 0 };
        const rows: MetaRow[] = [];
        for (const [key, value] of Object.entries(defaults)) {
          requireMetaKey(key);
          if (Object.hasOwn(replaceUnchanged, key)) {
            const previous = current.find((row) => row.key === key);
            if (previous && previous.pending !== true && equalJson(previous.value, replaceUnchanged[key])) {
              rows.push({ type, key, value: metaJson(value), pending: { ifUnchanged: previous.value } });
            }
            continue;
          }
          const restoring = replaceNull && records[key] === null;
          if (!restoring && Object.hasOwn(records, key)) continue;
          rows.push({ type, key, value: metaJson(value), pending: restoring ? true : "insert" });
        }
        return { rows, result: rows.length };
      });
    },
    close: () => db.close(),
    async withSyncLock(work) {
      if (!navigator.locks) throw new Error("Use a browser with Web Locks support for safe synchronization across tabs.");
      return navigator.locks.request(`cent-double:sync:${db.name}`, { ifAvailable: true }, async (lock) => {
        if (!lock) throw new Error("This ledger is already syncing in another tab.");
        return work();
      });
    },
  };
}
