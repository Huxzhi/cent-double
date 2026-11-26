import { useCallback, useEffect, useMemo } from "react";
import type { RefObject } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Wallet } from "lucide-react";
import { useBookMeta, useLedgerQuery } from "@/app/store/ledger";
import type { LedgerData } from "@/data";
import { useIntl } from "@/app/locale";
import type { LedgerView } from "@/domain/ledger-view";
import type { TransactionProjection } from "@/domain/transaction-projection";
import { localDay } from "../../../../reports/local-day";
import { formatDecimal } from "../../../../reports/decimal-amount";
import { TransactionTimelineRow } from "./transaction-timeline-row";
import { summarizeTimelineDays, timelineDateFormatter, timelineItems } from "./timeline-days";
import "./timeline.css";

interface Props {
  ledger: LedgerView;
  transactions: readonly TransactionProjection[];
  ready: boolean;
  accountKey?: string;
  hiddenCurrency?: string;
  error?: string;
  hasMore: boolean;
  loadingMore: boolean;
  loadMoreError?: string;
  loadMore: () => Promise<void>;
  scrollRef: RefObject<HTMLElement | null>;
}

export function TransactionPanel({
  ledger, transactions, ready, accountKey, hiddenCurrency, error, hasMore, loadingMore, loadMoreError, loadMore, scrollRef,
}: Props) {
  const { locale, t } = useIntl();
  const todayKey = localDay(new Date());
  const formatDate = useMemo(() => timelineDateFormatter(locale, todayKey), [locale, todayKey]);
  const numberFormatter = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const accountOptions = useBookMeta("accounts");
  const accounts = useMemo(() => new Map(accountOptions.map((account) => [account.key, account])), [accountOptions]);
  const items = useMemo(() => timelineItems(transactions, hasMore), [transactions, hasMore]);
  const { from, to } = useMemo(() => {
    const dates = transactions.map((row) => row.time.slice(0, 10)).sort();
    return { from: dates[0], to: dates.at(-1) };
  }, [transactions]);
  // Query complete days: a transaction page may stop in the middle of a day.
  const loadDays = useCallback((app: Pick<LedgerData, "readReportTransactions">) =>
    app.readReportTransactions({ accountKey, from, to }), [accountKey, from, to]);
  const dailyQuery = useLedgerQuery(hasMore && from ? loadDays : undefined);
  const dailyTotals = useMemo(() => summarizeTimelineDays(
    hasMore ? dailyQuery.data ?? [] : transactions, accountOptions,
  ), [hasMore, dailyQuery.data, transactions, accountOptions]);
  const getItemKey = useCallback((index: number) => items[index].key, [items]);
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    getItemKey,
    estimateSize: (index) => "date" in items[index] ? 48 : 92,
    overscan: 8,
    useFlushSync: false,
  });
  const virtualItems = virtualizer.getVirtualItems();
  const lastIndex = virtualItems.at(-1)?.index;

  useEffect(() => {
    if (hasMore && !loadingMore && !loadMoreError && lastIndex !== undefined && lastIndex >= items.length - 8) {
      void loadMore();
    }
  }, [hasMore, loadingMore, loadMoreError, lastIndex, items.length, loadMore]);


  return (
    <section ref={scrollRef} aria-label={t("transactions")} className="transaction-timeline">
      <p aria-live="polite" aria-atomic="true" className="sr-only">{ledger.pendingCount} {t("awaiting")}</p>
      {!items.length ? (
        <div className="panel grid min-h-56 content-center justify-items-center gap-3 px-5 py-8 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-selection text-accent">
            <Wallet size={24} strokeWidth={1.65} aria-hidden="true" />
          </span>
          {error ? <p className="max-w-70 text-sm text-danger wrap-anywhere" role="alert">{error}</p> : (
            <p className="caption max-w-70">{!ready ? t("loading") : t(accountKey ? "emptyAccount" : "emptyLedger")}</p>
          )}
        </div>
      ) : (
        <ol className="transaction-virtual-list" style={{ height: virtualizer.getTotalSize() }}>
          {virtualItems.map(({ index, start, key }) => {
            const item = items[index];
            return (
              <li key={key} ref={virtualizer.measureElement} data-index={index} aria-posinset={index + 1} aria-setsize={items.length}
                className="transaction-virtual-item" data-timeline-end={"row" in item && item.last || undefined}
                data-transaction={"row" in item || undefined} style={{ transform: `translateY(${start}px)` }}>
                {"date" in item ? (
                  <div className="transaction-day-label text-soft">
                    <h2 className="text-sm font-semibold">
                      <time dateTime={item.date} title={item.date}>{formatDate(item.date)}</time>
                    </h2>
                    <div className="transaction-day-totals text-xs tabular-nums" aria-busy={hasMore && dailyQuery.loading}>
                      {hasMore && dailyQuery.error ? <span role="alert">{dailyQuery.error}</span>
                        : hasMore && dailyQuery.loading ? <span>{t("loadingTransactions")}</span>
                        : dailyTotals.get(item.date)?.map(({ currency, expense, income }) => (
                          <span key={currency} className="flex flex-wrap gap-x-3 gap-y-1">
                            <span>{t("expense")} {formatDecimal(expense, numberFormatter)}{currency !== hiddenCurrency && ` ${currency}`}</span>
                            <span>{t("income")} {formatDecimal(income, numberFormatter)}{currency !== hiddenCurrency && ` ${currency}`}</span>
                          </span>
                        ))}
                    </div>
                  </div>
                ) : (
                  <TransactionTimelineRow
                    row={item.row}
                    accounts={accounts}
                    formatter={numberFormatter}
                    pending={item.row.index === null || ledger.pending.has(item.row.id)}
                    accountKey={accountKey}
                    hiddenCurrency={hiddenCurrency}
                  />
                )}
              </li>
            );
          })}
        </ol>
      )}
      {loadingMore && <p className="caption py-3 text-center" role="status">{t("loadingTransactions")}</p>}
      {loadMoreError && (
        <div className="grid justify-items-center gap-2 py-3">
          <p className="text-sm text-danger wrap-anywhere" role="alert">{loadMoreError}</p>
          <button className="button" type="button" onClick={() => { void loadMore(); }}>{t("retryTransactions")}</button>
        </div>
      )}
    </section>
  );
}
