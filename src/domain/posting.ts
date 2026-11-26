import { z } from "zod";

export const postingSchema = z.strictObject({
  accountKey: z.string().min(1),
  currency: z.string().min(1),
  side: z.enum(["debit", "credit"]),
  amount: z.string().regex(/^\d+(?:\.\d+)?$/),
});

export type Posting = Readonly<z.infer<typeof postingSchema>>;
