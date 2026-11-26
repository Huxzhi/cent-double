import { useId } from "react";
import type { ReactNode, RefObject } from "react";
import { ChevronDown } from "lucide-react";
import type { CurrencyFile } from "@/domain/currency";
import type { TagOption } from "@/app/store/tags";
import { useIntl } from "@/app/locale";
import { AmountInput } from "../../amount-input";

interface AccountSelectProps {
  label: string;
  options: readonly TagOption[];
  value: string;
  onChange: (value: string) => void;
  form?: string;
  disabled?: boolean;
}

function AccountSelect({ label, options, value, onChange, form, disabled }: AccountSelectProps) {
  const { t } = useIntl();
  return (
    <label className="field">
      {label}
      <select className="control" form={form} disabled={disabled} value={value} required onChange={(event) => onChange(event.target.value)}>
        <option value="" disabled>{t(options.length ? "selectAccount" : "noAccounts")}</option>
        {options.map(({ key, name }) => <option key={key} value={key}>{name}</option>)}
      </select>
    </label>
  );
}

interface Props {
  formId: string;
  amountRef: RefObject<HTMLInputElement | null>;
  amount: string;
  currency: string;
  currencies: CurrencyFile;
  disabled?: boolean;
  onAmountChange: (value: string) => void;
  onCurrencyChange: (value: string) => void;
}

export function QuickTransactionAmount({ formId, amountRef, amount, currency, currencies, disabled, onAmountChange, onCurrencyChange }: Props) {
  const { t } = useIntl();

  return (
    <fieldset disabled={disabled} className="grid min-w-0 grid-cols-[minmax(0,1fr)_4rem] items-center gap-1">
      <label className="field gap-0">
        <span className="sr-only">{t("amount")}</span>
        <AmountInput ref={amountRef} form={formId} className="control h-11 px-1.5 font-mono text-xl tabular-nums sm:text-2xl" value={amount}
          decimals={currencies[currency]?.decimals} placeholder="0" required onValueChange={onAmountChange} />
      </label>
      <label className="field gap-0">
        <span className="sr-only">{t("currency")}</span>
        <select form={formId} className="control h-11 px-1 text-sm" value={currency} onChange={(event) => onCurrencyChange(event.target.value)}>
          {Object.keys(currencies).map((code) => <option key={code}>{code}</option>)}
        </select>
      </label>
    </fieldset>
  );
}

interface ControlsProps {
  formId: string;
  asset: AccountSelectProps;
  tagChoices: ReactNode;
  hasTags: boolean;
  selectedTagNames: string;
  canSave: boolean;
  error: string;
}

export function QuickTransactionControls({ formId, asset, tagChoices, hasTags, selectedTagNames, canSave, error }: ControlsProps) {
  const { t } = useIntl();
  const labelId = useId();
  const selectionId = useId();
  const tagSummary = selectedTagNames || t("selectTags");

  return (
    <div className="relative mx-auto grid max-w-xl grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2 px-3 pt-2 sm:px-6">
      {error && <p role="alert" className="col-span-full max-h-14 overflow-y-auto break-words text-sm text-danger">{error}</p>}
      <AccountSelect {...asset} form={formId} />
      <div className="field">
        <span id={labelId}>{t("tags")}</span>
        {hasTags ? (
          <details>
            <summary aria-labelledby={`${labelId} ${selectionId}`} title={tagSummary}
              className="control flex list-none items-center justify-between gap-1 [&::-webkit-details-marker]:hidden">
              <span id={selectionId} className="min-w-0 truncate">{tagSummary}</span>
              <ChevronDown size={16} className="shrink-0" aria-hidden="true" />
            </summary>
            <div className="absolute inset-x-3 bottom-full z-10 max-h-[min(32dvh,12rem)] overflow-y-auto rounded-xl border border-line bg-panel p-2 shadow-lg sm:inset-x-6">
              {tagChoices}
            </div>
          </details>
        ) : <span className="control flex items-center text-soft">{t("noTags")}</span>}
      </div>
      <button type="submit" form={formId} className="button button-primary" aria-label={t("save")} disabled={!canSave}>
        {t("saveShort")}
      </button>
    </div>
  );
}
