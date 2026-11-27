import { useId, useState } from "react";
import type { FormEvent } from "react";
import { useBookMeta, useLedger } from "@/app/store/ledger";
import { saveAnalysisView } from "@/app/store/analysis";
import type { AnalysisView } from "@/app/store/analysis";
import { useIntl } from "@/app/locale";
import { TransactionFiltersFields } from "../components/transaction-filters";
import { defineDialog } from "@/app/store/dialogs";
import type { DialogProps } from "@/app/store/dialogs";
import { PopupLayout } from "@/app/layout/popup-layout";
import { AnalysisWidgetChoices } from "./analysis-widget-choices";

type Params = { view: AnalysisView; isNew: boolean };

export function AnalysisViewEditor({ params: { view, isNew }, dialog }: DialogProps<Params, AnalysisView>) {
  const { data, app } = useLedger();
  const [saving, setSaving] = useState(false);
  const busy = saving || data.operation !== null;
  const { t } = useIntl();
  const accounts = useBookMeta("accounts");
  const currencies = useBookMeta("currency");
  const tags = useBookMeta("tags");
  const widgets = useBookMeta("widget");
  const formId = useId();
  const [draft, setDraft] = useState(view);
  const [error, setError] = useState("");

  function update(patch: Partial<AnalysisView>) {
    setDraft((current) => ({ ...current, ...patch }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      const next = { ...draft, title: draft.title?.trim() };
      await saveAnalysisView(app.meta, next);
      dialog.resolve(next);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setSaving(false);
    }
  }

  return (
    <PopupLayout title={t(isNew ? "analysisNewView" : "analysisEditView")} closeDisabled={busy}
      footer={<button type="submit" form={formId} className="button button-primary w-full" disabled={busy || draft.title?.trim() === ""}>
        {t("saveShort")}
      </button>}>
      <form id={formId} onSubmit={submit}>
        <fieldset disabled={busy} className="grid min-w-0 gap-4">
          {draft.title !== undefined && (
            <label className="field">
              {t("analysisViewTitle")}
              <input className="control" value={draft.title} required maxLength={80}
                onChange={(event) => update({ title: event.target.value })} />
            </label>
          )}
          <fieldset className="grid min-w-0 grid-cols-2 gap-2">
            <legend className="mb-2 text-sm font-semibold">{t("analysisFilters")}</legend>
            <TransactionFiltersFields accounts={accounts} currencies={currencies} tags={tags} value={draft} onChange={update} />
          </fieldset>
          <AnalysisWidgetChoices available={widgets} value={draft.widgets} busy={busy} onChange={(widgets) => update({ widgets })} />
        </fieldset>
        {error && <p role="alert" className="mt-3 text-sm text-danger wrap-anywhere">{error}</p>}
      </form>
    </PopupLayout>
  );
}

export const AnalysisViewEditorDialog = defineDialog({ component: AnalysisViewEditor });
