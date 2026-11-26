import { ChartColumn, Ellipsis, List, Plus, Search } from "lucide-react";
import { useIntl } from "@/app/locale";
import { useLedger } from "../store/ledger";
import { dialogs } from "../store/dialogs";
import { useWorkspace } from "../store/workspace";
import { SearchDialog } from "../pages/search-page";
import { SettingsDialog } from "../pages/settings-page";
import { TransactionEditorDialog } from "../pages/transaction-editor-page";

export function WorkspaceNavigation() {
  const { t } = useIntl();
  const { data } = useLedger();
  const page = useWorkspace((state) => state.page);
  const selectPage = useWorkspace((state) => state.selectPage);
  const canCreate = data.status === "ready" && data.operation === null;

  async function create() {
    useWorkspace.getState().notify();
    const result = await dialogs.open(TransactionEditorDialog, {});
    if (result.status === "confirmed") useWorkspace.getState().notify(t("saved"));
  }

  async function settings() {
    const result = await dialogs.open(SettingsDialog, {});
    if (result.status === "confirmed") useWorkspace.getState().viewAccount(result.value.accountKey);
  }

  return (
    <nav className="workspace-nav" aria-label={t("navigation")}>
      <button type="button" className="workspace-nav-button" aria-label={t("search")} title={t("search")} aria-haspopup="dialog"
        onClick={() => { void dialogs.open(SearchDialog, {}); }}>
        <Search size={20} aria-hidden="true" />
      </button>
      <div className="workspace-nav-pages">
        <button type="button" className="workspace-nav-button" aria-label={t("ledgerPage")} title={t("ledgerPage")}
          aria-current={page === "ledger" ? "page" : undefined} onClick={() => selectPage("ledger")}>
          <List size={20} aria-hidden="true" />
        </button>
        <button type="button" className="workspace-nav-button workspace-nav-record" aria-label={t("record")} title={t("record")} aria-haspopup="dialog"
          disabled={!canCreate} onClick={() => { void create(); }}>
          <Plus size={24} aria-hidden="true" />
        </button>
        <button type="button" className="workspace-nav-button" aria-label={t("analysisPage")} title={t("analysisPage")}
          aria-current={page === "analysis" ? "page" : undefined} onClick={() => selectPage("analysis")}>
          <ChartColumn size={20} aria-hidden="true" />
        </button>
      </div>
      <button type="button" className="workspace-nav-button" aria-label={t("settings")} title={t("settings")} aria-haspopup="dialog"
        onClick={() => { void settings(); }}>
        <Ellipsis size={20} aria-hidden="true" />
      </button>
    </nav>
  );
}
