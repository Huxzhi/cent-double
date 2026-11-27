import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import lucideIconImports from "lucide-react/dynamicIconImports.js";

export default defineConfig({
  define: { __LUCIDE_ICON_IDS__: JSON.stringify(Object.keys(lucideIconImports)) },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      registerType: "prompt",
      injectRegister: "script",
      devOptions: { enabled: true, type: "module" },
      manifest: {
        id: "/",
        name: "Cent Double",
        short_name: "Cent Double",
        lang: "zh-CN",
        display: "standalone",
        theme_color: "#f2f5f3",
        background_color: "#f2f5f3",
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
        ],
      },
    }),
  ],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { host: "127.0.0.1", strictPort: true },
  preview: { host: "127.0.0.1", strictPort: true },
});
