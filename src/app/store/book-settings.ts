import type { Repository } from "@/data";
import { defaultCurrencies, readCurrencyDefinitions } from "../../domain/currency";
import type { MetaRecords } from "../../domain/meta-records";

export function readBookSettings(records: MetaRecords) {
  const currency = records.mainCurrency;
  return { mainCurrency: typeof currency === "string" && currency.trim() ? currency : "CNY" };
}

export function saveMainCurrency(meta: Pick<Repository["meta"], "get" | "save">, currency: string) {
  const currencies = readCurrencyDefinitions({ ...defaultCurrencies, ...meta.get("currency") });
  if (!Object.hasOwn(currencies, currency)) throw new Error("Choose an available currency.");
  return meta.save("book", "mainCurrency", () => currency);
}
