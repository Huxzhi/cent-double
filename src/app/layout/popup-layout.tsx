import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { useStore } from "zustand";
import { ArrowLeft, X } from "lucide-react";
import { Dialog } from "../components/ui/dialog";
import { dialogs } from "../store/dialogs";
import type { DialogController, DialogDefinition, DialogEntry } from "../store/dialogs";
import { useLedger } from "../store/ledger";
import { useIntl } from "../locale";

const PopupContext = createContext<DialogEntry | null>(null);

// Descendant controls can open a child without forwarding the owning session through every form.
export function usePopup(): Pick<DialogController<never>, "open" | "cancel" | "isActive"> {
  const entry = useContext(PopupContext);
  if (!entry) throw new Error("usePopup must be used inside PopupHost.");
  const { id } = entry;
  return useMemo(() => ({
    open: <Params, Result,>(definition: DialogDefinition<Params, Result>, params: Params) => dialogs.open(definition, params, id),
    cancel: (reason) => dialogs.cancel(id, reason),
    isActive: () => dialogs.store.getState().stack.some((item) => item.id === id && item.phase === "open"),
  }), [id]);
}

export function PopupHost() {
  const stack = useStore(dialogs.store, (state) => state.stack);
  const { data: { name: book } } = useLedger();
  const previousBook = useRef(book);
  const lifecycle = useRef(0);
  const open = stack.length > 0;

  useLayoutEffect(() => {
    if (!open) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, [open]);

  useLayoutEffect(() => {
    if (previousBook.current !== book) {
      dialogs.cancelAll("book-changed");
      previousBook.current = book;
    }
  }, [book]);

  useEffect(() => {
    const generation = ++lifecycle.current;
    return () => {
      // React StrictMode replays effects without actually removing the host.
      queueMicrotask(() => { if (lifecycle.current === generation) dialogs.cancelAll("host-unmounted"); });
    };
  }, []);

  useEffect(() => {
    const session = crypto.randomUUID();
    let historyIds: string[] = [];
    let navigating = false;
    const desired = () => dialogs.store.getState().stack.filter((entry) => entry.phase === "open").map((entry) => entry.id);
    const read = (state: unknown): string[] => {
      if (!state || typeof state !== "object" || !("centDoublePopup" in state)) return [];
      const marker = state.centDoublePopup as { session?: unknown; ids?: unknown } | null;
      return marker?.session === session && Array.isArray(marker.ids) && marker.ids.every((id) => typeof id === "string") ? marker.ids : [];
    };
    function sync() {
      if (navigating) return;
      const ids = desired();
      let common = 0;
      while (common < ids.length && common < historyIds.length && ids[common] === historyIds[common]) common++;
      if (historyIds.length > common) {
        navigating = true;
        window.history.go(common - historyIds.length);
        return;
      }
      for (let length = common + 1; length <= ids.length; length++) {
        historyIds = ids.slice(0, length);
        window.history.pushState({ ...window.history.state, centDoublePopup: { session, ids: historyIds } }, "");
      }
    }
    function back(event: PopStateEvent) {
      historyIds = read(event.state);
      if (navigating) {
        navigating = false;
        sync();
        return;
      }
      const ids = desired();
      let common = 0;
      while (common < ids.length && common < historyIds.length && ids[common] === historyIds[common]) common++;
      if (common < ids.length) dialogs.cancel(ids[common], "back");
      sync();
    }
    const unsubscribe = dialogs.store.subscribe(sync);
    window.addEventListener("popstate", back);
    sync();
    return () => {
      unsubscribe();
      window.removeEventListener("popstate", back);
      if (!navigating && historyIds.length) window.history.go(-historyIds.length);
    };
  }, []);

  return stack.map((entry, index) => (
    <PopupContext.Provider key={entry.id} value={entry}>
      <Dialog id={entry.id} active={index === stack.length - 1} closing={entry.phase === "closing"}
        size={entry.size} onCancel={(reason) => { dialogs.cancel(entry.id, reason); }} onExit={() => dialogs.finish(entry.id)}>
        {entry.render()}
      </Dialog>
    </PopupContext.Provider>
  ));
}

interface Props {
  title?: string;
  accessibleTitle?: string;
  children: ReactNode;
  toolbar?: ReactNode;
  headerContent?: ReactNode;
  footer?: ReactNode;
  footerToolbar?: ReactNode;
  compact?: boolean;
  scrollKey?: string;
  closeDisabled?: boolean;
}

export function PopupLayout({ title, accessibleTitle, children, toolbar, headerContent, footer, footerToolbar, compact = false, scrollKey, closeDisabled = false }: Props) {
  const entry = useContext(PopupContext);
  if (!entry) throw new Error("PopupLayout must be rendered by PopupHost.");
  const { t } = useIntl();
  const content = useRef<HTMLDivElement>(null);
  const { id, parentId, size } = entry;

  useLayoutEffect(() => { dialogs.setDismissible(id, !closeDisabled); }, [id, closeDisabled]);
  useLayoutEffect(() => { content.current?.scrollTo(0, 0); }, [scrollKey]);

  return (
    <div className="ui-dialog-panel" data-popup-panel="" data-compact={compact || undefined}
      data-split-header={compact && !title && !!toolbar && !!headerContent || undefined}>
      <header className={`ui-dialog-header min-w-0 ${title || toolbar || headerContent ? `sm:px-6 sm:pt-6 ${compact ? "px-3 pt-3" : "px-5 pt-5"}` : ""}`}>
        <div className={title ? "flex min-w-0 items-center gap-3" : "contents"}>
          <button type="button" className={`button size-11 shrink-0 p-0 ${title ? "" : "ui-dialog-back"}`} disabled={closeDisabled}
            aria-label={t(parentId ? "back" : "close")} onClick={() => { dialogs.cancel(id, parentId ? "back" : "cancelled"); }}>
            {parentId ? <ArrowLeft size={20} aria-hidden="true" /> : size !== "large" ? <X size={18} aria-hidden="true" /> : <>
              <ArrowLeft size={20} className="lg:hidden" aria-hidden="true" />
              <X size={18} className="hidden lg:block" aria-hidden="true" />
            </>}
          </button>
          <h2 id={`${id}-title`} className={title ? "min-w-0 flex-1 text-xl font-semibold wrap-anywhere" : "sr-only"}>{title || accessibleTitle}</h2>
        </div>
        {toolbar && <div className={title ? "mt-2 sm:mt-3" : "min-h-11 pl-12"}>{toolbar}</div>}
        {headerContent && <div className={`ui-dialog-header-content ${title || toolbar ? "mt-2 sm:mt-3" : "pl-14"}`}>{headerContent}</div>}
      </header>
      <div ref={content} className={`ui-dialog-content ${compact ? "px-3 py-2 sm:px-6 sm:py-3" : "p-5 sm:p-6"}`}>{children}</div>
      {(footerToolbar || footer) && <footer className="ui-dialog-footer">
        {footerToolbar}
        {footer && <div className="ui-dialog-footer-content">{footer}</div>}
      </footer>}
    </div>
  );
}
