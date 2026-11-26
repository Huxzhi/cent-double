import type { RefObject } from "react";
import { X } from "lucide-react";
import { useBookMeta } from "@/app/store/ledger";
import type { useTransactionPages } from "@/app/store/ledger";
import type { LedgerView } from "@/domain/ledger-view";
import { useIntl } from "@/app/locale";
import { usePreference } from "@/app/store/preference";
import { useWorkspace } from "@/app/store/workspace";
import { accountLabel } from "../accounts/account-labels";
import { LedgerWidgetArea } from "../components/settings/ledger-widgets/ledger-widget-area";
import { TransactionPanel } from "../components/transactions/timeline/transaction-panel";

interface Props {
  book: string;
  ledger: LedgerView;
  timeline: ReturnType<typeof useTransactionPages>;
  accountKey?: string;
  scrollRef: RefObject<HTMLElement | null>;
}

export function LedgerPage({ book, ledger, timeline, accountKey, scrollRef }: Props) {
  const { t } = useIntl();
  const clearAccount = useWorkspace((state) => state.clearAccount);
  const accounts = useBookMeta("accounts");
  const { mainCurrency } = useBookMeta("book");
  const showMainCurrency = usePreference((state) => state.ledgerShowMainCurrency[book] ?? true);
  const account = accounts.find(({ key }) => key === accountKey);

  return (
    <>
      <div className="ledger-widgets"><LedgerWidgetArea book={book} /></div>
      {accountKey && (
        <button className="button mb-4 max-w-full self-start" type="button" aria-label={t("clearAccountFilter")} onClick={clearAccount}>
          <span className="min-w-0 truncate">{t("account")} · {accountLabel(account ?? { key: accountKey }, t)}</span>
          <X size={16} className="shrink-0" aria-hidden="true" />
        </button>
      )}
      <TransactionPanel key={book} {...timeline} ledger={ledger} accountKey={accountKey} hiddenCurrency={showMainCurrency ? undefined : mainCurrency}
        scrollRef={scrollRef} />
    </>
  );
}
