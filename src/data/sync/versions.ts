export class RemoteVersionChanged extends Error {}

export function sameTag(left: string, right: string) {
  return left.replace(/^W\//, "") === right.replace(/^W\//, "");
}

export async function hashVersion(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return `sha256:${Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

export function strongTag(tag: string | null): string | null {
  return tag && /^"[^"\r\n]*"$/.test(tag) ? tag : null;
}
