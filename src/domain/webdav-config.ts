import { z } from "zod";
import { validateBookName } from "./book-name";

export const davConfigSchema = z.object({
  root: z.string(),
  username: z.string(),
  password: z.string(),
  relay: z.boolean(),
});
export type DavConfig = z.infer<typeof davConfigSchema>;

export function webDavLocation(input: string, name: string) {
  const url = new URL(input.trim());
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error("Enter an HTTP(S) collection address without credentials, query or fragment.");
  }
  if (!url.pathname.endsWith("/")) url.pathname += "/";
  const root = url.toString();
  const directory = new URL(`${encodeURIComponent(validateBookName(name))}/`, root).href;
  return { root, directory };
}
