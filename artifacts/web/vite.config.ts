import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { config as loadEnv } from "dotenv";
import { fileURLToPath } from "url";
import { fontPreload, fontPreloadDev } from "./vite-plugin-font-preload";

const __viteDir = path.dirname(fileURLToPath(import.meta.url));
loadEnv({ path: path.resolve(__viteDir, "../../.env") });

if (!process.env.VITE_SITE_URL) {
  process.env.VITE_SITE_URL = "https://openslatevfx.com";
}

const rawPort = process.env.PORT;
const port = rawPort ? Number(rawPort) : 5173;

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const basePath = process.env.BASE_PATH ?? "/";
const isProd = process.env.NODE_ENV === "production";

/* ── Sentry Vite Plugin ───────────────────────────────────────────────────────
   Uploads source maps to Sentry at build time so stack traces in the Sentry
   dashboard show your original TypeScript source instead of minified bundle
   code.

   Requires SENTRY_AUTH_TOKEN in the Vercel build environment. Without it the
   plugin is skipped silently — no build error.
────────────────────────────────────────────────────────────────────────────── */
const sentryPlugin = isProd && process.env.SENTRY_AUTH_TOKEN
  ? await import("@sentry/vite-plugin").then(({ sentryVitePlugin }) =>
      sentryVitePlugin({
        authToken: process.env.SENTRY_AUTH_TOKEN,
        org: process.env.SENTRY_ORG ?? "openslatevfx",
        project: process.env.SENTRY_PROJECT ?? "openslatevfx-frontend",
        release: {
          name: process.env.VITE_SENTRY_RELEASE,
          inject: true,
          create: true,
          finalize: true,
        },
        sourcemaps: {
          filesToDeleteAfterUpload: ["dist/public/**/*.map"],
        },
        telemetry: false,
      })
    )
  : null;

export default defineConfig({
  base: basePath,
  plugins: [
    react(),
    tailwindcss(),
    fontPreload(),
    fontPreloadDev(),
    ...(sentryPlugin ? [sentryPlugin] : []),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "@assets": path.resolve(import.meta.dirname, "..", "..", "attached_assets"),
    },
    dedupe: ["react", "react-dom"],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
    sourcemap: "hidden",
    rollupOptions: {
      output: {
        manualChunks: {
          "vendor-three": ["three"],
          "vendor-gsap": ["gsap"],
          "vendor-query": ["@tanstack/react-query"],
          "vendor-recharts": ["recharts"],
        },
      },
    },
  },
  server: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
    fs: {
      strict: true,
      deny: ["**/.*"],
    },
    proxy: {
      "/api": {
        target: `http://localhost:${process.env.API_PORT ?? 8080}`,
        changeOrigin: true,
      },
    },
  },
  preview: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
  },
});
