import { Activity, ChevronRight, Terminal } from "lucide-react";
import { useIntl } from "@/app/locale";
import { useSyncLog } from "@/app/store/sync-log";

export function SyncLogPanel() {
  const { t } = useIntl();
  const entries = useSyncLog((state) => state.entries);
  const clear = useSyncLog((state) => state.clear);
  return (
    <section id="sync-log" aria-labelledby="log-title" className="panel h-fit">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <Terminal size={18} className="shrink-0 text-accent" aria-hidden="true" />
          <h2 id="log-title" className="font-semibold">{t("operations")}</h2>
          <span className="rounded-md bg-inset px-2 py-1 font-mono text-xs text-soft">{entries.length} {t("step")}</span>
        </div>
        <button className="button" onClick={clear} disabled={!entries.length}>{t("clear")}</button>
      </div>
      {!entries.length ? (
        <div className="grid min-h-49 content-center justify-items-center gap-3 px-6 py-8 text-center">
          <Activity size={29} strokeWidth={1.4} className="text-soft" aria-hidden="true" />
          <p className="caption max-w-66">{t("emptyLog")}</p>
        </div>
      ) : (
        <ol className="max-h-[38rem] divide-y divide-line overflow-y-auto bg-inset text-sm">
          {entries.map(({ id, time, step, level, detail }) => (
            <li key={id}>
              <details className="group">
                <summary className="flex min-h-11 list-none items-center gap-2.5 px-3 py-2 hover:bg-panel focus-visible:outline-offset-[-2px] sm:px-4">
                  <ChevronRight size={15} className="shrink-0 text-soft group-open:rotate-90" aria-hidden="true" />
                  <time dateTime={time} title={time} className="shrink-0 font-mono text-xs text-soft">{time.slice(11, 23)}Z</time>
                  <span className={`min-w-0 break-words ${level === "error" ? "text-danger" : level === "warn" ? "text-caution" : level === "success" ? "text-accent" : "text-ink"}`}>
                    {step}
                  </span>
                </summary>
                <pre className="max-h-80 overflow-auto border-t border-line px-4 py-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-all text-soft">{detail === undefined ? step : JSON.stringify(detail, null, 2)}</pre>
              </details>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
