import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import type { EntryAccount } from "@/domain/account";
import { useIntl } from "@/app/locale";
import { AccountIcon } from "@/app/accounts/account-icon";
import { accountIcon, accountIcons, findAccountIcon } from "@/app/accounts/account-icons";
import { lucideIconIds, useLucideCatalog } from "@/app/accounts/lucide-catalog";

interface Props {
  account: Pick<EntryAccount, "key" | "type" | "icon">;
  onChange: (icon: string | undefined) => void;
}

const pageSize = 36;
const favorites = Object.keys(accountIcons);
const allIds = [...favorites, ...lucideIconIds.filter((id) => !findAccountIcon(id))];

export function AccountIconPicker({ account, onChange }: Props) {
  const { t } = useIntl();
  const group = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const scrollArea = useRef<HTMLFieldSetElement>(null);
  const { catalog, failed } = useLucideCatalog(open);
  const Automatic = accountIcon({ ...account, icon: undefined });
  const selected = findAccountIcon(account.icon);
  const selectedLabel = selected ? t(selected.label) : account.icon ?? t("defaultAccountIcon");
  const keyword = query.trim().toLowerCase();
  const idQuery = keyword.replaceAll(/\s+/g, "-");
  const results = (catalog ? allIds : favorites).filter((id) => {
    const favorite = findAccountIcon(id);
    return id.includes(idQuery) || (favorite !== undefined && t(favorite.label).toLowerCase().includes(keyword));
  });
  const pageCount = Math.max(1, Math.ceil(results.length / pageSize));
  const visiblePage = Math.min(page, pageCount - 1);
  const options = results.slice(visiblePage * pageSize, (visiblePage + 1) * pageSize).flatMap((key) => {
    const favorite = findAccountIcon(key);
    const Icon = favorite?.Icon ?? catalog?.get(key);
    return Icon ? [{ key, Icon, label: favorite ? t(favorite.label) : key }] : [];
  });
  if (!keyword && visiblePage === 0) options.unshift({ key: "", Icon: Automatic, label: t("defaultAccountIcon") });

  useEffect(() => {
    scrollArea.current?.scrollTo(0, 0);
  }, [query, visiblePage]);

  return (
    <details className="group min-w-0 sm:col-span-2" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="flex min-h-11 list-none items-center gap-2.5 rounded-lg border border-control-line bg-panel px-3 py-2 [&::-webkit-details-marker]:hidden">
        <AccountIcon account={account} size={20} className="shrink-0 text-accent" />
        <span className="min-w-0 flex-1 text-sm font-medium">{t("accountIcon")}</span>
        <span className="min-w-0 truncate text-right text-sm text-soft" title={account.icon}>{selectedLabel}</span>
        <ChevronDown size={16} className="shrink-0 text-soft group-open:rotate-180" aria-hidden="true" />
      </summary>
      {open && (
        <div className="mt-2 grid gap-2">
          <input type="search" className="control" aria-label={t("searchAccountIcons")} placeholder={t("searchAccountIcons")}
            value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} />
          {!catalog && <p role="status" className="text-sm text-soft">{t(failed ? "iconCatalogUnavailable" : "loadingIcons")}</p>}
          {catalog && !options.length && <p role="status" className="text-sm text-soft">{t("noMatchingIcons")}</p>}
          {!!options.length && (
            <fieldset ref={scrollArea} className="grid max-h-56 min-w-0 grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-2 overflow-y-auto overscroll-y-contain p-1">
              <legend className="sr-only">{t("accountIcon")}</legend>
              {options.map(({ key, Icon, label }) => (
                <label key={key} title={label} className="cursor-pointer">
                  <input className="peer sr-only" type="radio" name={group} value={key} checked={(account.icon ?? "") === key}
                    onChange={() => onChange(key || undefined)} />
                  <span className="grid min-h-11 place-items-center rounded-lg border border-line bg-panel text-soft hover:bg-inset peer-checked:border-accent peer-checked:bg-selection peer-checked:text-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent peer-disabled:opacity-45">
                    <Icon size={21} aria-hidden="true" />
                    <span className="sr-only">{label}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          {pageCount > 1 && (
            <div className="flex items-center justify-end gap-2">
              <button type="button" className="button size-11 p-0" aria-label={t("previousIconPage")}
                disabled={visiblePage === 0} onClick={() => setPage(visiblePage - 1)}>
                <ChevronLeft size={17} aria-hidden="true" />
              </button>
              <span className="text-sm text-soft tabular-nums" aria-live="polite">{visiblePage + 1} / {pageCount}</span>
              <button type="button" className="button size-11 p-0" aria-label={t("nextIconPage")}
                disabled={visiblePage === pageCount - 1} onClick={() => setPage(visiblePage + 1)}>
                <ChevronRight size={17} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}
    </details>
  );
}
