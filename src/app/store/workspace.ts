import { create } from "zustand";

type WorkspacePage = "ledger" | "analysis";

interface Workspace {
  page: WorkspacePage;
  accountKey?: string;
  hasOpenedAnalysis: boolean;
  navigationVersion: number;
  feedback?: string;
  selectPage: (page: WorkspacePage) => void;
  viewAccount: (accountKey: string) => void;
  clearAccount: () => void;
  notify: (feedback?: string) => void;
  resetBook: () => void;
}

// Navigation and transient feedback are shared by the actual action controls, not persisted preferences.
export const useWorkspace = create<Workspace>((set) => ({
  page: "ledger",
  hasOpenedAnalysis: false,
  navigationVersion: 0,
  selectPage: (page) => set((state) => ({
    page, hasOpenedAnalysis: state.hasOpenedAnalysis || page === "analysis", navigationVersion: state.navigationVersion + 1,
  })),
  viewAccount: (accountKey) => set((state) => ({ page: "ledger", accountKey, feedback: undefined, navigationVersion: state.navigationVersion + 1 })),
  clearAccount: () => set((state) => ({ accountKey: undefined, navigationVersion: state.navigationVersion + 1 })),
  notify: (feedback) => set({ feedback }),
  resetBook: () => set((state) => ({ accountKey: undefined, feedback: undefined, navigationVersion: state.navigationVersion + 1 })),
}));
