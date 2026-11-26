import { Buffer } from "node:buffer";
import type { Connect, Plugin } from "vite";

const davMethods = new Set(["PROPFIND", "MKCOL", "GET", "PUT"]);
const maxBody = 16 * 1024 * 1024;

export function localDavRelay(): Plugin {
  const middleware: Connect.NextHandleFunction = (request, response, next) => {
    if (request.url !== "/__webdav") {
      next();
      return;
    }

    async function forward() {
      const host = request.headers.host ?? "";
      const origin = request.headers.origin;
      if (request.method !== "POST" || !/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(host) || origin !== `http://${host}`) {
        response.writeHead(403).end("The development relay accepts same-origin loopback requests only.");
        return;
      }

      const chunks: Uint8Array[] = [];
      let size = 0;
      for await (const chunk of request) {
        size += chunk.length;
        if (size > maxBody) {
          response.writeHead(413).end("WebDAV request too large");
          return;
        }
        chunks.push(chunk);
      }

      const { url, method, headers, body } = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      const target = new URL(url);
      if (!davMethods.has(method) || !["https:", "http:"].includes(target.protocol) || target.username || target.password || target.search || target.hash) {
        response.writeHead(400).end("Invalid WebDAV relay request");
        return;
      }

      const forwarded = new Headers();
      for (const key of ["Content-Type", "Depth", "If-Match", "If-None-Match"]) {
        if (typeof headers?.[key] === "string") forwarded.set(key, headers[key]);
      }
      if (request.headers.authorization) forwarded.set("Authorization", request.headers.authorization);

      const result = await fetch(target, {
        method,
        headers: forwarded,
        body: typeof body === "string" ? body : undefined,
        redirect: "manual",
        signal: AbortSignal.timeout(25_000),
      });
      response.setHeader("Content-Type", "text/plain; charset=utf-8");
      response.setHeader("Cache-Control", "no-store");
      const tag = result.headers.get("ETag");
      if (tag) response.setHeader("ETag", tag);
      const responseBody = Buffer.from(await result.arrayBuffer());
      response.writeHead(result.status).end(responseBody);
    }

    void forward().catch((error: unknown) => {
      if (response.headersSent) {
        response.end();
        return;
      }
      const code = error instanceof Error && error.cause && typeof error.cause === "object" && "code" in error.cause
        ? String(error.cause.code)
        : error instanceof Error ? error.name : "Unknown";
      response.writeHead(502, { "Content-Type": "text/plain; charset=utf-8" }).end(`WebDAV relay error (${code})`);
    });
  };

  return {
    name: "local-webdav-relay",
    configureServer: (server) => { server.middlewares.use(middleware); },
    configurePreviewServer: (server) => { server.middlewares.use(middleware); },
  };
}
