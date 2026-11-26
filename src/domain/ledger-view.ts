import { z } from "zod";
import { uuidV7Schema } from "./uuid-v7";

export interface LedgerView {
  readonly pending: ReadonlySet<string>;
  readonly pendingCount: number;
}

export const ledgerViewSchema = z.object({
  pending: z.set(uuidV7Schema),
  pendingCount: z.number().int().nonnegative(),
}) satisfies z.ZodType<LedgerView>;
