import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import type { LedgerData } from "@/data";
import { kinds } from "@/domain/transaction";
import { useIntl } from "@/app/locale";
import { useLedgerQuery } from "@/app/store/ledger";
import { PopupLayout } from "@/app/layout/popup-layout";
import { PostingList } from "../components/transactions/posting-list";
import { defineDialog } from "../store/dialogs";

export function SearchPage() {
  const { t } = useIntl();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState({ text: "", composing: false });
  const [settledQuery, setSettledQuery] = useState<typeof query>();
  const normalized = query.text.trim().toLowerCase();
  const keyword = settledQuery === query ? normalized : "";

  useEffect(() => {
    if (query.composing || !normalized) return;
    const timer = window.setTimeout(() => setSettledQuery(query), 300);
    return () => window.clearTimeout(timer);
  }, [query, normalized]);

  const matchingKinds = kinds.filter((kind) => t(kind).toLowerCase().includes(keyword)).join(",");
  const load = useCallback((app: Pick<LedgerData, "searchTransactions">) =>
    app.searchTransactions(keyword, kinds.filter((kind) => matchingKinds.split(",").includes(kind))), [keyword, matchingKinds]);
  const { data, error, loading } = useLedgerQuery(keyword ? load : undefined);
  const results = data?.transactions ?? [];
  const count = data?.matches.size ?? 0;

  useLayoutEffect(() => {
    input.current?.focus({ preventScroll: true });
  }, []);

  return (
    <PopupLayout title={t("search")}>
      <div className="grid gap-4">
        <label className="field">
          {t("searchTransactions")}
          <input ref={input} type="search" className="control" placeholder={t("searchPlaceholder")} value={query.text}
            onChange={(event) => {
              const text = event.currentTarget.value;
              setQuery((current) => ({ ...current, text }));
            }}
            onCompositionStart={() => setQuery((current) => ({ ...current, composing: true }))}
            onCompositionEnd={(event) => setQuery({ text: event.currentTarget.value, composing: false })} />
        </label>
        {error && <p role="alert" className="text-sm text-danger wrap-anywhere">{error}</p>}
        {keyword && !error && <p role="status" className="text-sm text-soft">
          {loading ? t("loadingTransactions") : count ? `${count} ${t("count")}` : t("noSearchResults")}
        </p>}
        {!!results.length && (
          <ol className="panel divide-y divide-line">
            {results.map((row) => (
              <li key={row.id}>
                <details className="group">
                  <summary className="flex min-h-11 list-none items-center gap-3 px-4 py-2.5 hover:bg-inset focus-visible:outline-offset-[-2px]">
                    <ChevronRight size={16} className="shrink-0 text-soft group-open:rotate-90" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block font-semibold wrap-anywhere">{row.description || t(row.kind)}</span>
                      <time className="font-mono text-xs break-all text-soft" dateTime={row.time}>{row.time}</time>
                    </span>
                    {!data?.matches.has(row.id) && <span className="ml-auto text-xs text-soft">{t("relatedTransaction")}</span>}
                  </summary>
                  <div className="px-4 pb-4"><PostingList postings={row.postings} /></div>
                </details>
              </li>
            ))}
          </ol>
        )}
      </div>
    </PopupLayout>
  );
}

export const SearchDialog = defineDialog<Record<string, never>>({ component: SearchPage });
