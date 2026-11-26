import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import type { LedgerData, LedgerSource } from "@/data";
import { readAccounts } from "@/domain/account";
import { defaultCurrencies, readCurrencyDefinitions } from "@/domain/currency";
import type { MetaRecords } from "@/domain/meta-records";
import type { RepositorySnapshot } from "@/domain/repository-snapshot";
import type { TransactionPage } from "@/domain/transaction-query";
import { useIntl } from "@/app/locale";
import { saveAccount } from "./accounts";
import { readBookSettings, saveMainCurrency } from "./book-settings";
import { readAnalysis, saveAnalysisOrder, saveAnalysisView } from "./analysis";
import { useSyncLog } from "./sync-log";
import { readTags } from "./tags";
import { deleteWidget, initializeDefaultWidgets, readWidgets, restoreDefaultWidgets, saveWidget } from "./widget";

function ledgerActions(app: LedgerData, selectBook: (name: string) => void, t: ReturnType<typeof useIntl>["t"]) {
  return {
    selectBook,
    saveTransaction: app.saveTransaction,
    prepareImageAttachments: app.prepareImageAttachments,
    deleteTransaction: app.deleteTransaction,
    testConnection: app.testConnection,
    sync: app.sync,
    saveAccount: saveAccount.bind(null, app),
    saveMainCurrency: saveMainCurrency.bind(null, app),
    saveWidget: saveWidget.bind(null, app),
    deleteWidget: deleteWidget.bind(null, app),
    restoreDefaultWidgets: () => restoreDefaultWidgets(app, t),
    saveAnalysisView: saveAnalysisView.bind(null, app),
    saveAnalysisOrder: saveAnalysisOrder.bind(null, app),
  };
}

const LedgerContext = createContext<{ app: LedgerData; actions: ReturnType<typeof ledgerActions> } | null>(null);

export function LedgerProvider({ children, source, selectBook }: {
  children: ReactNode;
  source: LedgerSource;
  selectBook: (name: string) => void;
}) {
  const { t } = useIntl();
  const appendLog = useSyncLog((state) => state.append);
  const app = useSyncExternalStore(source.subscribe, source.getBook);
  const context = useMemo(() => ({ app, actions: ledgerActions(app, selectBook, t) }), [app, selectBook, t]);

  useEffect(() => app.subscribeLog(appendLog), [app, appendLog]);

  useEffect(() => {
    let checked: MetaRecords | undefined;
    let checking = false;
    let active = true;
    function checkDefaultWidgets() {
      const { status, operation } = app.getSnapshot();
      if (operation === "sync") checked = undefined;
      if (!active || checking || status !== "ready" || operation) return;
      const records = app.getMeta("widget");
      if (checked === records) return;
      checked = records;
      checking = true;
      void initializeDefaultWidgets(app, t, records).catch((error) => {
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

  return <LedgerContext.Provider value={context}>{children}</LedgerContext.Provider>;
}

function useLedgerContext() {
  const context = useContext(LedgerContext);
  if (!context) throw new Error("Ledger hooks require a LedgerProvider.");
  return context;
}

export function useLedger(): { data: RepositorySnapshot; actions: ReturnType<typeof ledgerActions> } {
  const { app, actions } = useLedgerContext();
  const data = useSyncExternalStore(app.subscribe, app.getSnapshot);
  return { data, actions };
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
  const { app } = useLedgerContext();
  const getSnapshot = useCallback(() => app.getMeta(type), [app, type]);
  const records = useSyncExternalStore(app.subscribe, getSnapshot);
  return readers[type](records) as ReturnType<(typeof readers)[Type]>;
}

type LedgerReads = Pick<LedgerData, "queryTransactions" | "readTransaction" | "readTransactionDates" | "readReportTransactions" | "searchTransactions" | "readAttachment">;

export function useLedgerQuery<Result>(load?: (app: LedgerReads) => Promise<Result>) {
  const { app } = useLedgerContext();
  const { data } = useLedger();
  const { view, status } = data;
  const [result, setResult] = useState<{
    app: LedgerData;
    view: RepositorySnapshot["view"];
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
    void load(app).then(
      (value) => { if (current) setResult({ app, view, load, data: value }); },
      (failure: unknown) => {
        if (current) setResult({ app, view, load, error: failure instanceof Error ? failure.message : String(failure) });
      },
    );
    return () => { current = false; };
  }, [app, load, status, view]);

  if (!load) return { loading: false };
  if (status === "error") return { loading: false, error: data.error };
  if (status !== "ready" || result?.app !== app || result.view !== view || result.load !== load) return { loading: true };
  return { data: result.data, error: result.error, loading: false };
}

interface LoadedPages extends TransactionPage {
  first: TransactionPage;
  loading: boolean;
  error?: string;
}

export function useTransactionPages(accountKey?: string, enabled = true) {
  const { app } = useLedgerContext();
  const loadFirst = useCallback((ledger: LedgerReads) => ledger.queryTransactions({ accountKey }), [accountKey]);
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
      const next = await app.queryTransactions({ accountKey, cursor: page.nextCursor });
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

