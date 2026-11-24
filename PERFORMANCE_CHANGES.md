# Performance & production-readiness changes

Scope: the public site (`artifacts/web`) plus small API-server and repo fixes.
Every change is internal (how and when things load, render or run); layouts,
colours, typography, spacing, animations, transitions, images and interactions
are unchanged. The one deliberate exception is the device-tier fallback in §3,
which shows the site's existing CSS background on devices that can't run the
3D scene.

This document supersedes the earlier `PERFORMANCE_CHANGES.md` and
`MERGE_NOTES.md` from the two previous review rounds.

---

## Results

Lighthouse 12, production build served with gzip (as Vercel serves it), home
page. Original = the uploaded repo; final = this tree. Medians of 2–3 runs.

| | Original | Final |
|---|---|---|
| **Desktop – Performance** | 36 | **95** |
| **Mobile – Performance** | 16 | **70** |
| Accessibility | 93 | **95** |
| Best Practices | 96 | 96 |
| SEO | 100 | 100 |
| Mobile LCP | 9.6 s | 5.4 s |
| Mobile FCP | 4.1 s | 3.0 s |
| Mobile Total Blocking Time | 844 ms | 150 ms |
| Desktop Total Blocking Time | 28,419 ms | 6 ms |
| Cumulative Layout Shift (mobile / desktop) | 0.942 / 0.431 | **0.002 / 0.000** |
| Page weight (mobile, compressed) | 1,584 KB | 688 KB |
| JavaScript (mobile, compressed) | 447 KB | 230 KB |
| Images (mobile) | 774 KB | 256 KB |
| Decoded logo memory | 109 MB | 18 MB |

**Why mobile stops around 70.** On phones, Lighthouse's Largest Contentful
Paint is the hero logo, which appears after the 3.1 s intro preloader reveals
the page. With the intro kept exactly as designed, mobile LCP can't drop much
below ~5 s on Lighthouse's simulated mid-range phone on slow 4G, which caps the
mobile score at roughly 75–80. Real phones on normal connections are much
faster than this simulation.

**Best Practices 96** — the only failing audit is "errors logged to the
console", caused in the test environment by the missing API server and by
Vercel-only analytics scripts. Neither occurs in production.

**Accessibility 95** — the remaining item is colour contrast of the
deliberately dim (40 % white) body copy. Fixing it means changing colours, so
it is left as designed.

---

## 1. Bundle & loading

- **Three.js no longer ships to phones.** The scene lives in
  `components/darkBackgroundScene.ts` (named imports, so tree-shaking works) and
  is `import()`ed only on devices that will render it.
- **Admin-only charting (recharts, 104 KB gz) was preloaded on every page.**
  `manualChunks` in object form hoisted `react-dom` into the recharts chunk.
  Replaced with explicit per-package routing in `vite.config.ts`; recharts now
  loads only on `/osadmin`.
- **Sentry deferred** (`lib/sentry.ts`, `lib/sentryImpl.ts`): loads after first
  paint with identical configuration; earlier errors are buffered and replayed.
- **focus-trap-react** is a lazy chunk, wrapped only on phone viewports.
- **Critical fonts preloaded**: Oswald, Poppins and Roboto 400 (Roboto is the
  header wordmark and preloader font).
- **Video-player preconnects** only on viewports ≥ 768 px; phones keep the cheap
  `dns-prefetch`.

## 2. Media

- **Only the visible media branch is mounted.** Home hero and project pages
  rendered both the desktop and the mobile players, hiding one with CSS. Hidden
  iframes still download and play (desktops were streaming a second, audible
  copy of project videos). `hooks/useIsMobile.ts` mirrors Tailwind's `md:`.
- **Off-screen and invisible players pause** (carousel, before/after slider)
  via the vendor postMessage APIs, and resume when visible.
- **Images**: team portraits 2048 → 640 px with WebP siblings (20–30 KB);
  logo, partner and hardware logos re-encoded, oversized canvases (up to
  3000×2000 for ~100 px logos) downscaled; WebP siblings for the large About /
  services images; brand logo as lossless WebP (29 KB vs 55 KB, every visible
  pixel identical) — served through `components/OptimizedImage.tsx` /
  `<picture>` with automatic PNG fallback. Original URLs are unchanged for the
  CMS, favicons and `og:image`.
- `ShowreelModal` video uses `preload="none"` (it plays on open).

## 3. 3D background (desktop cinematic experience preserved)

