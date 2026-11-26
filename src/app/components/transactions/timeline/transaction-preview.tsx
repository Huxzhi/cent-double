import { useCallback, useEffect, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import type { LedgerData } from "@/data";
import { useBookMeta, useLedger, useLedgerQuery } from "@/app/store/ledger";
import { defineDialog } from "@/app/store/dialogs";
import type { DialogProps } from "@/app/store/dialogs";
import { useIntl } from "@/app/locale";
import { PopupLayout } from "@/app/layout/popup-layout";
import { TransactionEditorDialog } from "@/app/pages/transaction-editor-page";
import { ConfirmDialog } from "../../confirm-dialog";
import { PostingList } from "../posting-list";
import { TransactionAttachments } from "../transaction-attachments";

function TransactionPreview({ params: { rowId }, dialog }: DialogProps<{ rowId: string }, { removed: true }>) {
  const { t } = useIntl();
  const { data, actions } = useLedger();
  const tags = useBookMeta("tags");
  const tagNames = new Map(tags.map(({ key, name }) => [key, name]));
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [removing, setRemoving] = useState(false);
  const load = useCallback((app: Pick<LedgerData, "readTransaction">) => app.readTransaction(rowId), [rowId]);
  const query = useLedgerQuery(load);
  const row = query.data;
  const busy = removing || data.operation !== null;
  const pending = row && (row.index === null || data.view.pending.has(row.id));

  useEffect(() => {
    if (!query.loading && !query.error && !row && !busy) dialog.cancel();
  }, [query.loading, query.error, row, busy, dialog]);

  async function edit() {
    if (!row) return;
    setError("");
    const result = await dialog.open(TransactionEditorDialog, { row });
    if (dialog.isActive() && result.status === "confirmed") setSaved(true);
  }

  async function remove() {
    if (!row) return;
    const result = await dialog.open(ConfirmDialog, {
      title: t("remove"), description: t("removePrompt"), confirmLabel: t("remove"), danger: true,
    });
    if (result.status !== "confirmed" || !dialog.isActive()) return;
    setError("");
    setRemoving(true);
    try {
      await actions.deleteTransaction(row);
      dialog.resolve({ removed: true });
    } catch (failure) {
      if (dialog.isActive()) setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setRemoving(false);
    }
  }

  return (
    <PopupLayout title={t("transactionPreview")} closeDisabled={busy}>
      {!row ? <p className="caption" role={query.error ? "alert" : "status"}>{query.error ?? t("loadingTransactions")}</p> : (
        <div className="grid gap-3">
          {row.description.trim() && <p className="font-semibold wrap-anywhere">{row.description}</p>}
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-soft wrap-anywhere">
            <span>{t(row.kind)}</span>
            <time dateTime={row.time}>{row.time}</time>
            {row.index !== null && <span>{t("index")}{row.index}</span>}
            {pending && <span className="text-caution">{t("pending")}</span>}
            {row.end && <span>{t("end")} <time dateTime={row.end}>{row.end}</time></span>}
          </div>
          <PostingList postings={row.postings} />
          <TransactionAttachments ids={row.attachmentIds} />
          {!!row.tags.length && (
            <div className="flex flex-wrap gap-1.5">
              {row.tags.map((key) => <span key={key} className="rounded-md bg-inset px-2 py-1 text-xs text-soft wrap-anywhere">{tagNames.get(key) ?? key}</span>)}
            </div>
          )}
          {saved && <p className="caption" role="status">{t("saved")}</p>}
          {error && <p className="text-sm text-danger wrap-anywhere" role="alert">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button className="button hover:text-danger" type="button" onClick={() => { void remove(); }} disabled={busy}>
              <Trash2 size={15} aria-hidden="true" />{t("remove")}
            </button>
            <button className="button button-primary" type="button" onClick={() => { void edit(); }} disabled={busy}>
              <Pencil size={15} aria-hidden="true" />{t("edit")}
            </button>
          </div>
        </div>
      )}
    </PopupLayout>
  );
}

export const TransactionPreviewDialog = defineDialog({ component: TransactionPreview, size: "medium" });
