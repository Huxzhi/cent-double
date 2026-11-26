import { useId } from "react";
import type { RefObject } from "react";
import { Plus, Trash2 } from "lucide-react";
import { kinds } from "@/domain/transaction";
import type { CurrencyFile } from "@/domain/currency";
import type { EntryAccount } from "@/domain/account";
import type { Posting } from "@/domain/posting";
import type { TransactionKind } from "@/domain/transaction";
import { useIntl } from "@/app/locale";
import { accountLabel } from "../../../accounts/account-labels";
import { TransactionTimeField } from "./transaction-time-field";
import { AmountInput } from "../../amount-input";

export interface AdvancedDetails {
  description: string;
  kind: TransactionKind;
  time: string;
  end: string;
}

interface Props {
  details: AdvancedDetails;
  postings: readonly (Posting & { fieldId: string })[];
  currencies: CurrencyFile;
  accounts: readonly EntryAccount[];
  amountInput: RefObject<HTMLInputElement | null>;
  activeFieldId?: string;
  onDetailsChange: (change: Partial<AdvancedDetails>) => void;
  onPostingChange: (fieldId: string, change: Partial<Posting>) => void;
  onAmountFocus: (fieldId: string) => void;
  onAddPosting: () => void;
  onRemovePosting: (fieldId: string) => void;
}

export function AdvancedTransactionFields({
  details, postings, currencies, accounts, amountInput, activeFieldId,
  onDetailsChange, onPostingChange, onAmountFocus, onAddPosting, onRemovePosting,
}: Props) {
  const { t } = useIntl();
  const accountList = useId();
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="field">{t("description")}
          <input className="control" value={details.description} onChange={(event) => onDetailsChange({ description: event.target.value })} />
        </label>
        <label className="field">{t("kind")}
          <select className="control" value={details.kind} onChange={(event) => onDetailsChange({ kind: event.target.value as TransactionKind })}>
            {kinds.map((value) => <option value={value} key={value}>{t(value)}</option>)}
          </select>
        </label>
        <TransactionTimeField value={details.time} onChange={(time) => onDetailsChange({ time })} />
        <label className="field">{t("end")}
          <input className="control font-mono" value={details.end} onChange={(event) => onDetailsChange({ end: event.target.value })} />
        </label>
      </div>
      <fieldset className="min-w-0">
        <legend className="mb-2 font-semibold">{t("postings")}</legend>
        <datalist id={accountList}>
          {accounts.filter(({ archived }) => !archived).map((account) => (
            <option key={account.key} value={account.key} label={accountLabel(account, t)} />
          ))}
        </datalist>
        <div className="grid gap-2">
          {postings.map(({ fieldId, accountKey, side, amount, currency }) => (
            <div key={fieldId} className="grid grid-cols-2 items-end gap-2 rounded-lg border border-line p-2 sm:grid-cols-[2fr_1fr_1fr_1fr_auto]">
              <label className="field">{t("account")}
                <input className="control" list={accountList} required value={accountKey}
                  onChange={(event) => onPostingChange(fieldId, { accountKey: event.target.value })} />
              </label>
              <label className="field">{t("side")}
                <select className="control" value={side} onChange={(event) => onPostingChange(fieldId, { side: event.target.value as Posting["side"] })}>
                  <option value="debit">{t("debit")}</option><option value="credit">{t("credit")}</option>
                </select>
              </label>
              <label className="field">{t("currency")}
                <select className="control" value={currency} onChange={(event) => onPostingChange(fieldId, { currency: event.target.value })}>
                  {Object.keys(currencies).map((code) => <option key={code}>{code}</option>)}
                </select>
              </label>
              <label className="field">{t("amount")}
                <AmountInput
                  ref={fieldId === activeFieldId ? amountInput : undefined}
                  className={`control font-mono ${fieldId === activeFieldId ? "border-accent" : ""}`}
                  required
                  inputMode="none"
                  value={amount}
                  decimals={currencies[currency]?.decimals}
                  onFocus={() => onAmountFocus(fieldId)}
                  onClick={() => onAmountFocus(fieldId)}
                  onValueChange={(value) => onPostingChange(fieldId, { amount: value })} />
              </label>
              {postings.length > 2 && <button type="button" className="button size-11 justify-self-start p-0" aria-label={t("removePosting")}
                onClick={() => onRemovePosting(fieldId)}><Trash2 size={16} aria-hidden="true" /></button>}
            </div>
          ))}
        </div>
        <button className="button mt-2" type="button"
          onClick={onAddPosting}>
          <Plus size={16} aria-hidden="true" />{t("addPosting")}
        </button>
      </fieldset>
    </>
  );
}
