import { equalJson } from "../json-equal";
import type { MetaRecords } from "../../domain/meta-records";
import type { MetaRow } from "./store";

export const emptyMeta: MetaRecords = Object.freeze({});

export function groupMetadata(meta: readonly MetaRow[], previous: ReadonlyMap<string, MetaRecords>) {
  const groups = new Map<string, [string, unknown][]>();
  for (const { type, key, value } of meta) {
    if (type === "system") continue;
    const entries = groups.get(type);
    if (entries) entries.push([key, value]);
    else groups.set(type, [[key, value]]);
  }

  const values = new Map<string, MetaRecords>();
  for (const [type, entries] of groups) {
    const current = Object.fromEntries(entries);
    const prior = previous.get(type);
    values.set(type, prior && equalJson(prior, current) ? prior : current);
  }
  return values;
}
