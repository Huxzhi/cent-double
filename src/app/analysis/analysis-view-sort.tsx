import { useState } from "react";
import { useIntl } from "@/app/locale";
import { SortableList } from "../components/sortable-list";
import { useLedger } from "@/app/store/ledger";
import { saveAnalysisOrder } from "@/app/store/analysis";
import { defineDialog } from "@/app/store/dialogs";
import type { DialogProps } from "@/app/store/dialogs";
import { PopupLayout } from "@/app/layout/popup-layout";

type Params = { views: readonly { key: string; label: string }[] };

export function AnalysisViewSort({ params: { views }, dialog }: DialogProps<Params>) {
  const { data, app } = useLedger();
  const [saving, setSaving] = useState(false);
  const busy = saving || data.operation !== null;
  const { t } = useIntl();
  const [order, setOrder] = useState(() => views.map(({ key }) => key));
  const [error, setError] = useState("");
  const byKey = new Map(views.map(({ key, label }) => [key, label]));
  const items = order.flatMap((id) => {
    const label = byKey.get(id);
    return label ? [{ id, label }] : [];
  });

  async function save() {
    setSaving(true);
    try {
      await saveAnalysisOrder(app.meta, items.map(({ id }) => id));
      dialog.resolve();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setSaving(false);
    }
  }

  return (
    <PopupLayout title={t("analysisSortViews")} closeDisabled={busy}
      footer={<button type="button" className="button button-primary w-full" disabled={busy} onClick={() => { void save(); }}>
        {t("saveShort")}
      </button>}>
      <SortableList items={items} disabled={busy} onChange={setOrder} />
      {error && <p role="alert" className="mt-3 text-sm text-danger wrap-anywhere">{error}</p>}
    </PopupLayout>
  );
}

export const AnalysisViewSortDialog = defineDialog({ component: AnalysisViewSort });
