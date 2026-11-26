import { z } from "zod";
import { isMetaRecords } from "./meta-records";
import type { MetaRecords } from "./meta-records";

export const accountTypes = ["asset", "liability", "equity", "income", "expense"] as const;
export type AccountType = (typeof accountTypes)[number];

export const presetAccounts = {
  bank: "asset",
  cash: "asset",
  "credit-card": "liability",
  loan: "liability",
  "opening-equity": "equity",
  salary: "income",
  interest: "income",
  food: "expense",
  transport: "expense",
  shopping: "expense",
} as const satisfies Record<string, AccountType>;
export type PresetAccountKey = keyof typeof presetAccounts;
export const accountGroup = "accounts";

export const accountSchema = z.object({
  type: z.enum(accountTypes),
  name: z.string().trim().optional(),
  icon: z.string().trim().min(1).optional().catch(undefined),
  parentKey: z.string().min(1).nullish(),
  archived: z.boolean().optional(),
});

export type EntryAccount = Readonly<{ key: string } & z.infer<typeof accountSchema>>;

export function readAccounts(records: MetaRecords): readonly EntryAccount[] {
  return Object.entries(records).flatMap(([key, value]) => {
    const parsed = accountSchema.safeParse(value).data;
    if (!parsed) return [];
    const { name, icon, ...account } = parsed;
    return [{ key, ...account, ...(name ? { name } : {}), ...(icon ? { icon } : {}) }];
  });
}

export function accountValue(records: MetaRecords, account: EntryAccount) {
  const { key, name, icon, parentKey, archived, type } = account;
  if (!key || (!name?.trim() && !Object.hasOwn(presetAccounts, key))) throw new Error("Enter an account name.");
  const accounts = new Map(readAccounts(records).map((item) => [item.key, item]));
  const previous = accounts.get(key);
  if (previous && previous.type !== type) throw new Error("An existing account cannot change category.");
  if (parentKey && accounts.get(parentKey)?.type !== type) throw new Error("Choose a parent in the same account category.");
  const visited = new Set([key]);
  for (let parent = parentKey; parent; parent = accounts.get(parent)?.parentKey) {
    if (visited.has(parent)) throw new Error("An account cannot be its own ancestor.");
    visited.add(parent);
  }

  const value = accountSchema.parse({
    type,
    ...(name?.trim() ? { name: name.trim() } : {}),
    ...(icon?.trim() ? { icon: icon.trim() } : {}),
    ...(parentKey ? { parentKey } : {}),
    ...(archived ? { archived } : {}),
  });
  const raw = Object.hasOwn(records, key) ? records[key] : undefined;
  const extra = isMetaRecords(raw) ? { ...raw } : {};
  for (const field of ["type", "name", "icon", "parentKey", "archived"]) delete extra[field];
  return { ...extra, ...value };
}
