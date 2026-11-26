import { PopupLayout } from "../layout/popup-layout";
import { defineDialog } from "../store/dialogs";
import type { DialogProps } from "../store/dialogs";
import { useIntl } from "../locale";

interface Params {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
}

function Confirm({ params, dialog }: DialogProps<Params>) {
  const { t } = useIntl();
  return (
    <PopupLayout title={params.title} footer={(
      <div className="flex justify-end gap-2 px-5 py-3">
        <button type="button" className="button" onClick={() => { dialog.cancel(); }}>{t("cancel")}</button>
        <button type="button" className={`button ${params.danger ? "text-danger" : "button-primary"}`}
          onClick={() => dialog.resolve()}>{params.confirmLabel}</button>
      </div>
    )}>
      <p className="text-sm text-soft whitespace-pre-wrap wrap-anywhere">{params.description}</p>
    </PopupLayout>
  );
}

export const ConfirmDialog = defineDialog({ component: Confirm, size: "small" });
