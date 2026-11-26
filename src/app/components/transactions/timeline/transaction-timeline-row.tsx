import { ArrowLeftRight, ArrowRight, ChevronRight, ReceiptText } from "lucide-react";
import type { EntryAccount } from "@/domain/account";
import type { Posting } from "@/domain/posting";
import type { TransactionProjection } from "@/domain/transaction-projection";
import { useIntl } from "@/app/locale";
import { AccountIcon } from "../../../accounts/account-icon";
import { accountLabel } from "../../../accounts/account-labels";
import { formatPostingAmounts } from "../../../../reports/format-posting-amounts";
import { dialogs } from "@/app/store/dialogs";
import { useWorkspace } from "@/app/store/workspace";
import { TransactionPreviewDialog } from "./transaction-preview";
import { summarizeTransaction } from "./transaction-summary";

interface Props {
  row: TransactionProjection;
  accounts: ReadonlyMap<string, EntryAccount>;
  formatter: Intl.NumberFormat;
  pending: boolean;
  accountKey?: string;
  hiddenCurrency?: string;
}

const amountStyle = {
  outgoing: { sign: "−", className: "text-danger" },
  incoming: { sign: "+", className: "text-accent" },
  neutral: { sign: "", className: "text-ink" },
};

export function TransactionTimelineRow({ row, accounts, formatter, pending, accountKey, hiddenCurrency }: Props) {
  const { t } = useIntl();
  const iconSide = row.kind === "expense" ? "credit" : row.kind === "income" ? "debit" : undefined;
  const iconPosting = iconSide && row.postings.find(({ side }) => side === iconSide);
  const iconAccount = iconPosting ? accounts.get(iconPosting.accountKey) : undefined;
  const DefaultIcon = row.kind === "transfer" ? ArrowLeftRight : ReceiptText;
  const { category, from, to, amounts } = summarizeTransaction(row, accounts);
  const names = (postings: readonly Posting[]) =>
    Array.from(new Set(postings.map(({ accountKey }) => accountLabel(accounts.get(accountKey) ?? { key: accountKey }, t)))).join(" · ");
  const categories = names(category);
  const description = row.description.trim();
  const title = (!accountKey && categories) || description || t(row.kind);
  const source = accountKey ? "" : names(from);
  const destination = accountKey ? accountLabel(accounts.get(accountKey) ?? { key: accountKey }, t) : names(to);
  const accountAmounts = accountKey ? (["debit", "credit"] as const).flatMap((side) =>
    formatPostingAmounts(row.postings.filter((posting) => posting.accountKey === accountKey && posting.side === side), formatter)
      .map((amount) => ({ ...amount, side })),
  ) : [];

  async function preview() {
    useWorkspace.getState().notify();
    const result = await dialogs.open(TransactionPreviewDialog, { rowId: row.id });
    if (result.status === "confirmed") useWorkspace.getState().notify(t("saved"));
  }

  return (
    <button type="button" className="transaction-summary" aria-haspopup="dialog" onClick={() => { void preview(); }}>
      <span className="transaction-node grid place-items-center rounded-full border border-line bg-panel text-accent">
        {iconAccount ? <AccountIcon account={iconAccount} size={19} /> : <DefaultIcon size={19} strokeWidth={1.8} aria-hidden="true" />}
      </span>
      <span className="transaction-row-content">
        <span className="grid min-w-0 gap-1">
          <span className="font-semibold leading-snug wrap-anywhere">{title}</span>
          {(source || destination || pending) && (
            <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-soft">
              {(source || destination) && (
                <span className="inline-flex min-w-0 flex-wrap items-center gap-1 rounded-md bg-selection px-1.5 py-0.5 wrap-anywhere">
                  {source && <span className="min-w-0">{source}</span>}
                  {source && destination && <ArrowRight size={12} aria-hidden="true" />}
                  {destination && <span className="min-w-0">{destination}</span>}
                </span>
              )}
              {pending && <span className="rounded-md border border-caution/40 px-1.5 py-0.5 text-caution">{t("pending")}</span>}
            </span>
          )}
          {description && description !== title && <span className="text-sm text-soft wrap-anywhere">{description}</span>}
        </span>
        <span className="transaction-amounts grid gap-0.5 text-right tabular-nums wrap-anywhere">
          {accountKey ? accountAmounts.map(({ side, amount, currency }) => (
            <span key={`${side}:${currency}`} className="font-semibold leading-tight">
              <span className="text-xs font-medium text-soft">{t(side)} </span>{amount}
              {currency !== hiddenCurrency && <span className="text-xs font-medium"> {currency}</span>}
            </span>
          )) : amounts.flatMap(({ postings, tone }) =>
            formatPostingAmounts(postings, formatter).map(({ amount, currency }) => (
              <span key={`${tone}:${currency}`} className={`font-semibold leading-tight ${amountStyle[tone].className}`}>
                {amountStyle[tone].sign}{amount}
                {currency !== hiddenCurrency && <span className="text-xs font-medium"> {currency}</span>}
              </span>
            )),
          )}
          <span className="flex items-center justify-end gap-1 text-xs text-soft">
            <time dateTime={row.time} title={row.time}>{row.time.slice(11, 16)}</time>
            <ChevronRight size={13} className="shrink-0" aria-hidden="true" />
          </span>
        </span>
      </span>
    </button>
  );
}
