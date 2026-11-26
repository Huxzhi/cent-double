import { useId, useState } from "react";
import type { RefObject } from "react";
import { Check, ChevronDown, Settings2 } from "lucide-react";
import type { EntryAccount } from "@/domain/account";
import { useIntl } from "@/app/locale";
import { usePopup } from "@/app/layout/popup-layout";
import { AccountIcon } from "@/app/accounts/account-icon";
import { accountLabel } from "@/app/accounts/account-labels";
import { AccountManagementDialog } from "../../settings/accounts/account-management";
import { ChoiceChip } from "../../ui/choice-chip";
import { accountCategoryGroups } from "./account-category-groups";

interface Props {
  label: string;
  options: readonly EntryAccount[];
  value: string;
  onChange: (key: string) => void;
  amountRef: RefObject<HTMLInputElement | null>;
}

export function AccountCategoryPicker({ label, options, value, onChange, amountRef }: Props) {
  const { t } = useIntl();
  const popup = usePopup();
  const childrenId = useId();
  const [expandedKey, setExpandedKey] = useState<string>();
  const groups = accountCategoryGroups(options);
  const selectedGroup = groups.find(({ account, children }) => account.key === value || children.some((child) => child.account.key === value));
  const expanded = groups.find(({ account }) => account.key === expandedKey) ?? selectedGroup ?? groups[0];

  function choose(key: string) {
    onChange(key);
    amountRef.current?.focus({ preventScroll: true });
  }

  return (
    <fieldset className="grid min-w-0 gap-3">
      <legend className="mb-2 text-sm font-medium text-soft">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {groups.map(({ account, children }) => (
          <ChoiceChip key={account.key} selected={value === account.key}
            aria-expanded={children.length ? expanded?.account.key === account.key : undefined}
            aria-controls={children.length && expanded?.account.key === account.key ? childrenId : undefined}
            onClick={() => {
              setExpandedKey(account.key);
              if (children.length) onChange(account.key);
              else choose(account.key);
            }}>
            <AccountIcon account={account} size={19} className="shrink-0" />
            <span className="min-w-0 wrap-anywhere">{accountLabel(account, t)}</span>
            {value === account.key && <Check size={15} className="shrink-0" aria-hidden="true" />}
            {!!children.length && <ChevronDown size={14} className="shrink-0" aria-hidden="true" />}
          </ChoiceChip>
        ))}
        <ChoiceChip className="bg-panel" aria-label={t("accountManagement")}
          onClick={() => { void popup.open(AccountManagementDialog, {}); }}>
          <Settings2 size={18} className="shrink-0" aria-hidden="true" />{t("edit")}
        </ChoiceChip>
      </div>
      {!groups.length && <p className="caption">{t("noAccounts")}</p>}
      {!!expanded?.children.length && (
        <div id={childrenId} role="group" aria-label={`${label} · ${accountLabel(expanded.account, t)}`}
          className="flex flex-wrap content-start gap-2 rounded-xl border border-line p-2">
          {expanded.children.map(({ account, parents }) => (
            <ChoiceChip key={account.key} selected={value === account.key} onClick={() => choose(account.key)}>
              <AccountIcon account={account} size={19} className="shrink-0" />
              <span className="min-w-0 wrap-anywhere">{[...parents, account].map((item) => accountLabel(item, t)).join(" / ")}</span>
              {value === account.key && <Check size={15} className="shrink-0" aria-hidden="true" />}
            </ChoiceChip>
          ))}
        </div>
      )}
    </fieldset>
  );
}
