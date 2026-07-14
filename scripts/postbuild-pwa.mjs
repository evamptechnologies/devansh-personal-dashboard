// vite-plugin-pwa writes the generated service worker to dist/, but the
// Nitro "vercel" preset deploys .vercel/output/static. Copy the SW files over
// so /sw.js is served in production.
import { copyFileSync, readdirSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const from = "dist";
const to = ".vercel/output/static";

if (!existsSync(from)) {
  console.error(`[postbuild-pwa] ${from}/ not found — did the build run?`);
  process.exit(1);
}
mkdirSync(to, { recursive: true });

const files = readdirSync(from).filter(
  (f) => f === "sw.js" || f === "sw.js.map" || f.startsWith("workbox-"),
);
for (const f of files) {
  copyFileSync(join(from, f), join(to, f));
  console.log(`[postbuild-pwa] copied ${f} -> ${to}/`);
}
if (!files.includes("sw.js")) {
  console.error("[postbuild-pwa] sw.js was not generated!");
  process.exit(1);
}
