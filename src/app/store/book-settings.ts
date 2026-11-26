import type { LedgerData } from "@/data";
import { defaultCurrencies, readCurrencyDefinitions } from "../../domain/currency";
import type { MetaRecords } from "../../domain/meta-records";

export function readBookSettings(records: MetaRecords) {
  const currency = records.mainCurrency;
  return { mainCurrency: typeof currency === "string" && currency.trim() ? currency : "CNY" };
}

export function saveMainCurrency(app: Pick<LedgerData, "getMeta" | "updateMeta">, currency: string) {
  const currencies = readCurrencyDefinitions({ ...defaultCurrencies, ...app.getMeta("currency") });
  if (!Object.hasOwn(currencies, currency)) throw new Error("Choose an available currency.");
  return app.updateMeta("book", "mainCurrency", () => currency);
}
