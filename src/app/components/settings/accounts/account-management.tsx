import { useState } from "react";
import { ChevronRight, List, Pencil, Plus } from "lucide-react";
import { useBookMeta, useLedger } from "@/app/store/ledger";
import type { EntryAccount } from "@/domain/account";
import { useIntl } from "@/app/locale";
import { accountTypes } from "@/domain/account";
import { AccountIcon } from "@/app/accounts/account-icon";
import { accountCategoryLabels, accountLabel } from "@/app/accounts/account-labels";
import { AccountEditorDialog } from "./account-editor";
import { PopupLayout } from "@/app/layout/popup-layout";
import { defineDialog } from "@/app/store/dialogs";
import type { DialogProps } from "@/app/store/dialogs";

function displayParent(account: EntryAccount, accounts: ReadonlyMap<string, EntryAccount>) {
  const seen = new Set([account.key]);
  for (let parent = account.parentKey; parent;) {
    if (seen.has(parent)) return undefined;
    seen.add(parent);
    const candidate = accounts.get(parent);
    if (!candidate || candidate.type !== account.type) break;
    parent = candidate.parentKey;
  }
  return account.parentKey && accounts.get(account.parentKey)?.type === account.type ? account.parentKey : undefined;
}


function AccountManagement({ dialog }: DialogProps<Record<string, never>, { accountKey: string }>) {
  const { data } = useLedger();
  const busy = data.status !== "ready" || data.operation !== null;
  const accounts = useBookMeta("accounts");
  const { t } = useIntl();
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const byKey = new Map(accounts.map((account) => [account.key, account]));
  const children = new Map<string | undefined, EntryAccount[]>();
  for (const account of accounts) {
    const parent = displayParent(account, byKey);
    const siblings = children.get(parent);
    if (siblings) siblings.push(account);
    else children.set(parent, [account]);
  }

  function toggle(key: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function edit(account: EntryAccount | null) {
    const result = await dialog.open(AccountEditorDialog, { account });
    if (result.status !== "confirmed" || !dialog.isActive()) return;
    const saved = result.value;
    setExpanded((current) => {
      const next = new Set(current);
      for (let parent = saved.parentKey; parent && !next.has(parent); parent = byKey.get(parent)?.parentKey) next.add(parent);
      return next;
    });
  }

  function accountItems(items: readonly EntryAccount[]) {
    return items.map((account) => {
      const nested = children.get(account.key) ?? [];
      const open = expanded.has(account.key);
      const name = accountLabel(account, t);
      return (
        <li key={account.key} className="min-w-0 border-b border-line last:border-b-0">
          <div className="flex min-w-0 items-center gap-2 px-2 py-1">
            <button type="button" className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left text-sm font-semibold hover:bg-inset"
              aria-expanded={nested.length ? open : undefined} onClick={() => nested.length ? toggle(account.key) : dialog.resolve({ accountKey: account.key })}>
              {nested.length ? <ChevronRight size={16} className={`shrink-0 text-soft ${open ? "rotate-90" : ""}`} aria-hidden="true" /> : null}
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-selection text-accent">
                <AccountIcon account={account} size={17} />
              </span>
              <span className="wrap-anywhere">{name}</span>
              {account.archived && <span className="text-xs font-normal text-soft">{t("archivedAccount")}</span>}
            </button>
            <button type="button" className="button size-11 p-0" aria-label={`${t("viewAccountEntries")} · ${name}`} title={t("viewAccountEntries")}
              onClick={() => dialog.resolve({ accountKey: account.key })}>
              <List size={17} aria-hidden="true" />
            </button>
            <button type="button" className="button size-11 p-0" aria-label={`${t("editAccount")} · ${name}`} title={t("editAccount")} disabled={busy} onClick={() => { void edit(account); }}>
              <Pencil size={17} aria-hidden="true" />
            </button>
          </div>
          {open && !!nested.length && <ul className="ml-3 border-l border-line sm:ml-5">{accountItems(nested)}</ul>}
        </li>
      );
    });
  }

  return (
    <PopupLayout title={t("accountManagement")}>
      <div className="grid gap-4">
        <button type="button" className="button button-primary justify-self-start" disabled={busy} onClick={() => { void edit(null); }}>
          <Plus size={18} aria-hidden="true" />{t("newAccount")}
        </button>
        {accountTypes.map((type) => {
          const roots = (children.get(undefined) ?? []).filter((account) => account.type === type);
          return (
            <section key={type} className="panel" aria-labelledby={`account-category-${type}`}>
              <h3 id={`account-category-${type}`} className="border-b border-line px-4 py-2.5 font-semibold">{t(accountCategoryLabels[type])}</h3>
              {roots.length ? <ul>{accountItems(roots)}</ul> : <p className="px-4 py-3 text-sm text-soft">{t("noAccounts")}</p>}
            </section>
          );
        })}
      </div>
    </PopupLayout>
  );
}

export const AccountManagementDialog = defineDialog({ component: AccountManagement });
