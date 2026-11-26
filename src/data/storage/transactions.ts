import { matchingPostings } from "../../domain/transaction-filters";
import type { TransactionRange } from "../../domain/transaction-filters";
import type { TransactionKind } from "../../domain/transaction";
import type { TransactionProjection } from "../../domain/transaction-projection";
import { transactionPageSize } from "../../domain/transaction-query";
import type { TransactionPage, TransactionQuery } from "../../domain/transaction-query";
import type { BookDb } from "./indexeddb";

export interface StoredTransaction extends TransactionProjection {
  readonly orderTime: number;
  readonly day: string;
  readonly accountOrderKeys: [string, number, string][];
}

export function indexTransaction(row: TransactionProjection): StoredTransaction {
  const orderTime = -Date.parse(row.time);
  const accountKeys = new Set(row.postings.map(({ accountKey }) => accountKey));
  return { ...row, orderTime, day: row.time.slice(0, 10), accountOrderKeys: [...accountKeys].map((key) => [key, orderTime, row.id]) };
}

function projectRow({ orderTime: _orderTime, day: _day, accountOrderKeys: _keys, ...row }: StoredTransaction): TransactionProjection {
  return row;
}

const dayMillis = 86_400_000;

async function readRange(db: BookDb, query: TransactionQuery, limit: number): Promise<TransactionPage> {
  const { accountKey, cursor, from, to } = query;
  // The stored offset can move a local date across a UTC day. Use a wider index range and match the original date on each row.
  const start = to ? -Date.parse(to) - 2 * dayMillis : -Infinity;
  const end = from ? -Date.parse(from) + dayMillis : Infinity;
  if (start > end || (from && to && from > to) || (cursor && cursor.orderTime > end)) return { transactions: [], nextCursor: null };
  const afterCursor = cursor && cursor.orderTime >= start ? cursor : undefined;
  const prefix = accountKey ? [accountKey] : [];
  const range = IDBKeyRange.bound(
    afterCursor ? [...prefix, afterCursor.orderTime, afterCursor.id] : [...prefix, start],
    [...prefix, end, []],
    !!afterCursor,
  );
  const tx = db.transaction("transactions");
  const index = accountKey ? tx.store.index("byAccount") : tx.store.index("byTime");
  const transactions: TransactionProjection[] = [];
  let last: StoredTransaction | undefined;
  let hasMore = false;

  for (let entry = await index.openCursor(range); entry; entry = await entry.continue()) {
    const row = entry.value;
    if (!matchingPostings(row, query).length) continue;
    if (transactions.length === limit) {
      hasMore = true;
      break;
    }
    transactions.push(projectRow(row));
    last = row;
  }
  await tx.done;
  return { transactions, nextCursor: hasMore && last ? { orderTime: last.orderTime, id: last.id } : null };
}

export function queryTransactions(db: BookDb, query: TransactionQuery) {
  return readRange(db, query, query.limit ?? transactionPageSize);
}

export async function readReportTransactions(db: BookDb, filters: TransactionRange) {
  return (await readRange(db, filters, Infinity)).transactions;
}

export async function readTransaction(db: BookDb, id: string) {
  const row = await db.get("transactions", id);
  return row ? projectRow(row) : undefined;
}

export async function readTransactionDates(db: BookDb): Promise<readonly string[]> {
  const tx = db.transaction("transactions");
  const dates: string[] = [];
  for (let cursor = await tx.store.index("byDay").openKeyCursor(null, "nextunique"); cursor; cursor = await cursor.continue()) {
    dates.push(cursor.key);
  }
  await tx.done;
  return dates;
}

export async function searchTransactions(db: BookDb, keyword: string, matchingKinds: readonly TransactionKind[]) {
  const tx = db.transaction("transactions");
  const index = tx.store.index("byTime");
  const matches = new Set<string>();
  const related = new Set<string>();
  for (let cursor = await index.openCursor(); cursor; cursor = await cursor.continue()) {
    const row = cursor.value;
    const fields = [row.description, row.time, ...row.tags,
      ...row.postings.flatMap(({ accountKey, currency, amount }) => [accountKey, currency, amount])];
    if (matchingKinds.includes(row.kind) || fields.some((field) => field.toLowerCase().includes(keyword))) {
      matches.add(row.id);
      for (const id of row.relatedTransactionIds ?? []) related.add(id);
    }
  }
  const transactions: TransactionProjection[] = [];
  if (matches.size) {
    for (let cursor = await index.openCursor(); cursor; cursor = await cursor.continue()) {
      const row = cursor.value;
      if (matches.has(row.id) || related.has(row.id) || row.relatedTransactionIds?.some((id) => matches.has(id))) {
        transactions.push(projectRow(row));
      }
    }
  }
  await tx.done;
  return { transactions, matches };
}
