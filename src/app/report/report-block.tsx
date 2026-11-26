import type { EntryAccount } from "@/domain/account";
import { kinds } from "@/domain/transaction";
import type { ReportBlock } from "@/app/store/report-fields";
import { useIntl } from "@/app/locale";
import { formatDecimal } from "../../reports/decimal-amount";
import { formatPostingAmounts } from "../../reports/format-posting-amounts";
import { summarizeAccountTotals } from "../../reports/account-totals";
import type { ReportData } from "../../reports/report-data";

export const reportBlockLabels = {
  count: "widgetTransactionCount", byKind: "transactionCountByKind", postingTotals: "widgetPostingTotals", accountTotals: "widgetAccountTotals",
} as const;

interface Props {
  block: ReportBlock;
  data: ReportData;
  accounts: readonly EntryAccount[];
  formatter: Intl.NumberFormat;
}

export function ReportBlockContent({ block, data, accounts, formatter }: Props) {
  const { t } = useIntl();
  if (block === "count") return <p className="text-xl font-semibold tabular-nums">{formatter.format(data.count)}</p>;
  if (block === "byKind") {
    return data.count ? (
      <ul className="grid gap-1.5 text-sm">
        {kinds.map((kind) => {
          const count = data.counts.get(kind);
          if (!count) return null;
          return (
            <li key={kind} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-1">
              <span>{t(kind)}</span><span className="tabular-nums">{formatter.format(count)}</span>
              <span aria-hidden="true" className="col-span-2 h-1.5 rounded-full bg-inset">
                <span className="block h-full rounded-full bg-accent" style={{ width: `${count / data.count * 100}%` }} />
              </span>
            </li>
          );
        })}
      </ul>
    ) : <p className="text-sm text-soft">{t("widgetNoData")}</p>;
  }
  if (block === "accountTotals") {
    const totals = summarizeAccountTotals(data.postings, accounts);
    if (!totals.length) return <p className="caption">{t("widgetNoIncomeExpensePostings")}</p>;
    return (
      <table className="w-full table-fixed border-collapse text-sm tabular-nums">
        <thead className="text-xs text-soft">
          <tr>
            <th scope="col" className="w-1/5 pb-2 pr-2 text-left font-medium">{t("currency")}</th>
            <th scope="col" className="pb-2 pr-2 text-right font-medium">{t("widgetExpenseTotal")}</th>
            <th scope="col" className="pb-2 text-right font-medium">{t("widgetIncomeTotal")}</th>
          </tr>
        </thead>
        <tbody>
          {totals.map(({ currency, expense, income }) => (
            <tr key={currency} className="border-t border-line">
              <th scope="row" className="py-2 pr-2 text-left font-medium wrap-anywhere">{currency}</th>
              <td className="py-2 pr-2 text-right font-semibold text-danger wrap-anywhere">{formatDecimal(expense, formatter)}</td>
              <td className="py-2 text-right font-semibold text-accent wrap-anywhere">{formatDecimal(income, formatter)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  return (
    <dl className="grid gap-1 text-sm">
      {(["debit", "credit"] as const).map((side) => {
        const totals = formatPostingAmounts(data.postings.filter((posting) => posting.side === side), formatter);
        return (
          <div key={side} className="flex justify-between gap-3">
            <dt className="shrink-0 text-soft">{t(side)}</dt>
            <dd className="min-w-0 text-right tabular-nums wrap-anywhere">
              {totals.length ? totals.map(({ currency, amount }) => <div key={currency}>{amount} {currency}</div>) : "—"}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
