import { createElement } from "react";
import type { ComponentType, ReactNode } from "react";
import { createStore } from "zustand/vanilla";
import type { DialogSize } from "../components/ui/dialog";

export type CancelReason = "cancelled" | "escape" | "backdrop" | "back" | "parent-closed" | "book-changed" | "host-unmounted" | "navigation";
export type DialogResult<Value> = { status: "confirmed"; value: Value } | { status: "cancelled"; reason: CancelReason };

export interface DialogController<Value> {
  resolve: (value: Value) => void;
  cancel: (reason?: CancelReason) => boolean;
  open: <Params, Result>(definition: DialogDefinition<Params, Result>, params: Params) => Promise<DialogResult<Result>>;
  isActive: () => boolean;
}

export interface DialogProps<Params, Result = void> {
  params: Params;
  dialog: DialogController<Result>;
}

export interface DialogDefinition<Params, Result> {
  component: ComponentType<DialogProps<Params, Result>>;
  size: DialogSize;
}

export function defineDialog<Params, Result = void>(definition: {
  component: ComponentType<DialogProps<Params, Result>>;
  size?: DialogSize;
}): DialogDefinition<Params, Result> {
  return { ...definition, size: definition.size ?? "large" };
}

export interface DialogEntry {
  id: string;
  parentId?: string;
  size: DialogSize;
  phase: "open" | "closing";
  dismissible: boolean;
  render: () => ReactNode;
}

// The stack is transient UI state. Resolvers stay private and never enter preferences or ledger data.
export function createDialogs() {
  const store = createStore<{ stack: readonly DialogEntry[] }>(() => ({ stack: [] }));
  const pending = new Map<string, {
    complete: () => void;
    cancel: (reason: CancelReason) => void;
  }>();
  let sequence = 0;

  function subtree(id: string) {
    const ids = new Set([id]);
    return store.getState().stack.filter((entry) => {
      if (entry.parentId && ids.has(entry.parentId)) ids.add(entry.id);
      return ids.has(entry.id);
    });
  }

  function close(id: string) {
    const ids = new Set(subtree(id).map((entry) => entry.id));
    for (const child of ids) if (child !== id) pending.get(child)?.cancel("parent-closed");
    store.setState(({ stack }) => ({ stack: stack.map((entry) => ids.has(entry.id) ? { ...entry, phase: "closing" } : entry) }));
  }

  function cancel(id: string, reason: CancelReason = "cancelled") {
    const entries = subtree(id);
    if (!entries.length || entries[0].phase !== "open" || entries.some((entry) => !entry.dismissible)) return false;
    pending.get(id)?.cancel(reason);
    close(id);
    return true;
  }

  function finish(id: string) {
    const entry = store.getState().stack.find((item) => item.id === id);
    if (entry?.phase !== "closing") return;
    const entries = subtree(id);
    const ids = new Set(entries.map((item) => item.id));
    store.setState(({ stack }) => ({ stack: stack.filter((item) => !ids.has(item.id)) }));
    for (const item of [...entries].reverse()) {
      pending.get(item.id)?.complete();
      pending.delete(item.id);
    }
  }

  function open<Params, Result>(definition: DialogDefinition<Params, Result>, params: Params, parentId?: string): Promise<DialogResult<Result>> {
    if (parentId && !store.getState().stack.some((entry) => entry.id === parentId && entry.phase === "open")) {
      return Promise.resolve({ status: "cancelled", reason: "parent-closed" });
    }
    const id = `popup-${++sequence}`;
    return new Promise((resolve) => {
      let result: DialogResult<Result> = { status: "cancelled", reason: "cancelled" };
      const dialog: DialogController<Result> = {
        resolve(value) {
          if (!dialog.isActive()) return;
          result = { status: "confirmed", value };
          close(id);
        },
        cancel: (reason) => cancel(id, reason),
        open: (child, input) => open(child, input, id),
        isActive: () => store.getState().stack.some((entry) => entry.id === id && entry.phase === "open"),
      };
      pending.set(id, { complete: () => resolve(result), cancel: (reason) => { result = { status: "cancelled", reason }; } });
      store.setState(({ stack }) => ({ stack: [...stack, {
        id, parentId, phase: "open", dismissible: true, size: definition.size,
        render: () => createElement(definition.component, { params, dialog }),
      }] }));
    });
  }

  return {
    store, open, cancel, finish,
    setDismissible(id: string, dismissible: boolean) {
      const entry = store.getState().stack.find((item) => item.id === id);
      if (!entry || entry.dismissible === dismissible) return;
      store.setState(({ stack }) => ({ stack: stack.map((item) => item.id === id ? { ...item, dismissible } : item) }));
    },
    cancelAll(reason: CancelReason) {
      const entries = store.getState().stack;
      store.setState({ stack: [] });
      for (const entry of [...entries].reverse()) {
        pending.get(entry.id)?.cancel(reason);
        pending.get(entry.id)?.complete();
        pending.delete(entry.id);
      }
    },
  };
}

export const dialogs = createDialogs();
