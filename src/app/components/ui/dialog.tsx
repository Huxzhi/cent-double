import { useEffect, useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";
import "./dialog.css";

export type DialogSize = "large" | "medium" | "small";

interface Props {
  id: string;
  active: boolean;
  closing: boolean;
  size: DialogSize;
  children: ReactNode;
  onCancel: (reason: "escape" | "backdrop") => void;
  onExit: () => void;
}

export function Dialog({ id, active, closing, size, children, onCancel, onExit }: Props) {
  const element = useRef<HTMLDialogElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  const outside = useRef(false);
  const exit = useRef(onExit);
  exit.current = onExit;

  useLayoutEffect(() => {
    const root = element.current;
    if (!root) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    root.showModal();
    return () => {
      root.close();
      queueMicrotask(() => {
        const top = [...document.querySelectorAll("dialog[open]")].at(-1);
        if (previous?.isConnected && !previous.closest("[inert]") && (!top || top.contains(previous))) previous.focus({ preventScroll: true });
      });
    };
  }, []);

  useLayoutEffect(() => {
    if (!active || closing) return;
    const root = element.current;
    const focus = lastFocus.current?.isConnected ? lastFocus.current
      : root?.querySelector<HTMLElement>("[autofocus]:not(:disabled)")
        ?? root?.querySelector<HTMLElement>("input:not(:disabled), button:not(:disabled), [tabindex='0']");
    (focus ?? root)?.focus({ preventScroll: true });
  }, [active, closing]);

  useEffect(() => {
    if (!closing) return;
    const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 220;
    const timer = window.setTimeout(() => exit.current(), duration);
    return () => window.clearTimeout(timer);
  }, [closing]);

  return (
    <dialog ref={element} className="ui-dialog" closedby="none" data-popup-id={id} data-active={active || undefined}
      data-closing={closing || undefined} data-size={size} inert={!active || closing}
      aria-hidden={!active || undefined} aria-labelledby={`${id}-title`} tabIndex={-1}
      onFocusCapture={(event) => { if (event.target instanceof HTMLElement) lastFocus.current = event.target; }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        event.preventDefault();
        event.stopPropagation();
        if (active && !closing && !event.repeat) onCancel("escape");
      }}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (active && !closing) onCancel("escape");
      }}
      onPointerDown={(event) => { outside.current = event.target === event.currentTarget; }}
      onClick={(event) => {
        if (active && !closing && outside.current && event.target === event.currentTarget) onCancel("backdrop");
        outside.current = false;
      }}
      onAnimationEnd={(event) => {
        if (closing && event.target instanceof HTMLElement && event.target.dataset.popupPanel !== undefined) exit.current();
      }}>
      {children}
    </dialog>
  );
}
