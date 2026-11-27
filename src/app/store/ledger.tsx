import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import type { Repository } from "@/data";
import { readAccounts } from "@/domain/account";
import { defaultCurrencies, readCurrencyDefinitions } from "@/domain/currency";
import type { MetaRecords } from "@/domain/meta-records";
import type { TransactionPage } from "@/domain/transaction-query";
import { useIntl } from "@/app/locale";
import { readBookSettings } from "./book-settings";
import { readAnalysis } from "./analysis";
import { useSyncLog } from "./sync-log";
import { readTags } from "./tags";
import { initializeDefaultWidgets, readWidgets } from "./widget";

const LedgerContext = createContext<Repository | null>(null);

export function LedgerProvider({ children, app }: {
  children: ReactNode;
  app: Repository;
}) {
  const { t } = useIntl();
  const appendLog = useSyncLog((state) => state.append);
  useEffect(() => app.sync.subscribeLog(appendLog), [app, appendLog]);

  useEffect(() => {
    let checked: MetaRecords | undefined;
    let checking = false;
    let active = true;
    function checkDefaultWidgets() {
      const { status, operation } = app.book.get();
      if (operation === "sync") checked = undefined;
      if (!active || checking || status !== "ready" || operation) return;
      const records = app.meta.get("widget");
      if (checked === records) return;
      checked = records;
      checking = true;
      void initializeDefaultWidgets(app.meta, t, records).catch((error) => {
        if (active) console.error("Could not initialize widget scripts.", error);
      }).finally(() => {
        checking = false;
        checkDefaultWidgets();
      });
    }
    const unsubscribe = app.subscribe(checkDefaultWidgets);
    checkDefaultWidgets();
    return () => {
      active = false;
      unsubscribe();
    };
  }, [app, t]);

  return <LedgerContext.Provider value={app}>{children}</LedgerContext.Provider>;
}

export function useLedgerApp() {
  const app = useContext(LedgerContext);
  if (!app) throw new Error("Ledger hooks require a LedgerProvider.");
  return app;
}

export function useLedger() {
  const app = useLedgerApp();
  const data = useSyncExternalStore(app.subscribe, app.book.get);
  return { data, app };
}

// Repository keeps the same raw snapshot reference until the category changes.
function cacheRead<Value>(read: (records: MetaRecords) => Value) {
  const cache = new WeakMap<MetaRecords, Value>();
  return (records: MetaRecords) => {
    const cached = cache.get(records);
    if (cached !== undefined) return cached;
    const value = read(records);
    cache.set(records, value);
    return value;
  };
}

const readers = {
  book: cacheRead(readBookSettings),
  accounts: cacheRead(readAccounts),
  analysis: cacheRead(readAnalysis),
  currency: cacheRead((records) => readCurrencyDefinitions({ ...defaultCurrencies, ...records })),
  tags: cacheRead(readTags),
  widget: cacheRead(readWidgets),
};

export function useBookMeta<Type extends keyof typeof readers>(type: Type) {
  const app = useLedgerApp();
  const getSnapshot = useCallback(() => app.meta.get(type), [app, type]);
  const records = useSyncExternalStore(app.subscribe, getSnapshot);
  return readers[type](records) as ReturnType<(typeof readers)[Type]>;
}

export function useLedgerQuery<Result>(load?: () => Promise<Result>) {
  const { data } = useLedger();
  const { transactionVersion, status } = data;
  const [result, setResult] = useState<{
    transactionVersion: number;
    load: typeof load;
    data?: Result;
    error?: string;
  }>();

  useEffect(() => {
    if (!load || status !== "ready") {
      setResult(undefined);
      return;
    }
    let current = true;
    void load().then(
      (value) => { if (current) setResult({ transactionVersion, load, data: value }); },
      (failure: unknown) => {
        if (current) setResult({ transactionVersion, load, error: failure instanceof Error ? failure.message : String(failure) });
      },
    );
    return () => { current = false; };
  }, [load, status, transactionVersion]);

  if (!load) return { loading: false };
  if (status === "error") return { loading: false, error: data.error };
  if (status !== "ready" || result?.transactionVersion !== transactionVersion || result.load !== load) return { loading: true };
  return { data: result.data, error: result.error, loading: false };
}

interface LoadedPages extends TransactionPage {
  first: TransactionPage;
  loading: boolean;
  error?: string;
}

export function useTransactionPages(accountKey?: string, enabled = true) {
  const app = useLedgerApp();
  const loadFirst = useCallback(() => app.transactions.query({ accountKey }), [app, accountKey]);
  const initial = useLedgerQuery(enabled ? loadFirst : undefined);
  const first = initial.data;
  const [more, setMore] = useState<LoadedPages>();
  const loadingPage = useRef<TransactionPage | null>(null);
  const current = first && more?.first === first ? more : undefined;
  const page = current ?? first;

  useEffect(() => {
    setMore((previous) => previous?.first === first ? previous : undefined);
  }, [first]);

  const loadMore = useCallback(async () => {
    if (!first || !page?.nextCursor || current?.loading || loadingPage.current === first) return;
    loadingPage.current = first;
    const previous = { ...page, first, loading: true, error: undefined };
    setMore(previous);
    try {
      const next = await app.transactions.query({ accountKey, cursor: page.nextCursor });
      setMore((value) => value === previous ? {
        first, loading: false, transactions: [...page.transactions, ...next.transactions], nextCursor: next.nextCursor,
      } : value);
    } catch (failure) {
      setMore((value) => value === previous ? {
        ...previous, loading: false, error: failure instanceof Error ? failure.message : String(failure),
      } : value);
    } finally {
      if (loadingPage.current === first) loadingPage.current = null;
    }
  }, [accountKey, app, current?.loading, first, page]);

  return {
    transactions: page?.transactions ?? emptyTransactions,
    ready: !initial.loading,
    error: initial.error,
    hasMore: !!page?.nextCursor,
    loadingMore: current?.loading ?? false,
    loadMoreError: current?.error,
    loadMore,
  };
}

const emptyTransactions: TransactionPage["transactions"] = [];

