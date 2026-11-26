import type { RemoteEvent } from "../ledger/remote-event";

export type EventRecord = RemoteEvent & (
  | { readonly status: "pending"; readonly index: null }
  | { readonly status: "uploading"; readonly index: number } // Reserved position
  | { readonly status: "uploaded"; readonly index: number } // Confirmed global index
);
