import type { MetaRecords } from "../../domain/meta-records";
import { z } from "zod";

const name = z.string().refine((value) => !!value.trim());
const tagSchema = z.union([name, z.object({ name })]);

export interface TagOption {
  readonly key: string;
  readonly name: string;
}

export function readTags(records: MetaRecords): readonly TagOption[] {
  return Object.entries(records).map(([key, value]) => {
    const tag = tagSchema.safeParse(value).data;
    return { key, name: typeof tag === "string" ? tag : tag?.name ?? key };
  });
}
