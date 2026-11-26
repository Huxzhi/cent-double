import type { LogLevel } from "../../domain/repository-log";

export type LogSync = (step: string, detail?: unknown, level?: LogLevel) => void;

export interface RemoteFile {
  name: string;
  etag: string | null;
  collection: boolean;
}

export interface SyncRemote {
  readonly directory: string;
  ensureBook(): Promise<RemoteFile[]>;
  list(): Promise<RemoteFile[]>;
  get(name: string): Promise<{ text: string; etag: string | null }>;
  /** null creates a file, a strong ETag conditions the PUT, and a verified hash allows a single-writer PUT. */
  put(name: string, text: string, base: string | null): Promise<void>;
}

export class RemoteRequestError extends Error {
  constructor(readonly status: number, action: string, file: string) {
    super(`${action} ${file}: HTTP ${status}`);
  }
}
