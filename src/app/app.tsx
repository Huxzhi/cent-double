import { lazy, Suspense, useEffect, useLayoutEffect, useRef } from "react";
import { useIntl } from "@/app/locale";
import { useLedger, useTransactionPages } from "@/app/store/ledger";
import { WorkspaceLayout } from "./layout/workspace-layout";
import { WorkspaceNavigation } from "./layout/workspace-navigation";
import { LedgerPage } from "./pages/ledger-page";

import { PopupHost } from "./layout/popup-layout";
import { useWorkspace } from "./store/workspace";

const AnalysisPage = lazy(async () => ({ default: (await import("./pages/analysis-page")).AnalysisPage }));

export function AppView() {
  const { locale, t } = useIntl();
  const { data } = useLedger();
  const book = data.name;
  const main = useRef<HTMLElement>(null);
  const ledgerScroll = useRef<HTMLElement>(null);
  const page = useWorkspace((state) => state.page);
  const accountKey = useWorkspace((state) => state.accountKey);
  const hasOpenedAnalysis = useWorkspace((state) => state.hasOpenedAnalysis);
  const navigationVersion = useWorkspace((state) => state.navigationVersion);
  const feedback = useWorkspace((state) => state.feedback);
  const busy = data.operation !== null;
  const ready = data.status === "ready";
  const isLedger = page === "ledger";
  const timeline = useTransactionPages(accountKey, isLedger);
  const title = t(isLedger ? "ledgerPage" : "analysisPage");

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = `Cent Double · ${title}`;
  }, [locale, title]);

  useLayoutEffect(() => {
    main.current?.scrollTo(0, 0);
    if (isLedger) ledgerScroll.current?.scrollTo(0, 0);
  }, [isLedger, accountKey, book, navigationVersion]);

  useLayoutEffect(() => { useWorkspace.getState().resetBook(); }, [book]);

  return (
    <>
      <WorkspaceLayout
        mainRef={main}
        contained={isLedger}
        navigation={<WorkspaceNavigation />}
      >
        {data.error && <p role="alert" className="mb-4 break-words text-sm text-danger">{data.error}</p>}
        {feedback && <p role="status" className="mb-4 break-words text-sm text-accent">{feedback}</p>}
        {isLedger && (
          <LedgerPage
            book={book}
            ledger={data.view}
            timeline={timeline}
            accountKey={accountKey}
            scrollRef={ledgerScroll}
          />
        )}
        {hasOpenedAnalysis && (
          <div hidden={isLedger}>
            <Suspense fallback={<p className="caption" role="status">{t("loadingAnalysis")}</p>}>
              <AnalysisPage key={book} enabled={!isLedger} ready={ready} busy={busy} />
            </Suspense>
          </div>
        )}
      </WorkspaceLayout>
      <PopupHost />
    </>
  );
}
