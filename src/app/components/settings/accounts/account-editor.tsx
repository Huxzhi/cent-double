import { useLayoutEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { v7 } from "uuid";
import type { AccountType, EntryAccount } from "@/domain/account";
import { accountTypes } from "@/domain/account";
import { useIntl } from "@/app/locale";
import { defaultAccountType, saveAccount } from "@/app/store/accounts";
import { useBookMeta, useLedger } from "@/app/store/ledger";
import { defineDialog } from "@/app/store/dialogs";
import type { DialogProps } from "@/app/store/dialogs";
import { PopupLayout } from "@/app/layout/popup-layout";
import { accountCategoryLabels, accountLabel, isPresetAccount } from "@/app/accounts/account-labels";
import { AccountIconPicker } from "./account-icon-picker";

function AccountEditor({ params: { account }, dialog }: DialogProps<{ account: EntryAccount | null }, EntryAccount>) {
  const accounts = useBookMeta("accounts");
  const { data, app } = useLedger();
  const [saving, setSaving] = useState(false);
  const busy = saving || data.operation !== null;
  const { t } = useIntl();
  const [name, setName] = useState(account?.name ?? "");
  const [icon, setIcon] = useState(account?.icon);
  const [type, setType] = useState<AccountType>(account?.type ?? defaultAccountType);
  const [parentKey, setParent] = useState(account?.parentKey ?? "");
  const [archived, setArchived] = useState(!!account?.archived);
  const [error, setError] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const nameField = useRef<HTMLInputElement>(null);
  const preset = account && isPresetAccount(account.key);
  const parentOptions = accounts.filter((item) => item.type === type && item.key !== account?.key
    && (!item.archived || item.key === parentKey));

  useLayoutEffect(() => {
    form.current?.scrollIntoView({ block: "start" });
    nameField.current?.focus({ preventScroll: true });
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      const next: EntryAccount = {
        key: account?.key ?? v7(),
        type,
        name: name.trim() || undefined,
        icon,
        parentKey: parentKey || undefined,
        archived,
      };
      await saveAccount(app.meta, next);
      dialog.resolve(next);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setSaving(false);
    }
  }

  return (
    <PopupLayout title={t(account ? "editAccount" : "newAccount")} closeDisabled={busy}>
      <form ref={form} onSubmit={submit} className="panel grid gap-3 p-4">
        <fieldset disabled={busy} className="grid min-w-0 gap-3 sm:grid-cols-2">
          <label className="field sm:col-span-2">
            {t("accountName")}
            <input ref={nameField} className="control" value={name} required={!preset} placeholder={preset ? accountLabel({ key: account.key }, t) : undefined}
              onChange={(event) => setName(event.target.value)} />
          </label>
          <label className="field">
            {t("accountCategory")}
            <select className="control" value={type} disabled={!!account} onChange={(event) => {
              setType(event.target.value as AccountType);
              setParent("");
            }}>
              {accountTypes.map((option) => <option key={option} value={option}>{t(accountCategoryLabels[option])}</option>)}
            </select>
          </label>
          <label className="field">
            {t("parentAccount")}
            <select className="control" value={parentKey} onChange={(event) => setParent(event.target.value)}>
              <option value="">{t("noParentAccount")}</option>
              {parentOptions.map((item) => <option key={item.key} value={item.key}>{accountLabel(item, t)}</option>)}
              {parentKey && !parentOptions.some(({ key }) => key === parentKey) && <option value={parentKey}>{parentKey}</option>}
            </select>
          </label>
          <AccountIconPicker account={{ key: account?.key ?? "", type, icon }} onChange={setIcon} />
          {account && <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-accent" checked={archived} onChange={(event) => setArchived(event.target.checked)} />
            {t("archiveAccount")}
          </label>}
        </fieldset>
        {error && <p role="alert" className="text-sm text-danger wrap-anywhere">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="button" onClick={() => { dialog.cancel(); }} disabled={busy}>{t("cancel")}</button>
          <button type="submit" className="button button-primary" disabled={busy}>{t("saveShort")}</button>
        </div>
      </form>
    </PopupLayout>
  );
}


export const AccountEditorDialog = defineDialog({ component: AccountEditor });
