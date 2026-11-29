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
import { LedgerSyncButton } from "../components/transactions/timeline/ledger-sync-button";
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
      <div className="mb-1 flex min-w-0 shrink-0 items-center gap-2">
        {accountKey && (
          <button className="button min-w-0 shrink" type="button" aria-label={t("clearAccountFilter")} onClick={clearAccount}>
            <span className="min-w-0 truncate">{t("account")} · {accountLabel(account ?? { key: accountKey }, t)}</span>
            <X size={16} className="shrink-0" aria-hidden="true" />
          </button>
        )}
        <LedgerSyncButton key={book} />
      </div>
      <TransactionPanel key={book} {...timeline} ledger={ledger} accountKey={accountKey} hiddenCurrency={showMainCurrency ? undefined : mainCurrency}
        scrollRef={scrollRef} />
    </>
  );
}
