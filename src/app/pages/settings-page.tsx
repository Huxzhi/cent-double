import { ChevronRight, Cloud, LayoutGrid, List, Wallet } from "lucide-react";
import { useIntl } from "@/app/locale";
import { defineDialog } from "@/app/store/dialogs";
import type { DialogProps } from "@/app/store/dialogs";
import { PopupLayout } from "../layout/popup-layout";
import { BookSettings } from "../components/settings/book-settings";
import { SettingsSectionDialog } from "../components/settings/settings-dialog";
import type { SettingsSection } from "../components/settings/settings-dialog";
import { AccountManagementDialog } from "../components/settings/accounts/account-management";

function SettingsPage({ dialog }: DialogProps<Record<string, never>, { accountKey: string }>) {
  const { t } = useIntl();
  async function navigate(section: SettingsSection | "accountManagement") {
    if (section === "accountManagement") {
      const result = await dialog.open(AccountManagementDialog, {});
      if (result.status === "confirmed") dialog.resolve(result.value);
    } else {
      await dialog.open(SettingsSectionDialog, { section });
    }
  }

  return (
    <PopupLayout title={t("settings")}>
      <div className="grid gap-4">
        <BookSettings />
        {([
          ["syncPage", Cloud], ["accountManagement", Wallet],
          ["ledgerManagement", List], ["widgetManagement", LayoutGrid],
        ] as const).map(([section, Icon]) => (
          <button key={section} type="button" className="button w-full gap-3 bg-panel px-4 text-left hover:bg-inset"
            onClick={() => { void navigate(section); }}>
            <Icon size={18} className="shrink-0 text-accent" aria-hidden="true" />
            <span className="flex-1">{t(section)}</span>
            <ChevronRight size={18} className="shrink-0 text-soft" aria-hidden="true" />
          </button>
        ))}
      </div>
    </PopupLayout>
  );
}

export const SettingsDialog = defineDialog({ component: SettingsPage });
