import { davConfigSchema, webDavLocation } from "../../domain/webdav-config";
import type { DavConfig } from "../../domain/webdav-config";
import { isLedgerFile } from "./layout";
import type { LogSync, RemoteFile, SyncRemote } from "./remote";
import { RemoteRequestError } from "./remote";
import { strongTag } from "./versions";

const DAV = "DAV:";
const listingRequest = '<?xml version="1.0" encoding="utf-8"?><D:propfind xmlns:D="DAV:"><D:prop><D:getetag/><D:resourcetype/></D:prop></D:propfind>';

export function createDav(input: DavConfig, book: string, log: LogSync) {
  const config = davConfigSchema.parse(input);
  const { root, directory } = webDavLocation(config.root, book);
  const token = config.username || config.password
    ? btoa(Array.from(new TextEncoder().encode(`${config.username}:${config.password}`), (byte) => String.fromCharCode(byte)).join(""))
    : "";
  const auth = token ? `Basic ${token}` : "";
  const safeBody = (text: string) => (token ? text.replaceAll(token, "[redacted]") : text)
    .replace(/((?:\?|&(?:amp;)?)(?:sign|token|access_token|signature|x-amz-signature)=)[^&\s"'<>]+/gi, "$1[redacted]");

  async function request(method: string, url: string, headers: Record<string, string> = {}, body?: string) {
    log(`HTTP → ${method}`, { url, headers, body: body ? safeBody(body) : undefined, relay: config.relay });
    const requestHeaders = auth ? { ...headers, Authorization: auth } : headers;
    let response: Response;
    try {
      response = await fetch(config.relay ? "/__webdav" : url, config.relay ? {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(auth ? { Authorization: auth } : {}) },
        body: JSON.stringify({ url, method, headers, body }),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(30_000),
      } : {
        method,
        headers: requestHeaders,
        body,
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
        signal: AbortSignal.timeout(30_000),
      });
    } catch (error) {
      log("HTTP transport failure", { method, url, error: String(error) }, "error");
      throw new Error("WebDAV connection failed. Check the URL, certificates, network and CORS settings.", { cause: error });
    }

    const text = await response.text();
    const etag = response.headers.get("ETag");
    log(`HTTP ← ${response.status}`, { method, url, etag, body: safeBody(text) }, response.ok ? "success" : "warn");
    if (!response.ok) throw new RemoteRequestError(response.status, method, new URL(url).pathname);
    return { text, etag, status: response.status };
  }

  async function list(url = directory): Promise<RemoteFile[]> {
    const { text, status } = await request("PROPFIND", url, { Depth: "1", "Content-Type": "application/xml; charset=utf-8" }, listingRequest);
    const xml = new DOMParser().parseFromString(text, "application/xml");
    if (status !== 207 || xml.getElementsByTagName("parsererror").length || xml.documentElement.namespaceURI !== DAV
      || xml.documentElement.localName !== "multistatus") {
      throw new Error("WebDAV did not return a valid 207 Multi-Status directory listing.");
    }
    const parent = decodeURIComponent(new URL(url).pathname).replace(/\/+$/, "") + "/";
    const files: RemoteFile[] = [];
    let hasParent = false;
    for (const item of xml.getElementsByTagNameNS(DAV, "response")) {
      const href = item.getElementsByTagNameNS(DAV, "href")[0]?.textContent?.trim();
      if (!href) continue;
      const path = decodeURIComponent(new URL(href, url).pathname);
      if (path !== parent.slice(0, -1) && !path.startsWith(parent)) continue;
      const name = path.slice(parent.length).replace(/\/+$/, "");
      if (name.includes("/")) continue;
      const props = Array.from(item.getElementsByTagNameNS(DAV, "propstat"))
        .filter((prop) => /\s2\d\d(?:\s|$)/.test(prop.getElementsByTagNameNS(DAV, "status")[0]?.textContent ?? ""));
      if (!name) {
        hasParent = props.length > 0;
        continue;
      }
      if (!props.length && isLedgerFile(name)) throw new Error(`Incomplete WebDAV properties for ${name}.`);
      if (!props.length) continue;
      const etag = props.map((prop) => prop.getElementsByTagNameNS(DAV, "getetag")[0]?.textContent?.trim()).find(Boolean) ?? null;
      const collection = path.endsWith("/") || props.some((prop) => prop.getElementsByTagNameNS(DAV, "collection").length > 0);
      files.push({ name, etag, collection });
    }
    if (!hasParent) throw new Error("WebDAV directory listing did not include the requested collection.");
    log("WebDAV directory entries", { url, files });
    return files;
  }

  const remote = {
    root,
    directory,
    list,
    test: () => list(root),
    async ensureBook() {
      try {
        return await list();
      } catch (error) {
        if (!(error instanceof RemoteRequestError) || error.status !== 404) throw error;
        log("Create ledger directory", { directory });
        try {
          await request("MKCOL", directory);
        } catch (creationError) {
          if (!(creationError instanceof RemoteRequestError) || creationError.status !== 405) throw creationError;
        }
        return list();
      }
    },
    get: (name: string) => request("GET", new URL(encodeURIComponent(name), directory).href),
    put: async (name: string, text: string, base: string | null) => {
      const headers: Record<string, string> = { "Content-Type": "application/json; charset=utf-8" };
      const tag = strongTag(base);
      if (base === null) headers["If-None-Match"] = "*";
      else if (tag) headers["If-Match"] = tag;
      await request("PUT", new URL(encodeURIComponent(name), directory).href, headers, text);
    },
  };
  return remote satisfies SyncRemote;
}
