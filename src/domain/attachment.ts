export const imageMimeTypes = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;

/** Original image stored in the owning ledger. Transactions only contain its id. */
export interface Attachment {
  readonly id: string;
  readonly name: string;
  readonly type: string;
  readonly size: number;
  readonly sha256: string;
  readonly blob: Blob;
}
