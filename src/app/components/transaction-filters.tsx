import type { CurrencyFile } from "@/domain/currency";
import type { EntryAccount } from "@/domain/account";
import { kinds } from "@/domain/transaction";
import type { TransactionFilters } from "@/domain/transaction-filters";
import type { TagOption } from "@/app/store/tags";
import { useIntl } from "@/app/locale";
import { accountLabel } from "../accounts/account-labels";

interface Props {
  accounts: readonly EntryAccount[];
  currencies: CurrencyFile;
  tags: readonly TagOption[];
  value: TransactionFilters;
  onChange: (patch: TransactionFilters) => void;
}

export function TransactionFiltersFields({ accounts, currencies, tags, value, onChange }: Props) {
  const { t } = useIntl();
  return (
    <>
      <label className="field">
        {t("kind")}
        <select className="control" value={value.kind ?? ""}
          onChange={(event) => onChange({ kind: kinds.find((kind) => kind === event.target.value) })}>
          <option value="">{t("widgetAny")}</option>
          {kinds.map((kind) => <option key={kind} value={kind}>{t(kind)}</option>)}
        </select>
      </label>
      <label className="field">
        {t("account")}
        <select className="control" value={value.accountKey ?? ""} onChange={(event) => onChange({ accountKey: event.target.value || undefined })}>
          <option value="">{t("widgetAny")}</option>
          {accounts.map((account) => <option key={account.key} value={account.key}>{accountLabel(account, t)}</option>)}
          {value.accountKey && !accounts.some(({ key }) => key === value.accountKey) &&
            <option value={value.accountKey}>{value.accountKey}</option>}
        </select>
      </label>
      <label className="field">
        {t("currency")}
        <select className="control" value={value.currency ?? ""} onChange={(event) => onChange({ currency: event.target.value || undefined })}>
          <option value="">{t("widgetAny")}</option>
          {Object.keys(currencies).map((currency) => <option key={currency} value={currency}>{currency}</option>)}
          {value.currency && !Object.hasOwn(currencies, value.currency) && <option value={value.currency}>{value.currency}</option>}
        </select>
      </label>
      <label className="field">
        {t("tags")}
        <select className="control" value={value.tagKey ?? ""} onChange={(event) => onChange({ tagKey: event.target.value || undefined })}>
          <option value="">{t("widgetAny")}</option>
          {tags.map(({ key, name }) => <option key={key} value={key}>{name ?? key}</option>)}
          {value.tagKey && !tags.some(({ key }) => key === value.tagKey) && <option value={value.tagKey}>{value.tagKey}</option>}
        </select>
      </label>
    </>
  );
}
