import { create } from "zustand";
import type { RepositoryLog } from "@/domain/repository-log";

interface LogEntry extends RepositoryLog {
  id: number;
  time: string;
}

interface SyncLog {
  entries: LogEntry[];
  append: (entry: RepositoryLog) => void;
  clear: () => void;
}

let entryId = 0;

export const useSyncLog = create<SyncLog>((set) => ({
  entries: [],
  append: (entry) => set((state) => ({
    entries: [...state.entries, { id: ++entryId, time: new Date().toISOString(), ...entry }],
  })),
  clear: () => set({ entries: [] }),
}));
