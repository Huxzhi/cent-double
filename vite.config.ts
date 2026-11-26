import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import lucideIconImports from "lucide-react/dynamicIconImports.js";
import { localDavRelay } from "./dev/webdav-relay";

export default defineConfig({
  define: { __LUCIDE_ICON_IDS__: JSON.stringify(Object.keys(lucideIconImports)) },
  plugins: [
    react(),
    tailwindcss(),
    localDavRelay(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: "script",
      manifest: {
        name: "Cent Double",
        short_name: "Cent Double",
        lang: "zh-CN",
        display: "standalone",
        theme_color: "#f2f5f3",
        background_color: "#f2f5f3",
        icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html}"],
        navigateFallbackDenylist: [/^\/__webdav/],
        clientsClaim: true,
        skipWaiting: true,
      },
    }),
  ],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { host: "127.0.0.1", strictPort: true },
  preview: { host: "127.0.0.1", strictPort: true },
});
