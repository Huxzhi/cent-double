import { useId, useLayoutEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { v7 } from "uuid";
import { useIntl } from "@/app/locale";
import { useLedger } from "@/app/store/ledger";
import { defineDialog } from "@/app/store/dialogs";
import type { DialogProps } from "@/app/store/dialogs";
import { PopupLayout } from "@/app/layout/popup-layout";
import { saveWidget, widgetTitleLimit } from "@/app/store/widget";
import type { LedgerWidget } from "@/app/store/widget";
import { readWidgetScript, widgetScriptLimit, widgetScriptSource } from "@/app/store/widget-script";

const echartsExample = widgetScriptSource(`const labels = ["A", "B", "C"];
const values = [12, 18, 9];

if (ctx.view === "detail") {
  ctx.table({ caption: ctx.widgetTitle, label: "Label", columns: ["Value"], rows: labels.map((label, i) => ({
    label, values: [String(values[i])],
  })) });
} else {
  ctx.chart({
    title: { text: ctx.widgetTitle, left: "center" },
    xAxis: { type: "category", data: labels },
    yAxis: { type: "value" },
    tooltip: { trigger: "axis" },
    series: [{ type: "bar", data: values }],
  });
}`, []);

export type WidgetEditorState = { mode: "new" } | { mode: "edit" | "copy"; widget: LedgerWidget };

function WidgetEditor({ params: { editor }, dialog }: DialogProps<{ editor: WidgetEditorState }, LedgerWidget>) {
  const { data, app } = useLedger();
  const [saving, setSaving] = useState(false);
  const busy = saving || data.operation !== null;
  const { t } = useIntl();
  const helpId = useId();
  const form = useRef<HTMLFormElement>(null);
  const [title, setTitle] = useState(() => {
    if (editor.mode === "new") return "";
    if (editor.mode === "edit") return editor.widget.title;
    const suffix = t("widgetCopySuffix");
    return editor.widget.title.slice(0, widgetTitleLimit - suffix.length) + suffix;
  });
  const [script, setScript] = useState(() => editor.mode === "new" ? echartsExample : editor.widget.script);
  const [error, setError] = useState("");
  const header = readWidgetScript(script);

  useLayoutEffect(() => {
    form.current?.scrollIntoView({ block: "start" });
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!header) return;
    setError("");
    const key = editor.mode === "edit" ? editor.widget.key : v7();
    setSaving(true);
    try {
      const widget = { key, title, script };
      await saveWidget(app.meta, widget);
      dialog.resolve(widget);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setSaving(false);
    }
  }

  return (
    <PopupLayout title={t(({ new: "newWidget", edit: "editWidget", copy: "copyWidget" } as const)[editor.mode])} closeDisabled={busy}>
      <form ref={form} className="panel grid gap-3 p-4" onSubmit={submit}>
        <fieldset disabled={busy} className="grid min-w-0 gap-3">
          <label className="field">
            {t("widgetTitle")}
            <input className="control" value={title} required maxLength={widgetTitleLimit} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <label className="field">
            {t("widgetScript")}
            <textarea className="control min-h-56 w-full resize-y font-mono text-sm" dir="ltr" spellCheck={false} autoCapitalize="off"
              wrap="off" value={script} required maxLength={widgetScriptLimit} aria-invalid={!header} aria-describedby={helpId}
              onChange={(event) => setScript(event.target.value)} />
          </label>
          <p id={helpId} className={header ? "caption wrap-anywhere" : "text-sm text-danger wrap-anywhere"}>
            {t(header ? "widgetScriptHelp" : "widgetScriptInvalidPermissions")}
          </p>
          <details className="min-w-0 text-sm">
            <summary className="w-fit font-medium">{t("widgetEChartsExample")}</summary>
            <p className="caption mt-2">{t("widgetEChartsHelp")}</p>
            <pre className="mt-2 overflow-x-auto rounded-lg bg-inset p-3 font-mono text-xs">{echartsExample}</pre>
            <button className="button mt-2" type="button" onClick={() => setScript(echartsExample)}>{t("widgetUseEChartsExample")}</button>
          </details>
        </fieldset>
        {error && <p className="text-sm text-danger wrap-anywhere" role="alert">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="button" onClick={() => { dialog.cancel(); }} disabled={busy}>{t("cancel")}</button>
          <button type="submit" className="button button-primary" disabled={busy || !title.trim() || !header}>{t("saveShort")}</button>
        </div>
      </form>
    </PopupLayout>
  );
}


export const WidgetEditorDialog = defineDialog({ component: WidgetEditor });
