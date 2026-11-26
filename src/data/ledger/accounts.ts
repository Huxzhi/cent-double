import { accountGroup, presetAccounts } from "../../domain/account";
import type { MetaRow } from "../storage/store";

export const legacyAccountGroup = "account";

export function accountRows(meta: readonly MetaRow[]) {
  return new Map([
    ...meta.filter(({ type }) => type === legacyAccountGroup),
    ...meta.filter(({ type }) => type === accountGroup),
  ].map((row) => [row.key, row]));
}

export function seedAccounts(meta: readonly MetaRow[]): MetaRow[] {
  const existing = accountRows(meta);
  return Object.entries(presetAccounts).flatMap(([key, type]) =>
    existing.has(key) ? [] : [{ type: accountGroup, key, value: { type } }],
  );
}

