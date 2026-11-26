/** 写入基线是 ETag、内容哈希，或表示新文件的 null。 */
export type EventSyncState = { readonly file: string } & (
  | { readonly version: string; readonly length: number; readonly uploadBaseVersion?: string | null }
  | { readonly version: null; readonly length: 0; readonly uploadBaseVersion: string | null }
);

export interface MetaSyncState {
  readonly file: `meta-${string}`;
  readonly version: string;
}

export type SyncState = EventSyncState | MetaSyncState;