- **The scene no longer renders behind the intro preloader.** It paints its
  first frame under the cover (as the preloader's own timeline intends), then
  pauses until the reveal starts (`lib/preloaderSignal.ts`). Previously it
  competed with the intro animation for the main thread and GPU: the intro
  stuttered on mid-range machines and **never finished at all on
  software-rendered WebGL** (measured: stuck > 30 s; now 3.2 s).
- **Cheaper rendering, same pixels**: shadow map re-rendered only when a cube
  moves; GPU uploads limited to the changed range; idle frames (only the slow
  camera drift moving) render at 30 fps; render loop stops in background tabs.
- **Device tiers** (`lib/deviceTier.ts`) — these devices get the site's
  existing CSS background instead of WebGL: phone-sized viewports (unchanged),
  touch-only devices incl. phones in landscape and tablets, Save-Data,
  ≤ 2 GB memory, and **software-rendered WebGL** (SwiftShader, llvmpipe,
  Microsoft Basic Render Driver: blocklisted GPUs, VMs, Remote Desktop).
  Capable desktops are never downgraded; CPU core count is deliberately not
  used because Firefox and Brave report 2 cores on real desktops.
- **Runtime frame guard** (`lib/frameGuard.ts`, unit-tested): on HiDPI screens,
  sustained < 22 fps drops the pixel ratio to 1 and restores it once frames
  recover (once per visit, so it can't oscillate); sustained < 14 fps at pixel
  ratio 1 for 6 s hands over to the CSS background and remembers that for
  7 days. Busy moments (video players loading, debugger pauses, tab switches)
  never trigger it.
- **WebGL context loss** (common after laptop sleep or GPU driver resets) falls
  back for that page view only and is never remembered.

## 4. Network & data

- `/api/admin/verify` no longer fires for every visitor on every page; it runs
  only when the admin panel is opened (StrictMode-safe).
- Public project/careers queries cache for 5 minutes; admin create/edit/delete
  invalidates both the public lists and the project-detail pages.
- Related-projects query waits for the project (no wasted unfiltered request).
- **API JSON compression** (`api-server/src/lib/compressJson.ts`, Node zlib, no
  new dependency): brotli/gzip for JSON ≥ 1 KB; ETag/304 preserved.
- `vercel.json`: cache headers for `/music/*` and the logo files.

## 5. Layout shift (CLS 0.94 → 0.002)

The route Suspense fallback (`PageLoader`) is a fixed overlay that takes no
space, so while a page chunk loaded `<main>` collapsed and the footer jumped up
underneath the overlay, then was pushed down when the page arrived. An
invisible one-screen spacer now keeps the footer below the fold. Nothing
visible changes (the overlay covers the screen during loading).

## 6. Code health

- **Broken lockfile fixed**: `pnpm-lock.yaml` still listed `@types/nodemailer`
  for the API server after it was removed from `package.json`, so any CI using
  `pnpm install --frozen-lockfile` (Vercel, Railway) failed. Only that stale
  entry was removed; no versions changed.
- Pre-existing TypeScript error in `Work.tsx` fixed; three dead imports
  removed. The whole workspace typechecks clean.
- Six `<h4>` headings that skipped a level are now `<h3>` (accessibility).
  `h3` and `h4` share the same CSS rule, so they render identically (verified
  pixel-for-pixel).
- **Tests added** (no new dependencies, Node ≥ 22.6 built-in runner):
  `artifacts/web/tests/frameGuard.test.ts` (5 tests) and
  `artifacts/api-server/tests/compressJson.test.ts` (6 tests, real HTTP).

---

## Verification performed

- `pnpm install --frozen-lockfile`, `pnpm run typecheck`, `pnpm test`
  (11/11), web and API production builds: all clean.
- Device matrix in headless Chrome (10 scenarios: desktop, Brave/Firefox core
  spoofing, 2 GB memory, Save-Data, phone portrait/landscape, tablet,
  SwiftShader, context loss, sustained low frame rate): all pass.
- Visual parity against the original build on 5 routes × desktop/mobile with a
  mocked API: identical page heights everywhere; full-page differences ≤ 0.7 %
  and attributable to the randomised `/work` order, animation phase, and the
  original's slower loading of its oversized logo files. Changed elements
  (headings, logo, team portraits) were compared individually.
- Mobile menu: opens, traps focus over repeated Tab presses, closes on Escape.
- Preloader completes at its designed 3.2 s on desktop, mobile, no-WebGL and
  software-WebGL (original: never completes on software WebGL).

## Known limits

- Mobile Lighthouse ~70 (see above) is set by the intro preloader design.
- Re-encoded logos downscaled from very large canvases show a faint
  anti-aliasing difference in the smallest logo text when zoomed 4×;
  indistinguishable at actual size.
- Real-GPU frame rates and Safari/Firefox were not measurable in the build
  sandbox (software rendering only); the WebGL paths were exercised with
  identical test shims on both builds.

## Running the checks

```bash
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm test
pnpm --filter @workspace/web build
```
