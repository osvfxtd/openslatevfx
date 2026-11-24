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
    },
    dedupe: ["react", "react-dom"],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
    sourcemap: "hidden",
    target: ["chrome85", "safari14", "firefox82"],
    rollupOptions: {
      output: {
        // Function form on purpose. With the object form Rollup hoisted
        // shared dependencies of recharts (react-dom, clsx, react-is …) INTO
        // the "vendor-recharts" chunk, which made the main entry import that
        // chunk — i.e. every visitor downloaded ~107 kB gz of admin-only
        // charting on every page. Explicit routing keeps each vendor chunk
        // to exactly its own package family; anything shared stays in the
        // entry/common chunks so no public page depends on recharts.
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          const pkg = (name: string) => new RegExp(`[\\/]node_modules[\\/]${name}[\\/]`).test(id);
          // React runtime + the tiny helpers every page needs. Named explicitly
          // so Rollup can never fold them into a feature chunk.
          if (
            pkg("react") || pkg("react-dom") || pkg("scheduler") ||
            pkg("react-is") || pkg("prop-types") || pkg("clsx")
          ) {
            return "vendor-react";
          }
          if (pkg("three")) return "vendor-three";
          if (pkg("gsap") || pkg("@gsap[\\/]react")) return "vendor-gsap";
          if (pkg("@tanstack[\\/](react-)?query(-core)?")) return "vendor-query";
          if (
            pkg("recharts") ||
            pkg("recharts-scale") ||
            pkg("react-smooth") ||
            pkg("victory-vendor") ||
            pkg("decimal\\.js-light") ||
            pkg("d3-[a-z-]+") ||
            pkg("internmap") ||
            // used by recharts only (verified: no other importer in the graph)
            pkg("lodash") || pkg("fast-equals") || pkg("eventemitter3") || pkg("tiny-invariant")
          ) {
            return "vendor-recharts";
          }
          return undefined;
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
