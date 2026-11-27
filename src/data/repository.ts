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
import type { Attachment } from "../domain/attachment";
import type { TransactionAction } from "../domain/transaction-action";
import type { TransactionProjection } from "../domain/transaction-projection";
import type { MetaEdit, OpenBook } from "./storage/store";
import { emptyMeta, groupMetadata } from "./storage/meta";
import { prepareImageAttachments } from "./storage/attachments";
import { syncBook } from "./sync/sync-book";
import { createDav } from "./sync/webdav";

export interface Repository {
  readonly book: {
    get: () => RepositorySnapshot;
    open(): Promise<void>;
    close(): void;
  };
  readonly meta: {
    get(type: string): MetaRecords;
    save(type: string, key: string, edit: MetaEdit): Promise<void>;
    insertMissing: OpenBook["insertMissingMeta"];
  };
  readonly events: {
    append(change: TransactionAction, options?: { expected?: TransactionProjection; attachments?: readonly Attachment[] }): Promise<void>;
  };
  readonly transactions: {
    get: OpenBook["readTransaction"];
    query(query?: TransactionQuery): Promise<TransactionPage>;
    dates: OpenBook["readTransactionDates"];
    queryReport: OpenBook["readReportTransactions"];
    search: OpenBook["searchTransactions"];
  };
  readonly attachments: {
    get: OpenBook["readAttachment"];
    prepare: typeof prepareImageAttachments;
  };
  readonly sync: {
    testConnection(config: DavConfig): Promise<void>;
    run(config: DavConfig): Promise<void>;
    subscribeLog(append: (log: RepositoryLog) => void): () => void;
  };
  readonly subscribe: (listener: () => void) => () => void;
}

interface Session {
  book: OpenBook;
  channel?: BroadcastChannel;
  reading?: Promise<void>;
  transactionVersion: number;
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
    name, status: "closed", view: emptyView, transactionVersion: 0, operation: null, error: "",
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

  function read(current: Session) {
    const transactionVersion = current.transactionVersion;
    async function load() {
      if (session !== current) return;
      const { view, meta } = await current.book.readView();
      if (session !== current) return;
      metadata = groupMetadata(meta, metadata);
      publish({ ...snapshot, view, transactionVersion, error: "" });
    }
    // Reads publish in request order, including changes received while opening.
    return current.reading = current.reading ? current.reading.then(load, load) : load();
  }

  async function refresh(current: Session, change: "meta" | "changed", broadcast: boolean) {
    if (change === "changed") current.transactionVersion++;
    try {
      if (session === current) await read(current);
    } catch (error) {
      if (session === current) publish({ ...snapshot, error: errorMessage(error) });
    } finally {
      if (broadcast) current.channel?.postMessage(change);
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
        const current: Session = { book, transactionVersion: 0, running: false };
        session = current;
        if (typeof BroadcastChannel !== "undefined") {
          current.channel = new BroadcastChannel(`cent-double:book:${book.name}`);
          current.channel.onmessage = ({ data }) => {
            if (data === "meta" || data === "changed") void refresh(current, data, false);
          };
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
    subscribe(listener) {
      const notify = () => listener();
      events.addEventListener("change", notify);
      return () => events.removeEventListener("change", notify);
    },
    book: {
      get: () => snapshot,
      open,
      close() {
        ++generation;
        opening = undefined;
        const previous = session;
        session = undefined;
        metadata = emptyMetadata;
        if (previous && !previous.running) dispose(previous);
        publish(closed);
      },
    },
    meta: {
      get: (type) => metadata.get(type) ?? emptyMeta,
      save: (type, key, edit) => run("save", async (current) => {
        await current.book.updateMeta(type, key, edit);
        await refresh(current, "meta", true);
      }),
      insertMissing: (type, records, options) => run("save", async (current) => {
        const added = await current.book.insertMissingMeta(type, records, options);
        await refresh(current, "meta", added > 0);
        return added;
      }),
    },
    events: {
      append: (change, { expected, attachments } = {}) => run("save", async (current) => {
        await current.book.save(change, expected, attachments);
        await refresh(current, "changed", true);
      }),
    },
    transactions: {
      async query(query = {}) { return currentBook().queryTransactions(transactionQuerySchema.parse(query)); },
      async get(id) { return currentBook().readTransaction(id); },
      async dates() { return currentBook().readTransactionDates(); },
      async queryReport(filters: TransactionRange) { return currentBook().readReportTransactions(transactionRangeSchema.parse(filters)); },
      async search(keyword: string, matchingKinds: readonly TransactionKind[]) {
        return currentBook().searchTransactions(keyword, matchingKinds);
      },
    },
    attachments: {
      async get(id) { return currentBook().readAttachment(id); },
      prepare: prepareImageAttachments,
    },
    sync: {
      subscribeLog(append) {
        const notify: EventListener = (event) => append((event as CustomEvent<RepositoryLog>).detail);
        events.addEventListener("sync-log", notify);
        return () => events.removeEventListener("sync-log", notify);
      },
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
      run: (config) => run("sync", async (current) => {
        const log = logFor(current);
        try {
          await syncBook(current.book, createDav(config, current.book.name, log), log);
        } catch (error) {
          log("Sync stopped", { message: errorMessage(error) }, "error");
          throw error;
        } finally {
          await refresh(current, "changed", true);
        }
      }),
    },
  };
}
