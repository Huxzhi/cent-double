import { z } from "zod";
import type { CurrencyFile } from "../../domain/currency";
import { transactionActionSchema } from "../../domain/transaction-action";
import type { TransactionAction } from "../../domain/transaction-action";
import { validateTransactionRules } from "../../domain/transaction";
import { uuidV7Schema } from "../../domain/uuid-v7";
import type { UUIDv7 } from "../../domain/uuid-v7";

export interface RemoteEvent {
  readonly id: UUIDv7;
  readonly changes: readonly [TransactionAction, ...TransactionAction[]];
}

export type Events = readonly RemoteEvent[];

const remoteEventSchema = z.strictObject({ id: uuidV7Schema, changes: z.tuple([transactionActionSchema], transactionActionSchema) });
const eventsSchema = z.array(remoteEventSchema);

export function validateEvents(input: unknown, currencies: CurrencyFile): Events {
  const events = eventsSchema.parse(input);
  for (const event of events) {
    if (new Set(event.changes.map(({ payload }) => payload.transactionId)).size !== event.changes.length) {
      throw new Error(`Duplicate transaction in event ${event.id}`);
    }
    for (const change of event.changes) {
      if (change.action === "set") validateTransactionRules(change.payload, currencies);
    }
  }
  return events;
}
