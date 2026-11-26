import { useCallback, useEffect, useRef, useState } from "react";
import { ImagePlus, ImageOff, LoaderCircle, X } from "lucide-react";
import type { Attachment } from "@/domain/attachment";
import type { LedgerData } from "@/data";
import { imageMimeTypes } from "@/domain/attachment";
import { useLedger, useLedgerQuery } from "@/app/store/ledger";
import { defineDialog } from "@/app/store/dialogs";
import type { DialogProps } from "@/app/store/dialogs";
import { PopupLayout, usePopup } from "@/app/layout/popup-layout";
import { useIntl } from "@/app/locale";

interface AttachmentSelection {
  ids: readonly string[];
  drafts: readonly Attachment[];
}

function AttachmentImage({ attachment, preview = false }: { attachment: Attachment; preview?: boolean }) {
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  const { t } = useIntl();
  const popup = usePopup();
  useEffect(() => {
    const source = URL.createObjectURL(attachment.blob);
    setUrl(source);
    setFailed(false);
    return () => URL.revokeObjectURL(source);
  }, [attachment.blob]);
  if (!url || failed) return <p className="flex h-24 items-center justify-center gap-2 rounded-lg bg-inset text-xs text-soft">
    <ImageOff size={18} aria-hidden="true" />{t(failed ? "attachmentUnavailable" : "loadingAttachments")}
  </p>;
  const image = <img src={url} alt={attachment.name} className={`${preview ? "max-h-[65dvh]" : "h-24"} w-full rounded-lg bg-inset object-contain`}
    onError={() => setFailed(true)} />;
  return preview ? image : <button type="button" className="w-full rounded-lg" aria-haspopup="dialog"
    aria-label={`${t("viewAttachment")} · ${attachment.name}`}
    onClick={() => { void popup.open(AttachmentPreviewDialog, { attachment }); }}>{image}</button>;
}

function AttachmentPreview({ params: { attachment } }: DialogProps<{ attachment: Attachment }>) {
  const { t } = useIntl();
  return <PopupLayout title={t("viewAttachment")}>
    <div className="grid gap-3">
      <AttachmentImage attachment={attachment} preview />
      <p className="break-all text-sm text-soft">{attachment.name}</p>
    </div>
  </PopupLayout>;
}

const AttachmentPreviewDialog = defineDialog({ component: AttachmentPreview, size: "medium" });

function AttachmentGallery({ ids, drafts, onRemove, disabled }: AttachmentSelection & {
  onRemove?: (id: string) => void;
  disabled?: boolean;
}) {
  const { t } = useIntl();
  const storedIds = ids.filter((id) => !drafts.some((draft) => draft.id === id));
  const key = JSON.stringify(storedIds);
  const load = useCallback(async (app: Pick<LedgerData, "readAttachment">) => {
    const keys = JSON.parse(key) as string[];
    return Promise.all(keys.map((id) => app.readAttachment(id)));
  }, [key]);
  const query = useLedgerQuery(storedIds.length ? load : undefined);
  const stored = new Map(query.data?.filter((image): image is Attachment => !!image).map((image) => [image.id, image]));
  return <div className="grid min-w-0 gap-2" aria-busy={query.loading}>
    {query.error && <p role="alert" className="text-sm text-danger">{t("attachmentsReadFailed")}</p>}
    {!!ids.length && <ul className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3">
      {ids.map((id) => {
        const draft = drafts.find((image) => image.id === id);
        const attachment = draft ?? stored.get(id);
        return <li key={id} className="relative grid min-w-0 gap-1 rounded-xl border border-line p-2">
          {attachment ? <AttachmentImage attachment={attachment} /> : <p className="flex h-24 items-center justify-center gap-2 rounded-lg bg-inset text-xs text-soft">
            <ImageOff size={18} aria-hidden="true" />{t(query.loading ? "loadingAttachments" : "attachmentUnavailable")}
          </p>}
          <p className="truncate text-xs text-soft" title={attachment?.name ?? id}>{attachment?.name ?? id}</p>
          <p className="text-xs text-soft">{t(draft ? "attachmentDraft" : attachment ? "attachmentLocal" : "attachmentUnavailable")}</p>
          {onRemove && <button type="button" className="button absolute right-1 top-1 size-11 bg-panel p-0" disabled={disabled}
            aria-label={`${t("removeAttachment")} · ${attachment?.name ?? id}`} onClick={() => onRemove(id)}><X size={16} aria-hidden="true" /></button>}
        </li>;
      })}
    </ul>}
  </div>;
}

