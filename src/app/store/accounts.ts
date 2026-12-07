import type { App } from "@/data";
import { accountGroup, accountValue } from "../../domain/account";
import type { EntryAccount, PresetAccountKey } from "../../domain/account";

export const defaultAccountType = "asset";
export const defaultQuickAccounts = {
  asset: "bank",
  expense: "food",
  income: "salary",
} as const satisfies Record<"asset" | "expense" | "income", PresetAccountKey>;

export function saveAccount(meta: Pick<App["meta"], "save">, account: EntryAccount) {
  return meta.save(accountGroup, account.key, (records) => accountValue(records, account));
}
