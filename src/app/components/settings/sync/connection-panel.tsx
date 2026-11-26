import { useEffect, useState } from "react";
import { Check, CircleAlert, LoaderCircle, Radio, RefreshCw, Server } from "lucide-react";
import { useIntl } from "@/app/locale";
import { useLedger } from "@/app/store/ledger";
import { webDavLocation } from "@/domain/webdav-config";
import type { DavConfig } from "@/domain/webdav-config";
import { usePreference } from "@/app/store/preference";
import "./sync.css";

const relayAvailable = ["localhost", "127.0.0.1"].includes(location.hostname) && location.protocol === "http:";

export function ConnectionPanel() {
  const { data, actions } = useLedger();
  const [online, setOnline] = useState(navigator.onLine);
  const [relay, setRelay] = useState(relayAvailable);

  useEffect(() => {
    const check = () => setOnline(navigator.onLine);
    window.addEventListener("online", check);
    window.addEventListener("offline", check);
    return () => {
      window.removeEventListener("online", check);
      window.removeEventListener("offline", check);
    };
  }, []);

  return <ConnectionForm key={data.name} data={data} actions={actions} online={online} relay={relay} onRelayChange={setRelay} />;
}

function ConnectionForm({ data, actions, online, relay, onRelayChange }: ReturnType<typeof useLedger> & {
  online: boolean;
  relay: boolean;
  onRelayChange: (relay: boolean) => void;
}) {
  const { t } = useIntl();
  const { name: book, operation } = data;
  const busy = operation !== null;
  const savedRoot = usePreference((state) => Object.hasOwn(state.roots, book) ? state.roots[book] : "");
  const setRoot = usePreference((state) => state.setRoot);
  const username = usePreference((state) => Object.hasOwn(state.syncCredentials, book) ? state.syncCredentials[book].username : "");
  const password = usePreference((state) => Object.hasOwn(state.syncCredentials, book) ? state.syncCredentials[book].password : "");
  const setSyncCredentials = usePreference((state) => state.setSyncCredentials);
  const [root, setRootInput] = useState(savedRoot);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  let directory: string | undefined;
  if (root) {
    try { directory = webDavLocation(root, book).directory; } catch { /* Input in progress. */ }
  }

  async function run(mode: "test" | "sync") {
    setStatus("");
    setError("");
    try {
      const location = webDavLocation(root, book);
      setRoot(book, location.root);
      setRootInput(location.root);
      const config: DavConfig = { root: location.root, username, password, relay };
      if (mode === "test") await actions.testConnection(config);
      else await actions.sync(config);
      setStatus(t(mode === "test" ? "connectSuccess" : "syncSuccess"));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    }
  }

  const canConnect = data.status === "ready" && !busy && !!directory && online;
  return (
    <section className="panel connection-panel" aria-labelledby="connection-title">
      <div className="flex items-center gap-2.5 border-b border-line px-4 py-4 sm:px-5">
        <Server size={18} className="text-accent" aria-hidden="true" />
        <h2 id="connection-title" className="font-semibold">{t("connection")}</h2>
      </div>
      <div className="grid gap-3 p-4 sm:p-5">
        <div className="connection-fields">
          <label className="field connection-address">{t("url")}
            <input className="control" type="url" placeholder={t("urlPlaceholder")} value={root}
              autoComplete="off" spellCheck={false} disabled={busy}
              onChange={(event) => {
                const value = event.target.value;
                setRootInput(value);
                setStatus("");
                setError("");
                if (!value.trim()) setRoot(book, "");
                else {
                  try { setRoot(book, webDavLocation(value, book).root); } catch { /* wait until the address is valid */ }
                }
              }}
              onBlur={() => {
                if (root.trim() && !directory) setError("Enter an HTTP(S) collection address without credentials, query or fragment.");
              }} />
          </label>
          <label className="field">{t("username")}
            <input className="control" value={username} disabled={busy} autoComplete="username"
              onChange={(event) => setSyncCredentials(book, { username: event.target.value })} />
          </label>
          <label className="field">{t("password")}
            <input className="control" type="password" value={password} disabled={busy} autoComplete="current-password"
              onChange={(event) => setSyncCredentials(book, { password: event.target.value })} />
          </label>
        </div>
        <p className="caption break-all">{directory
          ? <>{t("target")} <code className="ml-1 text-xs text-accent">{directory}</code></>
          : t("protocol")}</p>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {relayAvailable && <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-soft">
            <input type="checkbox" className="size-4 accent-accent" checked={relay} disabled={busy} onChange={(event) => onRelayChange(event.target.checked)} />
            {t("relay")}
          </label>}
          <div className="ml-auto flex flex-wrap gap-2">
            <button className="button" disabled={!canConnect} onClick={() => { void run("test"); }}>
              {operation === "test" ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : <Radio size={16} aria-hidden="true" />}
              {t(operation === "test" ? "running" : "test")}
            </button>
            <button className="button button-primary" disabled={!canConnect} onClick={() => { void run("sync"); }}>
              <RefreshCw size={16} className={operation === "sync" ? "animate-spin" : ""} aria-hidden="true" />
              {t(operation === "sync" ? "running" : "sync")}
            </button>
          </div>
        </div>
        {error ? <p role="alert" className="flex items-start gap-2 rounded-lg border border-danger/40 bg-inset px-3 py-2 text-sm text-danger">
          <CircleAlert size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span className="break-all">{t("error")} · {error}</span>
        </p> : status && <p role="status" className="flex items-center gap-2 text-sm text-accent"><Check size={16} aria-hidden="true" />{status}</p>}
      </div>
    </section>
  );
}
