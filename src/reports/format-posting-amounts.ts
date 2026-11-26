import type { Posting } from "@/domain/posting";
import { addAmounts, decimalAmount, formatDecimal, zeroAmount } from "./decimal-amount";
import type { Decimal } from "./decimal-amount";

export function formatPostingAmounts(postings: readonly Posting[], formatter: Intl.NumberFormat) {
  const totals = new Map<string, Decimal>();
  for (const { amount, currency } of postings) {
    totals.set(currency, addAmounts(totals.get(currency) ?? zeroAmount, decimalAmount(amount)));
  }
  return Array.from(totals, ([currency, amount]) => ({ currency, amount: formatDecimal(amount, formatter) }));
}
