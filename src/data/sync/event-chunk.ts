import type { Events } from "../ledger/remote-event";

/** events-<start> 文件中 entries[i] 的全局下标为 start + i。 */
export interface EventChunk {
  readonly start: number;
  readonly entries: Events;
}

