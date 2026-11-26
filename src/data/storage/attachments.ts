import { v7 } from "uuid";
import { imageMimeTypes } from "../../domain/attachment";
import type { Attachment } from "../../domain/attachment";
import type { TransactionAction } from "../../domain/transaction-action";

async function imageHash(blob: Blob) {
  if (!(imageMimeTypes as readonly string[]).includes(blob.type) || !blob.size) {
    throw new Error("Choose a non-empty JPEG, PNG, GIF or WebP image.");
  }
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const text = (start: number, end: number) => String.fromCharCode(...bytes.slice(start, end));
  const valid = blob.type === "image/png" ? [137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => bytes[i] === byte)
    : blob.type === "image/jpeg" ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    : blob.type === "image/gif" ? ["GIF87a", "GIF89a"].includes(text(0, 6))
    : text(0, 4) === "RIFF" && text(8, 12) === "WEBP";
  if (!valid) throw new Error("The file does not match its image type.");
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function prepareImageAttachments(files: readonly File[]): Promise<Attachment[]> {
  return Promise.all(files.map(async (file) => ({
    id: v7(), name: file.name, type: file.type, size: file.size, sha256: await imageHash(file), blob: file,
  })));
}

export async function validateNewAttachments(change: TransactionAction, attachments: readonly Attachment[]) {
  const ids = new Set<string>();
  for (const attachment of attachments) {
    if (!attachment.id || ids.has(attachment.id) || change.action !== "set" || !change.payload.attachmentIds.includes(attachment.id)) {
      throw new Error("New attachments must have unique ids referenced by the saved transaction.");
    }
    if (!attachment.name || attachment.type !== attachment.blob.type || attachment.size !== attachment.blob.size
      || attachment.sha256 !== await imageHash(attachment.blob)) {
      throw new Error("Attachment metadata or image checksum does not match.");
    }
    ids.add(attachment.id);
  }
}
