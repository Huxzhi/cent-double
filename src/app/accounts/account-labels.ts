import type { AccountType, EntryAccount, PresetAccountKey } from "@/domain/account";
import type { useIntl } from "@/app/locale";

type Translate = ReturnType<typeof useIntl>["t"];
type Message = Parameters<Translate>[0];

const presetLabels = {
  bank: "bankAccount",
  cash: "cashAccount",
  "credit-card": "creditCardAccount",
  loan: "loanAccount",
  "opening-equity": "openingEquityAccount",
  salary: "salaryAccount",
  interest: "interestAccount",
  food: "foodAccount",
  transport: "transportAccount",
  shopping: "shoppingAccount",
} as const satisfies Record<PresetAccountKey, Message>;

export const accountCategoryLabels = {
  asset: "assetCategory",
  liability: "liabilityCategory",
  equity: "equityCategory",
  income: "incomeCategory",
  expense: "expenseCategory",
} as const satisfies Record<AccountType, Message>;

export function isPresetAccount(key: string): key is PresetAccountKey {
  return Object.hasOwn(presetLabels, key);
}

export function accountLabel({ key, name }: Pick<EntryAccount, "key" | "name">, t: Translate) {
  return name ?? (isPresetAccount(key) ? t(presetLabels[key]) : key);
}
