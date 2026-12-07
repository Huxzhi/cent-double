import { openBook } from "./storage/indexeddb";
import { validateBookName } from "../domain/book-name";
import type { LedgerView } from "../domain/ledger-view";
import type { MetaRecords } from "../domain/meta-records";
import type { LogLevel, RepositoryLog } from "../domain/repository-log";
import type { RepositorySnapshot } from "../domain/repository-snapshot";
import { transactionRangeSchema } from "../domain/transaction-filters";
import type { TransactionRange } from "../domain/transaction-filters";
import { transactionQuerySchema } from "../domain/transaction-query";
import type { TransactionQuery } from "../domain/transaction-query";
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
import { Events } from "./events";

interface AppendOptions {
  expected?: TransactionProjection;
  attachments?: readonly Attachment[];
}

type Request<Args extends unknown[], Result = void> = [...Args, complete: (result: Promise<Result>) => void];

export interface AppEvents {
  change: [snapshot: RepositorySnapshot];
  "sync-log": [log: RepositoryLog];
  "transaction:append": Request<[change: TransactionAction, options: AppendOptions]>;
  "meta:save": Request<Parameters<OpenBook["updateMeta"]>>;
  "meta:insert-missing": Request<Parameters<OpenBook["insertMissingMeta"]>, number>;
  "sync:run": Request<[config: DavConfig]>;
}

type Notification = "change" | "sync-log";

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

export class App extends Events<AppEvents> {
  #closed: RepositorySnapshot;
  #snapshot: RepositorySnapshot;
  #metadata = emptyMetadata;
  #session?: Session;
  #opening?: Promise<void>;
  #generation = 0;

  constructor(input: string, private readonly openStore = openBook) {
    super();
    this.#closed = {
      name: input.trim(), status: "closed", view: emptyView, transactionVersion: 0, operation: null, error: "",
    };
    this.#snapshot = this.#closed;

