import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { fileURLToPath } from "node:url";

export default defineConfig({
  base: "/raju-rani/royal/",
  resolve: { alias: { "@rrm/engine": fileURLToPath(new URL("../../packages/engine/src/index.ts", import.meta.url)) } },
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/icon.svg"],
      manifest: {
        name: "Raju Rani Mantri – The Royal Game",
        short_name: "RRM",
        description: "Enter the Kingdom. Hide Your Identity. Rule the Game.",
        theme_color: "#5c0f1d",
        background_color: "#1d0610",
        display: "standalone",
        orientation: "portrait",
        start_url: ".",
        scope: ".",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: { globPatterns: ["**/*.{js,css,html,svg,png,woff2,mp3}"], maximumFileSizeToCacheInBytes: 4 * 1024 * 1024 },
    }),
  ],
});
