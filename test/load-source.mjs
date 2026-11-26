import { after } from "node:test";
import { createServer } from "vite";

// Use the existing TypeScript transform without starting the app or its WebDAV relay.
export async function loadSource(...paths) {
  const server = await createServer({
    configFile: false,
    appType: "custom",
    cacheDir: "node_modules/.vite-test",
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, watch: null, ws: false },
  });
  after(() => server.close());
  return Promise.all(paths.map((path) => server.ssrLoadModule(path)));
}