function AttachmentPicker({ params, dialog }: DialogProps<AttachmentSelection, AttachmentSelection>) {
  const { t } = useIntl();
  const { actions } = useLedger();
  const [selection, setSelection] = useState(params);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);

  async function add(files: readonly File[]) {
    setError("");
    setPreparing(true);
    try {
      const images = await actions.prepareImageAttachments(files);
      if (dialog.isActive()) setSelection((current) => ({
        ids: [...current.ids, ...images.map(({ id }) => id)], drafts: [...current.drafts, ...images],
      }));
    } catch {
      if (dialog.isActive()) setError(t("attachmentAddFailed"));
    } finally {
      if (dialog.isActive()) setPreparing(false);
    }
  }

  return <PopupLayout title={t("attachments")} closeDisabled={preparing} footer={(
    <div className="flex justify-end gap-2 px-5 py-3">
      <button type="button" className="button" disabled={preparing} onClick={() => { dialog.cancel(); }}>{t("cancel")}</button>
      <button type="button" className="button button-primary" disabled={preparing}
        onClick={() => { dialog.resolve(selection); }}>{t("done")}</button>
    </div>
  )}>
    <div className="grid min-w-0 gap-3" aria-busy={preparing}>
      <input ref={input} type="file" className="hidden" tabIndex={-1} multiple accept={imageMimeTypes.join(",")}
        aria-label={t("addAttachments")} disabled={preparing} onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (files.length) void add(files);
        }} />
      <div><button type="button" className="button" autoFocus disabled={preparing} onClick={() => input.current?.click()}>
        {preparing ? <LoaderCircle size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <ImagePlus size={18} aria-hidden="true" />}
        {t(preparing ? "preparingAttachments" : "addAttachments")}
      </button></div>
      <p className="text-xs text-soft">{t("attachmentsLocalHelp")}</p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <AttachmentGallery {...selection} disabled={preparing} onRemove={(id) => setSelection((current) => ({
        ids: current.ids.filter((key) => key !== id), drafts: current.drafts.filter((image) => image.id !== id),
      }))} />
    </div>
  </PopupLayout>;
}

export const TransactionAttachmentDialog = defineDialog({ component: AttachmentPicker, size: "medium" });

export function TransactionAttachments({ ids, drafts = [], onChange, disabled, compact = false }: {
  ids: readonly string[];
  drafts?: readonly Attachment[];
  onChange?: (selection: AttachmentSelection) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const { t } = useIntl();
  const popup = usePopup();
  if (!onChange && !ids.length) return null;
  async function edit() {
    const result = await popup.open(TransactionAttachmentDialog, { ids, drafts });
    if (result.status === "confirmed" && popup.isActive()) onChange?.(result.value);
  }
  const trigger = onChange && <button type="button" className={`button relative ${compact ? "size-11 p-0" : ""}`} disabled={disabled}
    aria-haspopup="dialog" aria-label={ids.length ? `${t("attachments")} (${ids.length})` : t("addAttachments")} title={t("attachments")}
    onClick={() => { void edit(); }}>
    <ImagePlus size={18} aria-hidden="true" />
    {!compact && t("addAttachments")}
    {compact && !!ids.length && <span className="absolute -top-1 -right-1 min-w-4 rounded-full bg-accent px-1 text-center text-xs text-on-accent">{ids.length}</span>}
  </button>;
  if (compact) return <section aria-label={t("attachments")} className="shrink-0">{trigger}</section>;
  return <section aria-label={t("attachments")} className="grid min-w-0 gap-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-medium text-soft">{t("attachments")}{ids.length ? ` (${ids.length})` : ""}</h3>
      {trigger}
    </div>
    <AttachmentGallery ids={ids} drafts={drafts} />
  </section>;
}
