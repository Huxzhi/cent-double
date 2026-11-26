import { z } from "zod";
import type { CurrencyFile } from "./currency";
import { postingSchema } from "./posting";
import type { Posting } from "./posting";
import { uuidV7Schema } from "./uuid-v7";
import type { UUIDv7 } from "./uuid-v7";

export type TransactionId = UUIDv7;
export const kinds = ["expense", "income", "transfer", "refund", "depreciation", "other"] as const;
export type TransactionKind = (typeof kinds)[number];

export interface TransactionData {
  readonly kind: TransactionKind;
  readonly time: string; // ISO 8601 with the original local offset
  readonly end?: string; // Amortization covers [time, end)
  readonly description: string;
  readonly postings: readonly Posting[];
  readonly tags: readonly string[];
  readonly attachmentIds: readonly string[];
  readonly relatedTransactionIds?: readonly TransactionId[];
}

const iso = z.iso.datetime({ offset: true });
const key = z.string().min(1);

export const transactionSchema = z.strictObject({
  kind: z.enum(kinds),
  time: iso,
  end: iso.optional(),
  description: z.string(),
  postings: z.array(postingSchema).min(2),
  tags: z.array(key),
  attachmentIds: z.array(key),
  relatedTransactionIds: z.array(uuidV7Schema).optional(),
}) satisfies z.ZodType<TransactionData>;

export function validateTransactionRules(transaction: TransactionData, currencies: CurrencyFile): void {
  const { time, end, postings, tags } = transaction;
  if (!Number.isFinite(Date.parse(time)) || (end && !(Date.parse(end) > Date.parse(time)))) {
    throw new Error("Enter an ISO date and an end time later than the start time.");
  }
  if (new Set(tags).size !== tags.length) throw new Error("Tags must be unique.");

  const totals = new Map<string, { amount: bigint; scale: number }>();
  for (const row of postings) {
    const [whole, fraction = ""] = row.amount.split(".");
    const unit = Object.hasOwn(currencies, row.currency) ? currencies[row.currency] : undefined;
    if (!unit) throw new Error(`Missing currency definition: ${row.currency}`);
    if (fraction.length > unit.decimals) throw new Error(`Too many decimal places for ${row.currency}`);
    const amount = BigInt(whole + fraction);
    if (amount <= 0n) throw new Error("Posting amount must be greater than zero.");
    const total = totals.get(row.currency) ?? { amount: 0n, scale: 0 };
    const scale = Math.max(fraction.length, total.scale);
    totals.set(row.currency, {
      amount: total.amount * 10n ** BigInt(scale - total.scale)
        + (row.side === "debit" ? amount : -amount) * 10n ** BigInt(scale - fraction.length),
      scale,
    });
  }
  for (const [currency, total] of totals) {
    if (total.amount !== 0n) throw new Error(`Debits and credits do not balance in ${currency}.`);
  }
}
