import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/app";
import { mountLedgerSource } from "./data";
import { LedgerProvider } from "./app/store/ledger";
import { usePreference } from "./app/store/preference";
import "./app/style.css";

const { book, setBook } = usePreference.getState();
const ledgerSource = mountLedgerSource(window, book);

function selectBook(name: string) {
  ledgerSource.selectBook(name);
  setBook(name);
}

const root = createRoot(document.getElementById("root")!);
root.render(
  <StrictMode>
    <LedgerProvider source={ledgerSource} selectBook={selectBook}>
      <App />
    </LedgerProvider>
  </StrictMode>,
);

import.meta.hot?.dispose(() => {
  root.unmount();
  ledgerSource.close();
});
