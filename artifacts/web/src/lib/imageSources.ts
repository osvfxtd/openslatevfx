/**
 * Local raster assets that ship with a same-dimension WebP sibling in
 * `public/images/`. The PNG stays as the canonical URL (it is what the DB /
 * CMS references and what social scrapers fetch for og:image); the WebP is
 * offered through <picture> so browsers that support it download ~10–20x less.
 *
 * Keep this list in sync with the files in public/images.
 */
const LOCAL_WEBP_SIBLINGS = new Set<string>([
  // Brand logo (preloader, header, footer, mobile hero). Lossless WebP: every
  // visible pixel identical, 29 KB instead of 55 KB. Also the mobile LCP image.
  "/logo.png",
  "/images/mission-room.png",
  "/images/who-we-are.png",
  "/images/crafting-realities.png",
  "/images/film-tv.png",
  "/images/web-series.png",
  "/images/web-series-poster.png",
  // Team portraits (URLs come from the database).
  "/images/team/abhishek-kulkarni.png",
  "/images/team/riaz-patel.png",
]);

const BASE = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");

/**
 * Returns the WebP URL for a local PNG that has a known WebP sibling, or
 * `null` for anything else (remote CDN images, uploads, unknown files).
 */
export function getWebpSibling(url: string | null | undefined): string | null {
  if (!url) return null;
  let path = url;
  // Strip an absolute origin so "https://openslatevfx.com/images/x.png" matches.
  if (/^https?:\/\//i.test(path)) {
    try {
      const u = new URL(path);
      if (typeof window !== "undefined" && u.origin !== window.location.origin) return null;
      path = u.pathname;
    } catch {
      return null;
    }
  }
  // Strip the Vite base path if the site is served from a sub-folder.
  if (BASE && path.startsWith(BASE + "/")) path = path.slice(BASE.length);
  if (!LOCAL_WEBP_SIBLINGS.has(path)) return null;
  const webpPath = path.replace(/\.png$/i, ".webp");
  return url.slice(0, url.length - path.length) + webpPath;
}
