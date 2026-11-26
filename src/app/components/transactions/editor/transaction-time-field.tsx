import { useId, useState } from "react";
import { CalendarClock } from "lucide-react";
import { useIntl } from "@/app/locale";
import { PopupLayout, usePopup } from "@/app/layout/popup-layout";
import { defineDialog } from "@/app/store/dialogs";
import type { DialogProps } from "@/app/store/dialogs";
import { quickTransactionTimeLabel, transactionTimeFromInput, transactionTimeInput, transactionTimeOffset } from "./transaction-time";

function TimePicker({ params, dialog }: DialogProps<{ time: string }, string>) {
  const { t } = useIntl();
  const [time, setTime] = useState(params.time);
  const offset = transactionTimeOffset(params.time);
  const formId = useId();
  return (
    <PopupLayout title={t("transactionTime")} footer={(
      <div className="flex justify-end gap-2 px-5 py-3">
        <button type="button" className="button" onClick={() => { dialog.cancel(); }}>{t("cancel")}</button>
        <button type="submit" form={formId} className="button button-primary">{t("done")}</button>
      </div>
    )}>
      <form id={formId} onSubmit={(event) => { event.preventDefault(); dialog.resolve(time); }}>
        <label className="field">
          <span className="flex items-center justify-between gap-2">
            <span>{t("transactionTime")}</span>
            <span className="text-xs font-normal">UTC{offset === "Z" ? "+00:00" : offset}</span>
          </span>
          <input type="datetime-local" autoFocus step="any" required className="control" aria-label={t("transactionTime")}
            value={transactionTimeInput(time)}
            onInput={(event) => setTime(transactionTimeFromInput(event.currentTarget.value, offset))} />
        </label>
      </form>
    </PopupLayout>
  );
}

const TransactionTimeDialog = defineDialog({ component: TimePicker, size: "small" });

export function TransactionTimeField({ value, onChange, disabled, compact = false }: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const { t, locale } = useIntl();
  const popup = usePopup();
  const summary = compact ? quickTransactionTimeLabel(value, locale) || t("transactionTime")
    : `${transactionTimeInput(value).replace("T", " ")} UTC${transactionTimeOffset(value).replace("Z", "+00:00")}`;

  async function edit() {
    const result = await popup.open(TransactionTimeDialog, { time: value });
    if (result.status === "confirmed" && popup.isActive()) onChange(result.value);
  }

  const trigger = <button type="button" disabled={disabled} aria-haspopup="dialog" title={value}
    aria-label={`${t("transactionTime")} · ${summary}`} onClick={() => { void edit(); }}
    className={compact ? "button shrink-0 gap-1 px-2" : "control flex items-center gap-2 text-left"}>
    <CalendarClock size={16} className="shrink-0" aria-hidden="true" /><span className="min-w-0 wrap-anywhere">{summary}</span>
  </button>;
  return compact ? trigger : <div className="field"><span>{t("transactionTime")}</span>{trigger}</div>;
}
