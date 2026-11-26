import type { EntryAccount } from "@/domain/account";
import type { Posting } from "@/domain/posting";
import { addAmounts, decimalAmount, zeroAmount } from "./decimal-amount";
import type { Decimal } from "./decimal-amount";

export type IncomeExpenseAccountType = "income" | "expense";

export function incomeExpenseAmount(type: IncomeExpenseAccountType, { side, amount }: Posting): Decimal {
  const normalSide = type === "expense" ? "debit" : "credit";
  return decimalAmount(amount, side !== normalSide);
}

export function summarizeAccountTotals(postings: readonly Posting[], accounts: readonly EntryAccount[]) {
  const types = new Map(accounts.map(({ key, type }) => [key, type]));
  const totals = new Map<string, { currency: string; income: Decimal; expense: Decimal }>();

  for (const posting of postings) {
    const type = types.get(posting.accountKey);
    if (type !== "income" && type !== "expense") continue;
    const { currency } = posting;
    const total = totals.get(currency) ?? { currency, income: zeroAmount, expense: zeroAmount };
    total[type] = addAmounts(total[type], incomeExpenseAmount(type, posting));
    totals.set(currency, total);
  }
  return [...totals.values()].sort((a, b) => a.currency.localeCompare(b.currency));
}
