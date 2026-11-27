import { useState } from "react";
import type { FormEvent } from "react";
import { BookOpen } from "lucide-react";
import { validateBookName } from "@/domain/book-name";
import { useIntl } from "@/app/locale";
import { usePreference } from "@/app/store/preference";
import { useBookMeta, useLedger } from "@/app/store/ledger";
import { saveMainCurrency } from "@/app/store/book-settings";

export function BookSettings() {
  const { locale, t } = useIntl();
  const chooseLanguage = usePreference((state) => state.setLanguage);
  const chooseBook = usePreference((state) => state.setBook);
  const { data, app } = useLedger();
  const book = data.name;
  const busy = data.operation !== null;
  const { mainCurrency } = useBookMeta("book");
  const currencies = useBookMeta("currency");
  const [savingCurrency, setSavingCurrency] = useState(false);
  const [bookField, setBookField] = useState(book);
  const [error, setError] = useState("");

  async function changeMainCurrency(currency: string) {
    setSavingCurrency(true);
    setError("");
    try {
      await saveMainCurrency(app.meta, currency);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setSavingCurrency(false);
    }
  }

  function switchBook(event: FormEvent) {
    event.preventDefault();
    try {
      const name = validateBookName(bookField);
      setBookField(name);
      chooseBook(name);
      setError("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    }
  }

  return (
    <section className="panel" aria-labelledby="book-settings-title">
      <div className="flex items-center gap-2.5 border-b border-line px-4 py-4 sm:px-5">
        <BookOpen size={18} className="text-accent" aria-hidden="true" />
        <h2 id="book-settings-title" className="font-semibold">{t("ledger")}</h2>
      </div>
      <div className="grid gap-4 p-4 sm:p-5">
        <form className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-2" onSubmit={switchBook}>
          <label className="field">
            {t("ledger")}
            <input className="control" value={bookField} onChange={(event) => setBookField(event.target.value)} required disabled={busy || savingCurrency} />
          </label>
          <button className="button" disabled={busy || savingCurrency || bookField.trim() === book} type="submit">
            {t("switchLedger")}
          </button>
        </form>
        <label className="field">
          {t("mainCurrency")}
          <select className="control" value={mainCurrency} disabled={busy || savingCurrency || data.status !== "ready"}
            onChange={(event) => { void changeMainCurrency(event.target.value); }}>
            {!Object.hasOwn(currencies, mainCurrency) && <option value={mainCurrency} disabled>{mainCurrency}</option>}
            {Object.entries(currencies).map(([key, { name }]) => <option key={key} value={key}>{key} · {name}</option>)}
          </select>
        </label>
        {error && <p role="alert" className="break-words text-sm text-danger">{error}</p>}
        <label className="field">
          {t("language")}
          <select className="control" value={locale} onChange={(event) => chooseLanguage(event.target.value === "en" ? "en" : "zh-CN")}>
            <option value="zh-CN">中文</option>
            <option value="en">English</option>
          </select>
        </label>
      </div>
    </section>
  );
}
