import { openBook } from "./storage/indexeddb";
import { validateBookName } from "../domain/book-name";
import type { LedgerView } from "../domain/ledger-view";
import type { MetaRecords } from "../domain/meta-records";
import type { LogLevel, RepositoryLog } from "../domain/repository-log";
import type { RepositorySnapshot } from "../domain/repository-snapshot";
import { transactionRangeSchema } from "../domain/transaction-filters";
import type { TransactionRange } from "../domain/transaction-filters";
import { transactionQuerySchema } from "../domain/transaction-query";
import type { TransactionPage, TransactionQuery } from "../domain/transaction-query";
import type { TransactionKind } from "../domain/transaction";
import type { DavConfig } from "../domain/webdav-config";
import type { MetaEdit, OpenBook } from "./storage/store";
import { emptyMeta, groupMetadata } from "./storage/meta";
import { syncBook } from "./sync/sync-book";
import { createDav } from "./sync/webdav";

export interface Repository {
  readonly name: string;
  readonly events: EventTarget;
  readonly getSnapshot: () => RepositorySnapshot;
  readonly subscribe: (listener: () => void) => () => void;
  getMeta(type: string): MetaRecords;
  open(): Promise<void>;
  queryTransactions(query?: TransactionQuery): Promise<TransactionPage>;
  readTransaction: OpenBook["readTransaction"];
  readTransactionDates: OpenBook["readTransactionDates"];
  readReportTransactions: OpenBook["readReportTransactions"];
  searchTransactions: OpenBook["searchTransactions"];
  save: (...args: Parameters<OpenBook["save"]>) => Promise<void>;
  readAttachment: OpenBook["readAttachment"];
  updateMeta(type: string, key: string, edit: MetaEdit): Promise<void>;
  insertMissingMeta: OpenBook["insertMissingMeta"];
  testConnection(config: DavConfig): Promise<void>;
  sync(config: DavConfig): Promise<void>;
  close(): void;
}

interface Session {
  book: OpenBook;
  channel?: BroadcastChannel;
  readVersion: number;
  running: boolean;
}

const emptyView: LedgerView = {
  pending: new Set(),
  pendingCount: 0,
};
const emptyMetadata: ReadonlyMap<string, MetaRecords> = new Map();
const errorMessage = (error: unknown) => error instanceof Error ? error.message : String(error);

