/**
 * vite-plugin-font-preload
 *
 * Injects <link rel="preload" as="font"> tags for the critical above-the-fold
 * fonts (Oswald 400 + Poppins 400 + Roboto 400, latin subset only). Roboto is
 * the font of the header wordmark and the preloader, i.e. the very first paint.
 *
 * Build mode: discovers the actual hashed woff2 filenames from the emitted
 *             bundle so the preload href is always in sync — no stale hashes.
 * Dev mode:   resolves the woff2 paths directly from node_modules via Vite's
 *             dev server so the preload fires immediately during development.
 */

import type { Plugin } from "vite";
import path from "path";
import fs from "fs";

const CRITICAL_PATTERNS = [
  "oswald-latin-400-normal",
  "poppins-latin-400-normal",
  "roboto-latin-400-normal",
];

function makePreloadTag(href: string): string {
  return `<link rel="preload" as="font" type="font/woff2" crossorigin href="${href}">`;
}

export function fontPreload(): Plugin {
  const collectedFonts: string[] = [];

  return {
    name: "openslate-font-preload",
    apply: "build",

    generateBundle(_options, bundle) {
      for (const fileName of Object.keys(bundle)) {
        if (
          fileName.endsWith(".woff2") &&
          CRITICAL_PATTERNS.some((p) => fileName.includes(p))
        ) {
          collectedFonts.push(fileName);
        }
      }
    },

    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        if (!ctx.bundle) return html;

        const basePath: string =
          (ctx.server as unknown as { config?: { base?: string } })?.config
            ?.base ?? "/";

        const base =
          typeof basePath === "string" && basePath !== "/"
            ? basePath.replace(/\/$/, "")
            : "";

        const tags = collectedFonts
          .sort()
          .map((f) => makePreloadTag(`${base}/assets/${path.basename(f)}`))
          .join("\n    ");

        return html.replace("</head>", `    ${tags}\n  </head>`);
      },
    },
  };
}

/**
 * Dev-mode companion: resolves woff2 paths from node_modules and injects
 * preload tags pointing at Vite's served asset URLs.
 */
export function fontPreloadDev(): Plugin {
  return {
    name: "openslate-font-preload-dev",
    apply: "serve",

    transformIndexHtml: {
      order: "pre",
      handler(html) {
        const nodeModules = path.resolve(
          import.meta.dirname,
          "../../node_modules"
        );

        const candidates = [
          "@fontsource/oswald/files/oswald-latin-400-normal.woff2",
          "@fontsource/poppins/files/poppins-latin-400-normal.woff2",
          "@fontsource/roboto/files/roboto-latin-400-normal.woff2",
        ];

        const tags = candidates
          .filter((c) => fs.existsSync(path.join(nodeModules, c)))
          .map((c) => makePreloadTag(`/@fs${path.join(nodeModules, c)}`))
          .join("\n    ");

        if (!tags) return html;
        return html.replace("</head>", `    ${tags}\n  </head>`);
      },
    },
  };
}