    this.listen("transaction:append", (change, { expected, attachments }, complete) => {
      complete(this.#run("save", async (current) => {
        await current.book.save(change, expected, attachments);
        await this.#refresh(current, "changed", true);
      }));
    });
    this.listen("meta:save", (type, key, edit, complete) => {
      complete(this.#run("save", async (current) => {
        await current.book.updateMeta(type, key, edit);
        await this.#refresh(current, "meta", true);
      }));
    });
    this.listen("meta:insert-missing", (type, records, options, complete) => {
      complete(this.#run("save", async (current) => {
        const added = await current.book.insertMissingMeta(type, records, options);
        await this.#refresh(current, "meta", added > 0);
        return added;
      }));
    });
    this.listen("sync:run", (config, complete) => {
      complete(this.#run("sync", async (current) => {
        const log = this.#logFor(current);
        try {
          await syncBook(current.book, createDav(config, current.book.name, log), log);
        } catch (error) {
          log("Sync stopped", { message: errorMessage(error) }, "error");
          throw error;
        } finally {
          await this.#refresh(current, "changed", true);
        }
      }));
    });
  }

  on<Name extends Notification>(name: Name, listener: (...args: AppEvents[Name]) => void) {
    return this.listen(name, listener);
  }

  readonly subscribe = (listener: () => void) => this.on("change", listener);

  readonly book = {
    get: () => this.#snapshot,
    open: () => this.#open(),
    close: () => {
      ++this.#generation;
      this.#opening = undefined;
      const previous = this.#session;
      this.#session = undefined;
      this.#metadata = emptyMetadata;
      if (previous && !previous.running) this.#dispose(previous);
      this.#publish(this.#closed);
    },
  };

  readonly meta = {
    get: (type: string) => this.#metadata.get(type) ?? emptyMeta,
    save: (type: string, key: string, edit: MetaEdit) => new Promise<void>((complete) => {
      this.emit("meta:save", type, key, edit, complete);
    }),
    insertMissing: (...[type, records, options]: Parameters<OpenBook["insertMissingMeta"]>) => new Promise<number>((complete) => {
      this.emit("meta:insert-missing", type, records, options, complete);
    }),
  };

  readonly events = {
    append: (change: TransactionAction, options: AppendOptions = {}) => new Promise<void>((complete) => {
      this.emit("transaction:append", change, options, complete);
    }),
  };

  readonly transactions = {
    query: async (query: TransactionQuery = {}) => this.#currentBook().queryTransactions(transactionQuerySchema.parse(query)),
    get: async (id: string) => this.#currentBook().readTransaction(id),
    dates: async () => this.#currentBook().readTransactionDates(),
    queryReport: async (filters: TransactionRange) => this.#currentBook().readReportTransactions(transactionRangeSchema.parse(filters)),
    search: async (keyword: string, matchingKinds: readonly TransactionKind[]) => this.#currentBook().searchTransactions(keyword, matchingKinds),
  };

  readonly attachments = {
    get: async (id: string) => this.#currentBook().readAttachment(id),
    prepare: prepareImageAttachments,
  };

  readonly sync = {
    testConnection: (config: DavConfig) => this.#run("test", async (current) => {
      const log = this.#logFor(current);
      try {
        const dav = createDav(config, current.book.name, log);
        await dav.test();
        log("Connection test complete", { parent: dav.root, ledgerDirectory: dav.directory }, "success");
      } catch (error) {
        log("Connection test failed", { message: errorMessage(error) }, "error");
        throw error;
      }
    }),
    run: (config: DavConfig) => new Promise<void>((complete) => {
      this.emit("sync:run", config, complete);
    }),
  };

  #currentBook() {
    if (!this.#session || this.#snapshot.status !== "ready") throw new Error("The ledger is not open.");
    return this.#session.book;
  }

  #publish(next: RepositorySnapshot) {
    if (this.#snapshot === next) return;
    this.#snapshot = next;
    this.emit("change", next);
  }

  #dispose(current: Session) {
    current.channel?.close();
    current.book.close();
  }

  #read(current: Session) {
    const transactionVersion = current.transactionVersion;
    const load = async () => {
      if (this.#session !== current) return;
      const { view, meta } = await current.book.readView();
      if (this.#session !== current) return;
      this.#metadata = groupMetadata(meta, this.#metadata);
      this.#publish({ ...this.#snapshot, view, transactionVersion, error: "" });
    };
    // Reads publish in request order, including changes received while opening.
    return current.reading = current.reading ? current.reading.then(load, load) : load();
  }

  async #refresh(current: Session, change: "meta" | "changed", broadcast: boolean) {
    if (change === "changed") current.transactionVersion++;
    try {
      if (this.#session === current) await this.#read(current);
    } catch (error) {
      if (this.#session === current) this.#publish({ ...this.#snapshot, error: errorMessage(error) });
    } finally {
      if (broadcast) current.channel?.postMessage(change);
    }
  }

  #open() {
    if (this.#opening) return this.#opening;
    if (this.#snapshot.status === "ready") return Promise.resolve();
    const ticket = ++this.#generation;
    const task = Promise.resolve().then(async () => {
      try {
        if (ticket !== this.#generation) return;
        const book = await this.openStore(validateBookName(this.#closed.name));
        if (ticket !== this.#generation) {
          book.close();
          return;
        }
        const current: Session = { book, transactionVersion: 0, running: false };
        this.#session = current;
        if (typeof BroadcastChannel !== "undefined") {
          current.channel = new BroadcastChannel(`cent-double:book:${book.name}`);
          current.channel.onmessage = ({ data }) => {
            if (data === "meta" || data === "changed") void this.#refresh(current, data, false);
          };
        }
        await this.#read(current);
        if (this.#session === current) this.#publish({ ...this.#snapshot, status: "ready" });
      } catch (error) {
        if (ticket !== this.#generation) return;
        if (this.#session) this.#dispose(this.#session);
        this.#session = undefined;
        this.#publish({ ...this.#closed, status: "error", error: errorMessage(error) });
        throw error;
      } finally {
        if (ticket === this.#generation) this.#opening = undefined;
      }
    });
    this.#opening = task;
    this.#publish({ ...this.#closed, status: "opening" });
    return task;
  }

  async #run<T>(operation: NonNullable<RepositorySnapshot["operation"]>, action: (current: Session) => Promise<T>): Promise<T> {
    const current = this.#session;
    if (!current || this.#snapshot.status !== "ready") throw new Error("The ledger is not open.");
    if (current.running) throw new Error("Finish the current ledger operation first.");
    current.running = true;

    this.#publish({ ...this.#snapshot, operation });
    try {
      return await action(current);
    } finally {
      current.running = false;
      if (this.#session === current) this.#publish({ ...this.#snapshot, operation: null });
      else this.#dispose(current);
    }
  }

  #logFor(current: Session) {
    return (step: string, detail?: unknown, level: LogLevel = "info") => {
      if (this.#session === current) this.emit("sync-log", { step, detail, level });
    };
  }
}
