import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { nitro } from "nitro/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  server: {
    port: 8080,
  },
  resolve: {
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime"],
  },
  plugins: [
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tailwindcss(),
    // Keep the custom SSR entry (src/server.ts) that wraps errors in a friendly page.
    tanstackStart({ server: { entry: "server" } }),
    // Nitro handles the production server build; "vercel" emits Vercel's
    // Build Output API format (.vercel/output) so the app runs on Vercel Functions.
    nitro({ preset: "vercel" }),
    viteReact(),
    VitePWA({
      registerType: "autoUpdate",
      // No index.html in TanStack Start — the manifest link and SW
      // registration live in src/routes/__root.tsx instead, and the manifest
      // itself is a static file (public/manifest.webmanifest) so it is served
      // the same way in dev and production.
      injectRegister: false,
      manifest: false,
      workbox: {
        // Nitro's vercel preset emits the deployed static files here, not in dist/;
        // scripts/postbuild-pwa.mjs copies the generated sw.js next to them.
        globDirectory: ".vercel/output/static",
        globPatterns: ["**/*.{js,css,ico,svg,woff2}", "pwa-*.png", "apple-touch-icon.png"],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        // Never intercept Supabase API/auth/realtime traffic
        navigateFallback: null,
      },
      devOptions: {
        // Serve the manifest in dev so Chrome's install prompt can be tested
        enabled: true,
      },
    }),
  ],
});
