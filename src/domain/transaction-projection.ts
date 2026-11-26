import { z } from "zod";
import { transactionSchema } from "./transaction";
import type { TransactionData, TransactionId } from "./transaction";
import { uuidV7Schema } from "./uuid-v7";

/** index 是最近影响该交易的已确认事件下标。 */
export interface TransactionProjection extends TransactionData {
  readonly id: TransactionId;
  readonly index: number | null;
}

export const transactionProjectionSchema = transactionSchema.extend({
  id: uuidV7Schema,
  index: z.number().int().nonnegative().nullable(),
}) satisfies z.ZodType<TransactionProjection>;
