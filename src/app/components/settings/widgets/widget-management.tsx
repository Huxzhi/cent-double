import { useState } from "react";
import { Copy, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useBookMeta, useLedger } from "@/app/store/ledger";
import { deleteWidget, isBuiltInWidget, restoreDefaultWidgets } from "@/app/store/widget";
import type { LedgerWidget } from "@/app/store/widget";
import { useIntl } from "@/app/locale";
import { readWidgetScript } from "@/app/store/widget-script";
import { usePopup } from "@/app/layout/popup-layout";
import { ConfirmDialog } from "../../confirm-dialog";
import { WidgetPermissions } from "./widget-permissions";
import { WidgetEditorDialog } from "./widget-editor";
import type { WidgetEditorState } from "./widget-editor";

export function WidgetManagement() {
  const { data, app } = useLedger();
  const book = data.name;
  const busy = data.status !== "ready" || data.operation !== null;
  const popup = usePopup();
  const widgets = useBookMeta("widget");
  const { t } = useIntl();
  const [notice, setNotice] = useState<{ message: string; error?: true }>();

  async function edit(editor: WidgetEditorState) {
    setNotice(undefined);
    const result = await popup.open(WidgetEditorDialog, { editor });
    if (result.status === "confirmed" && popup.isActive()) setNotice({ message: t("saved") });
  }

  async function restore() {
    setNotice(undefined);
    try {
      const added = await restoreDefaultWidgets(app.meta, t);
      setNotice({ message: t(added ? "widgetDefaultsRestored" : "widgetDefaultsPresent") });
    } catch (failure) {
      setNotice({ message: failure instanceof Error ? failure.message : String(failure), error: true });
    }
  }

  async function remove(widget: LedgerWidget) {
    const result = await popup.open(ConfirmDialog, {
      title: t("remove"), description: `${t("widgetRemovePrompt")}\n${widget.title}`, confirmLabel: t("remove"), danger: true,
    });
    if (result.status !== "confirmed" || !popup.isActive()) return;
    setNotice(undefined);
    try {
      await deleteWidget(app.meta, widget.key);
      setNotice({ message: t("widgetRemoved") });
    } catch (failure) {
      setNotice({ message: failure instanceof Error ? failure.message : String(failure), error: true });
    }
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        <button type="button" className="button button-primary" disabled={busy} onClick={() => { void edit({ mode: "new" }); }}>
          <Plus size={17} aria-hidden="true" />{t("newWidget")}
        </button>
        <button type="button" className="button" disabled={busy} onClick={() => { void restore(); }}>
          <RotateCcw size={16} aria-hidden="true" />{t("widgetRestoreDefaults")}
        </button>
      </div>
      {notice && <p className={notice.error ? "text-sm text-danger wrap-anywhere" : "caption"}
        role={notice.error ? "alert" : "status"}>{notice.message}</p>}
      {!!widgets.length && (
        <ul className="panel divide-y divide-line">
          {widgets.map((widget) => {
            const header = readWidgetScript(widget.script);
            const builtIn = isBuiltInWidget(widget.key);
            return (
              <li key={widget.key}>
                <div className="flex items-center gap-3 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium wrap-anywhere">{widget.title}</p>
                    <p className="text-xs text-soft wrap-anywhere">{t(builtIn ? "widgetBuiltInReadOnly" : "widgetScript")} · v{header?.version}</p>
                  </div>
                  {builtIn ? (
                    <button type="button" className="button gap-2 px-3" aria-label={`${t("copyWidget")} · ${widget.title}`}
                      disabled={busy} onClick={() => { void edit({ mode: "copy", widget }); }}>
                      <Copy size={16} aria-hidden="true" />{t("widgetCopyAction")}
                    </button>
                  ) : (
                    <button type="button" className="button size-11 p-0" aria-label={`${t("editWidget")} · ${widget.title}`}
                      title={t("editWidget")} disabled={busy} onClick={() => { void edit({ mode: "edit", widget }); }}>
                      <Pencil size={16} aria-hidden="true" />
                    </button>
                  )}
                  <button type="button" className="button size-11 p-0 text-danger" aria-label={`${t("remove")} · ${widget.title}`}
                    title={t("remove")} disabled={busy} onClick={() => { void remove(widget); }}>
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </div>
                {!!header?.grants.length && <WidgetPermissions book={book} widget={widget} header={header} />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