export function createRepository(input: string, openStore = openBook): Repository {
  const name = input.trim();
  const events = new EventTarget();
  const closed: RepositorySnapshot = {
    name, status: "closed", view: emptyView, operation: null, error: "",
  };
  let snapshot = closed;
  let metadata = emptyMetadata;
  let session: Session | undefined;
  let opening: Promise<void> | undefined;
  let generation = 0;

  function currentBook() {
    if (!session || snapshot.status !== "ready") throw new Error("The ledger is not open.");
    return session.book;
  }

  function publish(next: RepositorySnapshot) {
    if (snapshot === next) return;
    snapshot = next;
    events.dispatchEvent(new Event("change"));
  }

  function dispose(current: Session) {
    current.channel?.close();
    current.book.close();
  }

  async function read(current: Session) {
    const version = ++current.readVersion;
    const { view, meta } = await current.book.readView();
    if (session !== current || version !== current.readVersion) return;
    metadata = groupMetadata(meta, metadata);
    publish({ ...snapshot, view, error: "" });
  }

  async function refresh(current: Session, broadcast: boolean) {
    try {
      if (session === current) await read(current);
    } catch (error) {
      if (session === current) publish({ ...snapshot, error: errorMessage(error) });
    } finally {
      if (broadcast) current.channel?.postMessage("changed");
    }
  }

  function open() {
    if (opening) return opening;
    if (snapshot.status === "ready") return Promise.resolve();
    const ticket = ++generation;
    const task = Promise.resolve().then(async () => {
      try {
        if (ticket !== generation) return;
        const book = await openStore(validateBookName(name));
        if (ticket !== generation) {
          book.close();
          return;
        }
        const current: Session = { book, readVersion: 0, running: false };
        session = current;
        if (typeof BroadcastChannel !== "undefined") {
          current.channel = new BroadcastChannel(`cent-double:book:${book.name}`);
          current.channel.onmessage = () => { void refresh(current, false); };
        }
        await read(current);
        if (session === current) publish({ ...snapshot, status: "ready" });
      } catch (error) {
        if (ticket !== generation) return;
        if (session) dispose(session);
        session = undefined;
        publish({ ...closed, status: "error", error: errorMessage(error) });
        throw error;
      } finally {
        if (ticket === generation) opening = undefined;
      }
    });
    opening = task;
    publish({ ...closed, status: "opening" });
    return task;
  }

  async function run<T>(operation: NonNullable<RepositorySnapshot["operation"]>, action: (current: Session) => Promise<T>): Promise<T> {
    const current = session;
    if (!current || snapshot.status !== "ready") throw new Error("The ledger is not open.");
    if (current.running) throw new Error("Finish the current ledger operation first.");
    current.running = true;

    publish({ ...snapshot, operation });
    try {
      return await action(current);
    } finally {
      current.running = false;
      if (session === current) publish({ ...snapshot, operation: null });
      else dispose(current);
    }
  }

  function logFor(current: Session) {
    return (step: string, detail?: unknown, level: LogLevel = "info") => {
      if (session === current) {
        events.dispatchEvent(new CustomEvent<RepositoryLog>("sync-log", { detail: { step, detail, level } }));
      }
    };
  }

  return {
    name,
    events,
    getSnapshot: () => snapshot,
    getMeta: (type) => metadata.get(type) ?? emptyMeta,
    subscribe(listener) {
      const notify = () => listener();
      events.addEventListener("change", notify);
      return () => events.removeEventListener("change", notify);
    },
    open,
    async queryTransactions(query = {}) { return currentBook().queryTransactions(transactionQuerySchema.parse(query)); },
    async readTransaction(id) { return currentBook().readTransaction(id); },
    async readAttachment(id) { return currentBook().readAttachment(id); },
    async readTransactionDates() { return currentBook().readTransactionDates(); },
    async readReportTransactions(filters: TransactionRange) { return currentBook().readReportTransactions(transactionRangeSchema.parse(filters)); },
    async searchTransactions(keyword: string, matchingKinds: readonly TransactionKind[]) {
      return currentBook().searchTransactions(keyword, matchingKinds);
    },
    close() {
      ++generation;
      opening = undefined;
      const previous = session;
      session = undefined;
      metadata = emptyMetadata;
      if (previous && !previous.running) dispose(previous);
      publish(closed);
    },
    save: (change, expected, attachments) => run("save", async (current) => {
      await current.book.save(change, expected, attachments);
      await refresh(current, true);
    }),
    updateMeta: (type, key, edit) => run("save", async (current) => {
      await current.book.updateMeta(type, key, edit);
      await refresh(current, true);
    }),
    insertMissingMeta: (type, records, options) => run("save", async (current) => {
      const added = await current.book.insertMissingMeta(type, records, options);
      await refresh(current, added > 0);
      return added;
    }),
    testConnection: (config) => run("test", async (current) => {
      const log = logFor(current);
      try {
        const dav = createDav(config, current.book.name, log);
        await dav.test();
        log("Connection test complete", { parent: dav.root, ledgerDirectory: dav.directory }, "success");
      } catch (error) {
        log("Connection test failed", { message: errorMessage(error) }, "error");
        throw error;
      }
    }),
    sync: (config) => run("sync", async (current) => {
      const log = logFor(current);
      try {
        await syncBook(current.book, createDav(config, current.book.name, log), log);
      } catch (error) {
        log("Sync stopped", { message: errorMessage(error) }, "error");
        throw error;
      } finally {
        await refresh(current, true);
      }
    }),
  };
}
