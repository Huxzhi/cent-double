import { useId, useLayoutEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { v7 } from "uuid";
import { useBookMeta, useLedgerApp } from "@/app/store/ledger";
import { defineDialog } from "@/app/store/dialogs";
import type { DialogProps } from "@/app/store/dialogs";
import type { EntryAccount } from "@/domain/account";
import type { Attachment } from "@/domain/attachment";
import type { Posting } from "@/domain/posting";
import type { TransactionAction } from "@/domain/transaction-action";
import type { TransactionProjection } from "@/domain/transaction-projection";
import { useIntl } from "@/app/locale";
import { defaultQuickAccounts } from "@/app/store/accounts";
import { NumericKeypad } from "../components/numeric-keypad";
import { calculateAmount } from "../components/amount-expression";
import { PopupLayout } from "@/app/layout/popup-layout";
import { AdvancedTransactionFields } from "../components/transactions/editor/advanced-transaction-fields";
import type { AdvancedDetails } from "../components/transactions/editor/advanced-transaction-fields";
import { accountLabel, isPresetAccount } from "../accounts/account-labels";
import { QuickTransactionControls, QuickTransactionAmount } from "../components/transactions/editor/quick-transaction-fields";
import { AccountCategoryPicker } from "../components/transactions/editor/account-category-picker";
import { TransactionTimeField } from "../components/transactions/editor/transaction-time-field";
import { currentTransactionTime } from "../components/transactions/editor/transaction-time";
import { TransactionAttachments } from "../components/transactions/transaction-attachments";
import "./transaction-editor.css";

type EditorProps = DialogProps<{ row?: TransactionProjection }, { transactionId: string }>;

const modes = ["expense", "income", "advanced"] as const;
export const TransactionEditorDialog = defineDialog({ component: TransactionEditorPage });
type EntryMode = (typeof modes)[number];

function selectedAccount(options: readonly EntryAccount[], value: string | undefined, fallback: string) {
  if (options.some(({ key }) => key === value)) return value ?? "";
  return fallback;
}

function postingFields(postings: readonly Posting[]) {
  return postings.map((posting) => ({ ...posting, fieldId: crypto.randomUUID() }));
}

export function TransactionEditorPage({ params: { row }, dialog }: EditorProps) {
  const app = useLedgerApp();
  const currencies = useBookMeta("currency");
  const accountOptions = useBookMeta("accounts");
  const knownTags = useBookMeta("tags");
  const { t } = useIntl();
  const formId = useId();
  const [mode, setMode] = useState<EntryMode>(row ? "advanced" : "expense");
  const [visitedAdvanced, setVisitedAdvanced] = useState(!!row);
  const [details, setDetails] = useState<AdvancedDetails>(() => ({
    description: row?.description ?? "",
    kind: row?.kind ?? "expense",
    time: row?.time ?? currentTransactionTime(),
    end: row?.end ?? "",
  }));
  const currency = Object.keys(currencies)[0] ?? "CNY";
  const [postings, setPostings] = useState(() => postingFields(row?.postings ?? []));
  const [tags, setTags] = useState<readonly string[]>(row?.tags ?? []);
  const [attachmentIds, setAttachmentIds] = useState<readonly string[]>(row?.attachmentIds ?? []);
  const [draftAttachments, setDraftAttachments] = useState<readonly Attachment[]>([]);
  const [quickAmount, setQuickAmount] = useState("");
  const [quickCurrency, setQuickCurrency] = useState(currency);
  const [quickAccounts, setQuickAccounts] = useState<Partial<Record<"income" | "expense" | "asset", string>>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const disabled = busy;
  const [activeFieldId, setActiveFieldId] = useState<string>();
  const amountInput = useRef<HTMLInputElement>(null);
  const quickAmountInput = useRef<HTMLInputElement>(null);
  const activeIndex = postings.findIndex(({ fieldId }) => fieldId === activeFieldId);
  const activePosting = postings[activeIndex];
  const advanced = mode === "advanced";
  const quickKind = mode === "income" ? "income" : "expense";
  const accounts = accountOptions.filter(({ archived }) => !archived)
    .map((account) => ({ ...account, name: accountLabel(account, t) }));
  const usePresets = accountOptions.every(({ key, name }) => isPresetAccount(key) && !name);
  const categoryOptions = accounts.filter(({ type }) => type === quickKind);
  const assetOptions = accounts.filter(({ type }) => type === "asset");
  const defaultCategory = defaultQuickAccounts[quickKind];
  const categoryKey = selectedAccount(categoryOptions, quickAccounts[quickKind],
    usePresets && categoryOptions.some(({ key }) => key === defaultCategory) ? defaultCategory : "");
  const assetKey = selectedAccount(assetOptions, quickAccounts.asset,
    usePresets && assetOptions.some(({ key }) => key === defaultQuickAccounts.asset) ? defaultQuickAccounts.asset : "");
  const tagOptions = [...knownTags, ...tags
    .filter((key) => !knownTags.some((option) => option.key === key))
    .map((key) => ({ key, name: key }))];
  const selectedTagNames = tagOptions.filter(({ key }) => tags.includes(key)).map(({ name }) => name).join(", ");
  const tagChoices = (
    <div className="flex flex-wrap gap-2">
      {tagOptions.map(({ key, name }) => (
        <button key={key} type="button" aria-pressed={tags.includes(key)} disabled={disabled}
          onClick={() => setTags((current) => current.includes(key) ? current.filter((tag) => tag !== key) : [...current, key])}
          className="button max-w-full rounded-full break-all aria-pressed:border-accent aria-pressed:bg-selection aria-pressed:text-accent">
          {name}
        </button>
      ))}
    </div>
  );

  useLayoutEffect(() => {
    amountInput.current?.scrollIntoView({ block: "nearest" });
  }, [activeFieldId]);

  function closeKeypad() {
    if (activePosting) {
      try { updatePosting(activePosting.fieldId, { amount: resolvedAmount(activePosting.amount, activePosting.currency) }); }
      catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); return; }
    }
    amountInput.current?.focus({ preventScroll: true });
    setActiveFieldId(undefined);
  }

  function updatePosting(fieldId: string, value: Partial<Posting>) {
    setPostings((current) => current.map((item) => item.fieldId === fieldId ? { ...item, ...value } : item));
  }

  function resolvedAmount(value: string, code: string) {
    const result = calculateAmount(value, currencies[code]?.decimals);
    if (result.error) throw new Error(t(result.error));
    return result.value;
  }

  function quickPostings(calculate = false): Posting[] {
    const amount = calculate ? resolvedAmount(quickAmount, quickCurrency) : quickAmount.trim();
    const debit = quickKind === "expense" ? categoryKey : assetKey;
    const credit = quickKind === "expense" ? assetKey : categoryKey;
    return [
      { accountKey: debit, side: "debit", currency: quickCurrency, amount },
      { accountKey: credit, side: "credit", currency: quickCurrency, amount },
    ];
  }

  function changeMode(next: EntryMode) {
    if (next === mode) return;
    if (next === "advanced" && !visitedAdvanced) {
      try { setPostings(postingFields(quickPostings(!!quickAmount.trim()))); }
      catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); return; }
      setDetails((current) => ({ ...current, kind: quickKind }));
      setVisitedAdvanced(true);
    }
    setActiveFieldId(undefined);
    setError("");
    setMode(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    setError("");
    setBusy(true);
    const { description, kind, time, end } = details;
    try {
      const change: TransactionAction = {
        action: "set",
        payload: {
          transactionId: row?.id ?? v7(),
          description: description.trim(),
          kind: advanced ? kind : quickKind,
          time: time.trim(),
          ...(end.trim() ? { end: end.trim() } : {}),
          postings: advanced ? postings.map(({ accountKey, side, currency, amount }) => ({
            accountKey: accountKey.trim(), side, currency, amount: resolvedAmount(amount, currency),
          })) : quickPostings(true),
          tags,
          attachmentIds,
          ...(row?.relatedTransactionIds ? { relatedTransactionIds: row.relatedTransactionIds } : {}),
        },
      };
      await app.events.append(change, { expected: row, attachments: draftAttachments });
      dialog.resolve({ transactionId: change.payload.transactionId });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  }

  const attachmentFields = <TransactionAttachments ids={attachmentIds} drafts={draftAttachments} disabled={disabled}
    compact={!advanced} onChange={({ ids, drafts }) => {
      setAttachmentIds(ids);
      setDraftAttachments(drafts);
    }} />;

  return (
    <PopupLayout
      title={row ? t("editTitle") : undefined}
      accessibleTitle={t(row ? "editTitle" : "new")}
      closeDisabled={disabled}
      scrollKey={mode}
      compact={!advanced}
      toolbar={!row && (
        <div role="group" aria-label={t("entryMode")} className="inline-flex rounded-xl bg-inset">
          {modes.map((item) => (
            <button key={item} type="button" aria-pressed={mode === item} disabled={disabled} onClick={() => changeMode(item)}
              className="min-h-11 min-w-11 shrink-0 whitespace-nowrap rounded-lg px-1 text-sm font-semibold text-soft hover:text-ink aria-pressed:bg-panel aria-pressed:text-accent aria-pressed:shadow-sm">
              {t(item)}
            </button>
          ))}
        </div>
      )}
      headerContent={!advanced && (
        <QuickTransactionAmount
          formId={formId}
          amountRef={quickAmountInput}
          amount={quickAmount}
          currency={quickCurrency}
          currencies={currencies}
          disabled={disabled}
          onAmountChange={setQuickAmount}
          onCurrencyChange={setQuickCurrency}
        />
      )}
      footerToolbar={!advanced && (
        <>
          <QuickTransactionControls
            formId={formId}
            asset={{
              label: t("assetAccount"),
              options: assetOptions,
              value: assetKey,
              disabled,
              onChange: (key) => setQuickAccounts((current) => ({ ...current, asset: key })),
            }}
            tagChoices={tagChoices}
            hasTags={tagOptions.length > 0}
            selectedTagNames={selectedTagNames}
            canSave={!disabled && !!categoryKey && !!assetKey}
            error={error}
          />
          <div className="relative mx-auto flex w-full max-w-xl items-center gap-2 px-3 pt-2 sm:px-6">
            <TransactionTimeField compact value={details.time} disabled={disabled}
              onChange={(time) => setDetails((current) => ({ ...current, time }))} />
            {attachmentFields}
            <label className="min-w-0 flex-1">
              <span className="sr-only">{t("note")}</span>
              <input form={formId} className="control" aria-label={t("note")} placeholder={t("note")} disabled={disabled}
                value={details.description} onChange={(event) => setDetails((current) => ({ ...current, description: event.target.value }))} />
            </label>
          </div>
        </>
      )}
      footer={!advanced ? (
        <div className="transaction-quick-keypad mx-auto max-w-sm px-3 py-2 sm:px-5 sm:py-3">
          <NumericKeypad
            value={quickAmount}
            inputRef={quickAmountInput}
            maxFractionDigits={currencies[quickCurrency]?.decimals}
            onChange={setQuickAmount}
            disabled={disabled}
          />
        </div>
      ) : activePosting && (
        <div className="mx-auto grid max-w-sm gap-2 px-5 py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-soft wrap-anywhere">{t("posting")} {activeIndex + 1} · {t(activePosting.side)} · {activePosting.currency}</p>
              <output className="block font-mono text-lg break-all">{activePosting.amount || "0"}</output>
            </div>
            <button type="button" className="button" onClick={closeKeypad} disabled={disabled}>{t("done")}</button>
          </div>
          <NumericKeypad
            value={activePosting.amount}
            inputRef={amountInput}
            maxFractionDigits={currencies[activePosting.currency]?.decimals}
            onChange={(amount) => updatePosting(activePosting.fieldId, { amount })}
            disabled={disabled}
          />
        </div>
      )}
    >
      <form id={formId} onSubmit={submit} className={advanced ? "grid gap-5" : "mx-auto grid max-w-xl gap-3"} onFocus={(event) => {
        if (advanced && event.target instanceof HTMLInputElement && event.target.inputMode !== "none") setActiveFieldId(undefined);
      }}>
        {advanced ? (
          <fieldset disabled={disabled} className="grid min-w-0 gap-5">
            <AdvancedTransactionFields
              details={details}
              postings={postings}
              currencies={currencies}
              accounts={accountOptions}
              amountInput={amountInput}
              activeFieldId={activeFieldId}
              onDetailsChange={(change) => setDetails((current) => ({ ...current, ...change }))}
              onPostingChange={updatePosting}
              onAmountFocus={setActiveFieldId}
              onAddPosting={() => setPostings((current) => [...current, ...postingFields([{ accountKey: "", side: "debit", currency, amount: "" }])])}
              onRemovePosting={(fieldId) => setPostings((current) => current.filter((item) => item.fieldId !== fieldId))}
            />
          </fieldset>
        ) : (
          <fieldset disabled={disabled} className="grid min-w-0 gap-2 sm:gap-3">
            <AccountCategoryPicker
              amountRef={quickAmountInput}
              label={t(quickKind === "expense" ? "expenseAccount" : "incomeAccount")}
              options={categoryOptions}
              value={categoryKey}
              onChange={(key) => setQuickAccounts((current) => ({ ...current, [quickKind]: key }))}
            />
          </fieldset>
        )}
        {advanced && attachmentFields}
        {advanced && (
          <>
            <fieldset disabled={disabled} className="min-w-0">
              <legend className="mb-1.5 text-sm font-medium text-soft">{t("tags")}</legend>
              {tagOptions.length ? tagChoices : <p className="text-sm text-soft">{t("noTags")}</p>}
            </fieldset>
            {error && <p role="alert" className="break-words text-sm text-danger">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" disabled={disabled} className="button" onClick={() => { dialog.cancel(); }}>{t("cancel")}</button>
              <button type="submit" disabled={disabled} className="button button-primary">{t("save")}</button>
            </div>
          </>
        )}
      </form>
    </PopupLayout>
  );
}
