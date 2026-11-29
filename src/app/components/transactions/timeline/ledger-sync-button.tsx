import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useIntl } from "@/app/locale";
import { dialogs } from "@/app/store/dialogs";
import { useLedger } from "@/app/store/ledger";
import { usePreference } from "@/app/store/preference";
import { SettingsSectionDialog } from "../../settings/settings-dialog";

type SyncNotice = { label: "syncSuccess" | "syncFailed" | "syncOffline"; detail?: string };

export function LedgerSyncButton() {
  const { t } = useIntl();
  const { app, data } = useLedger();
  const { name: book, status, operation } = data;
  const root = usePreference((state) => Object.hasOwn(state.roots, book) ? state.roots[book] : "");
  const [notice, setNotice] = useState<SyncNotice>();
  const syncing = operation === "sync";
  const label = t(syncing ? "syncRunning" : root ? "sync" : "syncSettings");

  useEffect(() => {
    if (notice?.label !== "syncSuccess") return;
    const timer = window.setTimeout(() => setNotice(undefined), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function sync() {
    if (app.book.get().operation) return;
    setNotice(undefined);
    if (!root) {
      void dialogs.open(SettingsSectionDialog, { section: "syncPage" as const });
      return;
    }
    if (!navigator.onLine) {
      setNotice({ label: "syncOffline" });
      return;
    }
    const { syncCredentials } = usePreference.getState();
    const credentials = Object.hasOwn(syncCredentials, book) ? syncCredentials[book] : undefined;
    try {
      await app.sync.run({ root, username: credentials?.username ?? "", password: credentials?.password ?? "" });
      setNotice({ label: "syncSuccess" });
    } catch (error) {
      setNotice({ label: "syncFailed", detail: error instanceof Error ? error.message : String(error) });
    }
  }

  return (
    <div className="ml-auto flex shrink-0 items-center gap-1">
      <span role="status" title={syncing ? undefined : notice?.detail} className={syncing || !notice
        ? "sr-only" : `text-xs ${notice.label === "syncSuccess" ? "text-accent" : "text-danger"}`}>
        {syncing ? label : notice && t(notice.label)}
      </span>
      <button type="button" className="button size-11 border-transparent p-0 text-soft enabled:hover:bg-selection"
        aria-label={label} aria-busy={syncing} title={label} disabled={status !== "ready" || operation !== null}
        onClick={() => { void sync(); }}>
        <RefreshCw size={16} className={syncing ? "motion-safe:animate-spin" : undefined} aria-hidden="true" />
      </button>
    </div>
  );
}
