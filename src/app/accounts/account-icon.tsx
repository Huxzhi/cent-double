import type { EntryAccount } from "@/domain/account";
import { accountIcon, findAccountIcon } from "./account-icons";
import { isLucideIconId, useLucideCatalog } from "./lucide-catalog";

interface Props {
  account: Pick<EntryAccount, "key" | "type" | "icon">;
  size: number;
  className?: string;
}

export function AccountIcon({ account, size, className }: Props) {
  const { icon } = account;
  const { catalog } = useLucideCatalog(isLucideIconId(icon) && !findAccountIcon(icon));
  const Icon = (icon ? catalog?.get(icon) : undefined) ?? accountIcon(account);
  return <Icon size={size} className={className} aria-hidden="true" />;
}
