import type { LedgerView } from "../../domain/ledger-view";
import type { Attachment } from "../../domain/attachment";
import type { MetaRecords } from "../../domain/meta-records";
import type { TransactionAction } from "../../domain/transaction-action";
import type { TransactionRange } from "../../domain/transaction-filters";
import type { TransactionProjection } from "../../domain/transaction-projection";
import type { TransactionPage, TransactionQuery } from "../../domain/transaction-query";
import type { TransactionKind } from "../../domain/transaction";
import type { EventRecord } from "./event-record";
import type { SyncState } from "./sync-state";

export type MetaEdit = (records: MetaRecords) => unknown;

export interface MetaRow {
  type: string;
  key: string;
  value: unknown;
  pending?: true | "insert" | { ifUnchanged: unknown };
}

export interface LedgerSnapshot {
  events: EventRecord[];
  syncState: SyncState[];
  meta: MetaRow[];
}

/** Changes to this snapshot and its generated transaction projection commit together. */
export interface LedgerStore {
  readonly name: string;
  read(): Promise<LedgerSnapshot>;
  update<T>(edit: (snapshot: LedgerSnapshot) => T): Promise<T>;
  withSyncLock<T>(work: () => Promise<T>): Promise<T>;
}

export interface OpenBook extends LedgerStore {
  readView(): Promise<{ view: LedgerView; meta: MetaRow[] }>;
  queryTransactions(query: TransactionQuery): Promise<TransactionPage>;
  readTransaction(id: string): Promise<TransactionProjection | undefined>;
  readTransactionDates(): Promise<readonly string[]>;
  readReportTransactions(filters: TransactionRange): Promise<readonly TransactionProjection[]>;
  searchTransactions(keyword: string, matchingKinds: readonly TransactionKind[]): Promise<{
    transactions: readonly TransactionProjection[];
    matches: ReadonlySet<string>;
  }>;
  save(change: TransactionAction, expected?: TransactionProjection, attachments?: readonly Attachment[]): Promise<EventRecord>;
  readAttachment(id: string): Promise<Attachment | undefined>;
  updateMeta(type: string, key: string, edit: MetaEdit): Promise<void>;
  insertMissingMeta(type: string, records: MetaRecords, options?: {
    onlyWhenEmpty?: boolean;
    replaceNull?: boolean;
    replaceUnchanged?: MetaRecords;
  }): Promise<number>;
  close(): void;
}
