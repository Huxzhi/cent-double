export type MetaRecords = Readonly<Record<string, unknown>>;

export function isMetaRecords(value: unknown): value is MetaRecords {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
