import { defaultCurrencies, readCurrencyDefinitions } from "../../domain/currency";
import type { CurrencyFile } from "../../domain/currency";
import type { MetaRow } from "./store";

export function currenciesFrom(meta: readonly MetaRow[]): CurrencyFile {
  const persisted = meta.filter(({ type }) => type === "currency");
  const currencyRows = Object.fromEntries(persisted.map(({ key, value }) => [key, value]));
  return readCurrencyDefinitions({ ...defaultCurrencies, ...currencyRows });
}
