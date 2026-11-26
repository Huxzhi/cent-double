import { z } from "zod";
import type { MetaRecords } from "./meta-records";

export const currencySchema = z.object({ name: z.string().min(1), decimals: z.number().int().nonnegative() });
export type CurrencyDefinition = Readonly<z.infer<typeof currencySchema>>;
export type CurrencyFile = Readonly<Record<string, CurrencyDefinition>>;

export const defaultCurrencies: CurrencyFile = {
  CNY: { name: "人民币", decimals: 2 },
  USD: { name: "US Dollar", decimals: 2 },
  EUR: { name: "Euro", decimals: 2 },
  JPY: { name: "Japanese Yen", decimals: 0 },
};

export function readCurrencyDefinitions(records: MetaRecords): CurrencyFile {
  return Object.fromEntries(Object.entries(records).flatMap(([key, value]) => {
    const definition = currencySchema.safeParse(value).data;
    return key && definition ? [[key, definition]] : [];
  }));
}
