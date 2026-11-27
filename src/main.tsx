import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/app";
import { createRepository } from "./data";
import type { Repository } from "./data";
import type { MetaRecords } from "./domain/meta-records";
import { LedgerProvider } from "./app/store/ledger";
import { usePreference } from "./app/store/preference";
import "./app/style.css";

interface PageLedger {
  readonly meta: { get(type: string): Promise<MetaRecords> };
  readonly transactions: Pick<Repository["transactions"], "get" | "query">;
  readonly subscribe: Repository["subscribe"];
}

declare global {
  interface Window {
    APP?: PageLedger;
    centDouble?: { queryTransactions: PageLedger["transactions"]["query"] };
  }
}

const root = createRoot(document.getElementById("root")!);
let app: Repository | undefined;

function showBook(name: string) {
  const previous = app;
  if (previous?.book.get().name === name.trim()) return;
  const current = createRepository(name);
  app = current;

  async function read<T>(query: () => T | Promise<T>): Promise<T> {
    function assertCurrent() {
      if (app !== current) throw new Error("The active ledger changed. Read window.APP again.");
    }
    assertCurrent();
    await current.book.open();
    assertCurrent();
    const result = await query();
    assertCurrent();
    return result;
  }

  const meta: PageLedger["meta"] = { get: (type) => read(() => structuredClone(current.meta.get(type))) };
  const transactions: PageLedger["transactions"] = {
    get: (id) => read(() => current.transactions.get(id)),
    query: (query) => read(() => current.transactions.query(query)),
  };
  window.APP = Object.freeze({ meta: Object.freeze(meta), transactions: Object.freeze(transactions), subscribe: current.subscribe });
  window.centDouble = Object.freeze({ queryTransactions: transactions.query });
  previous?.book.close();
  void current.book.open().catch(() => { /* The book status reports the opening error. */ });

  root.render(
    <StrictMode>
      <LedgerProvider app={current}>
        <App />
      </LedgerProvider>
    </StrictMode>,
  );
}

showBook(usePreference.getState().book);
const stopSelectingBook = usePreference.subscribe((next, previous) => {
  if (next.book !== previous.book) showBook(next.book);
});

import.meta.hot?.dispose(() => {
  root.unmount();
  stopSelectingBook();
  const previous = app;
  app = undefined;
  delete window.APP;
  delete window.centDouble;
  previous?.book.close();
});
