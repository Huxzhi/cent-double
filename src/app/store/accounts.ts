import type { Repository } from "@/data";
import { accountGroup, accountValue } from "../../domain/account";
import type { EntryAccount, PresetAccountKey } from "../../domain/account";

export const defaultAccountType = "asset";
export const defaultQuickAccounts = {
  asset: "bank",
  expense: "food",
  income: "salary",
} as const satisfies Record<"asset" | "expense" | "income", PresetAccountKey>;

export function saveAccount(repository: Pick<Repository["meta"], "save">, account: EntryAccount) {
  return repository.save(accountGroup, account.key, (records) => accountValue(records, account));
}
