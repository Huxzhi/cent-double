import { z } from "zod";
import { ledgerViewSchema } from "./ledger-view";
import type { LedgerView } from "./ledger-view";

type Operation = "save" | "sync" | "test";

export interface RepositorySnapshot {
  readonly name: string;
  readonly status: "closed" | "opening" | "ready" | "error";
  readonly view: LedgerView;
  readonly transactionVersion: number;
  readonly operation: Operation | null;
  readonly error: string;
}

export const repositorySnapshotSchema = z.object({
  name: z.string(),
  status: z.enum(["closed", "opening", "ready", "error"]),
  view: ledgerViewSchema,
  transactionVersion: z.number().int().nonnegative(),
  operation: z.enum(["save", "sync", "test"]).nullable(),
  error: z.string(),
}) satisfies z.ZodType<RepositorySnapshot>;
