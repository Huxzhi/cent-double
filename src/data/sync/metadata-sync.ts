import { accountGroup } from "../../domain/account";
import type { MetaRecords } from "../../domain/meta-records";
import { accountRows, legacyAccountGroup } from "../ledger/accounts";
import type { MetaRow } from "../storage/store";
import { equalJson } from "../json-equal";

export interface RemoteMetadata {
  legacy?: MetaRecords;
  current: MetaRecords;
  base: string | null;
}

export const emptyRemoteMetadata: RemoteMetadata = { current: {}, base: null };

export function metadataGroup(type: string) {
  return type === legacyAccountGroup ? accountGroup : type;
}

function rowKey(type: string, key: string) {
  return JSON.stringify([type, key]);
}

export function applyMetadata(local: readonly MetaRow[], remote: ReadonlyMap<string, RemoteMetadata>): MetaRow[] {
  const rows = new Map(local.filter(({ type }) => type !== "system" && metadataGroup(type) !== accountGroup)
    .map((row) => [rowKey(row.type, row.key), row]));
  for (const [key, row] of accountRows(local)) rows.set(rowKey(accountGroup, key), { ...row, type: accountGroup });

  for (const [type, { legacy, current }] of remote) {
    const records = legacy ? { ...legacy, ...current } : current;
    for (const [key, value] of Object.entries(records)) {
      const id = rowKey(type, key);
      const existing = rows.get(id);
      const pending = existing?.pending;
      if (pending === true && (!Object.hasOwn(current, key) || !equalJson(existing?.value, value))) continue;
      if (pending && typeof pending === "object" && equalJson(pending.ifUnchanged, value) &&
        !equalJson(existing?.value, value)) continue;
      rows.set(id, { type, key, value });
    }
  }
  return [...rows.values()];
}

export function nextMetadataUpload(local: readonly MetaRow[], remote: ReadonlyMap<string, RemoteMetadata>) {
  // Seeded accounts and legacy account records can be absent from the canonical file without a local edit.
  const needsUpload = ({ type, key, pending }: MetaRow) => {
    if (type === "system") return false;
    if (pending === true) return true;
    const current = remote.get(type)?.current ?? emptyRemoteMetadata.current;
    if (!Object.hasOwn(current, key)) return pending !== undefined || type === accountGroup;
    return !!pending && typeof pending === "object" && equalJson(pending.ifUnchanged, current[key]);
  };
  const next = local.find(needsUpload);
  if (!next) return;
  const group = next.type;
  const patch = Object.fromEntries(local.filter((row) => row.type === group && needsUpload(row))
    .map(({ key, value }) => [key, value]));
  return { group, patch };
}

export function metadataVisible(written: MetaRecords, remote: RemoteMetadata) {
  return Object.entries(written).every(([key, value]) =>
    Object.hasOwn(remote.current, key) && equalJson(value, remote.current[key]),
  );
}
