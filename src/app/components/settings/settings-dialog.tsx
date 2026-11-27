import { PopupLayout } from "../../layout/popup-layout";
import { useIntl } from "../../locale";
import { defineDialog } from "../../store/dialogs";
import type { DialogProps } from "../../store/dialogs";
import { BookSettings } from "./book-settings";
import { LedgerWidgetManagement } from "./ledger-widgets/ledger-widget-management";
import { ConnectionPanel } from "./sync/connection-panel";
import { SyncLogPanel } from "./sync/sync-log-panel";
import { WidgetManagement } from "./widgets/widget-management";

export type SettingsSection = "ledger" | "syncPage" | "widgetManagement" | "ledgerManagement";

function SettingsSection({ params: { section } }: DialogProps<{ section: SettingsSection }>) {
  const { t } = useIntl();
  return (
    <PopupLayout title={t(section)}>
      {section === "ledger" && <BookSettings />}
      {section === "syncPage" && <div className="grid gap-4"><ConnectionPanel /><SyncLogPanel /></div>}
      {section === "ledgerManagement" && <LedgerWidgetManagement />}
      {section === "widgetManagement" && <WidgetManagement />}
    </PopupLayout>
  );
}

export const SettingsSectionDialog = defineDialog({ component: SettingsSection });
