import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { DavConfig } from "@/domain/webdav-config";
import { ledgerWidgetPreference, widgetsForBook } from "./ledger-widgets";
import type { LedgerWidgetPreference, LedgerWidgetPreferences } from "./ledger-widgets";
import { approvedWidgetGrants, readWidgetScript, widgetScriptGrantKey } from "./widget-script";
import type { WidgetApprovalGrant, WidgetScriptApproval } from "./widget-script";

export type Language = "zh-CN" | "en";

interface Preference {
  language: Language;
  book: string;
  roots: Record<string, string>;
  syncCredentials: Record<string, Pick<DavConfig, "username" | "password">>;
  ledgerWidgets: LedgerWidgetPreferences;
  ledgerShowMainCurrency: Record<string, boolean>;
  widgetScriptGrants: Record<string, WidgetScriptApproval>;
  setLanguage: (language: Language) => void;
  setBook: (book: string) => void;
  setRoot: (book: string, root: string) => void;
  setSyncCredentials: (book: string, changes: Partial<Pick<DavConfig, "username" | "password">>) => void;
  setLedgerShowMainCurrency: (book: string, show: boolean) => void;
  saveLedgerWidget: (book: string, item: LedgerWidgetPreference) => void;
  removeLedgerWidget: (book: string, id: string) => void;
  setWidgetScriptGrant: (book: string, widgetKey: string, script: string, grant: WidgetApprovalGrant, approved: boolean) => void;
}

export const usePreference = create<Preference>()(persist(
  (set) => ({
    language: "zh-CN",
    book: "同步测试",
    roots: {},
    syncCredentials: {},
    ledgerWidgets: {},
    ledgerShowMainCurrency: {},
    widgetScriptGrants: {},
    setLanguage: (language) => set({ language }),
    setBook: (book) => set({ book }),
    setRoot: (book, root) => set((state) => ({ roots: { ...state.roots, [book]: root } })),
    setSyncCredentials: (book, changes) => set(({ syncCredentials }) => {
      const previous = Object.hasOwn(syncCredentials, book) ? syncCredentials[book] : undefined;
      return { syncCredentials: { ...syncCredentials, [book]: {
        username: previous?.username ?? "",
        password: previous?.password ?? "",
        ...changes,
      } } };
    }),
    setLedgerShowMainCurrency: (book, show) => set((state) => ({
      ledgerShowMainCurrency: { ...state.ledgerShowMainCurrency, [book]: show },
    })),
    saveLedgerWidget(book, item) {
      const entry = ledgerWidgetPreference.parse(item);
      set(({ ledgerWidgets }) => {
        const current = widgetsForBook(ledgerWidgets, book);
        const next = current.some(({ id }) => id === entry.id)
          ? current.map((previous) => previous.id === entry.id ? entry : previous)
          : [...current, entry];
        return { ledgerWidgets: { ...ledgerWidgets, [book]: next } };
      });
    },
    removeLedgerWidget: (book, removedId) => set(({ ledgerWidgets }) => ({
      ledgerWidgets: { ...ledgerWidgets, [book]: widgetsForBook(ledgerWidgets, book).filter(({ id }) => id !== removedId) },
    })),
    setWidgetScriptGrant(book, widgetKey, script, grant, approved) {
      const requested = readWidgetScript(script)?.grants;
      if (!requested?.includes(grant)) return;
      const key = widgetScriptGrantKey(book, widgetKey);
      set(({ widgetScriptGrants }) => {
        const current = approvedWidgetGrants(widgetScriptGrants[key], script, requested);
        const grants = requested.filter((item) => item === grant ? approved : current.includes(item));
        const next = { ...widgetScriptGrants };
        if (grants.length) next[key] = { script, grants };
        else delete next[key];
        return { widgetScriptGrants: next };
      });
    },
  }),
  {
    name: "cent-double:preferences",
    partialize: ({ language, book, roots, syncCredentials, ledgerWidgets, ledgerShowMainCurrency, widgetScriptGrants }) =>
      ({ language, book, roots, syncCredentials, ledgerWidgets, ledgerShowMainCurrency, widgetScriptGrants }),
  },
));
