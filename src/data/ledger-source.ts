import { createRepository } from "./repository";
import type { RepositoryLog } from "../domain/repository-log";
import type { TransactionProjection } from "../domain/transaction-projection";
import type { TransactionPage, TransactionQuery } from "../domain/transaction-query";
import { prepareImageAttachments } from "./storage/attachments";

function createLedgerData(name: string) {
  const repository = createRepository(name);
  return {
    open: repository.open,
    close: repository.close,
    subscribe: repository.subscribe,
    getSnapshot: repository.getSnapshot,
    getMeta: repository.getMeta,
    updateMeta: repository.updateMeta,
    insertMissingMeta: repository.insertMissingMeta,
    queryTransactions: repository.queryTransactions,
    readTransaction: repository.readTransaction,
    readAttachment: repository.readAttachment,
    prepareImageAttachments,
    readTransactionDates: repository.readTransactionDates,
    readReportTransactions: repository.readReportTransactions,
    searchTransactions: repository.searchTransactions,
    testConnection: repository.testConnection,
    sync: repository.sync,
    saveTransaction: repository.save,
    deleteTransaction: (row: TransactionProjection) => repository.save({ action: "remove", payload: { transactionId: row.id } }, row),
    subscribeLog(append: (log: RepositoryLog) => void) {
      const onLog: EventListener = (event) => append((event as CustomEvent<RepositoryLog>).detail);
      repository.events.addEventListener("sync-log", onLog);
      return () => repository.events.removeEventListener("sync-log", onLog);
    },
  };
}

type OpenableLedger = ReturnType<typeof createLedgerData>;
export type LedgerData = Omit<OpenableLedger, "open" | "close">;

interface PageLedgerApi {
  queryTransactions(query?: TransactionQuery): Promise<TransactionPage>;
}

declare global {
  interface Window {
    centDouble?: PageLedgerApi;
  }
}

export function mountLedgerSource(host: Pick<Window, "centDouble">, initialBook: string) {
  const events = new EventTarget();
  let book = createLedgerData(initialBook);
  let api = startBook(book);

  function startBook(data: OpenableLedger): PageLedgerApi {
    const current: PageLedgerApi = Object.freeze({
      async queryTransactions(query?: TransactionQuery) {
        const assertCurrent = () => {
          if (host.centDouble !== current) throw new Error("The active ledger changed. Query window.centDouble again.");
        };
        assertCurrent();
        await data.open();
        assertCurrent();
        const page = await data.queryTransactions(query);
        assertCurrent();
        return page;
      },
    });
    host.centDouble = current;
    void data.open().catch(() => { /* The data snapshot reports the opening error. */ });
    return current;
  }

  return {
    getBook: (): LedgerData => book,
    subscribe(listener: () => void) {
      events.addEventListener("change", listener);
      return () => events.removeEventListener("change", listener);
    },
    selectBook(name: string) {
      if (name.trim() === book.getSnapshot().name) return;
      const previous = book;
      book = createLedgerData(name);
      api = startBook(book);
      previous.close();
      events.dispatchEvent(new Event("change"));
    },
    close() {
      if (host.centDouble === api) delete host.centDouble;
      book.close();
    },
  };
}

export type LedgerSource = ReturnType<typeof mountLedgerSource>;
