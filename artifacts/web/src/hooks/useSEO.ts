import { useEffect } from "react";

interface SEOProps {
  title: string;
  description: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  ogType?: "website" | "article";
  twitterTitle?: string;
  twitterDescription?: string;
  twitterImage?: string;
  canonicalPath?: string;
}

const SITE_NAME = "Open Slate VFX";
const BASE_TITLE_SUFFIX = " | Open Slate VFX";
const DEFAULT_OG_IMAGE = "/opengraph.jpg";

/* Canonical site URL — used for <link rel="canonical"> and og:url.
   Uses VITE_SITE_URL (injected by Vite from env) so it matches whatever
   domain is currently serving the app: Replit dev, staging, or production. */
const CANONICAL_SITE_URL: string =
  (import.meta.env.VITE_SITE_URL as string | undefined) ?? "https://openslatevfx.com";

/* Convert a root-relative URL to absolute using the current window origin.
   Social scrapers need absolute image URLs; this ensures og:image is always
   a full URL regardless of which page calls useSEO. */
function makeAbsolute(url: string): string {
  if (!url) return url;
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  const origin = typeof window !== "undefined" ? window.location.origin : CANONICAL_SITE_URL;
  return `${origin}${url.startsWith("/") ? "" : "/"}${url}`;
}

function setMeta(selector: string, attr: string, value: string) {
  let el = document.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement("meta");
    const [attrName, attrValue] = selector
      .replace(/^\[|\]$/g, "")
      .split("=")
      .map((s) => s.replace(/^"|"$/g, ""));
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute(attr, value);
}

function setLink(rel: string, href: string) {
  let el = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement("link");
    el.rel = rel;
    document.head.appendChild(el);
  }
  el.href = href;
}

export function useSEO({
  title,
  description,
  ogTitle,
  ogDescription,
  ogImage = DEFAULT_OG_IMAGE,
  ogType = "website",
  twitterTitle,
  twitterDescription,
  twitterImage,
  canonicalPath,
}: SEOProps) {
  useEffect(() => {
    const fullTitle = title.endsWith(SITE_NAME)
      ? title
      : `${title}${BASE_TITLE_SUFFIX}`;

    const resolvedOgTitle       = ogTitle       ?? fullTitle;
    const resolvedOgDescription = ogDescription ?? description;
    const resolvedTwitterTitle  = twitterTitle  ?? resolvedOgTitle;
    const resolvedTwitterDesc   = twitterDescription ?? resolvedOgDescription;
    const resolvedTwitterImage  = twitterImage  ?? ogImage;

    document.title = fullTitle;

    setMeta('[name="description"]',       "content", description);

    setMeta('[property="og:type"]',        "content", ogType);
    setMeta('[property="og:site_name"]',   "content", SITE_NAME);
    setMeta('[property="og:title"]',       "content", resolvedOgTitle);
    setMeta('[property="og:description"]', "content", resolvedOgDescription);
    setMeta('[property="og:image"]',       "content", makeAbsolute(ogImage));

    setMeta('[name="twitter:card"]',        "content", "summary_large_image");
    setMeta('[name="twitter:title"]',       "content", resolvedTwitterTitle);
    setMeta('[name="twitter:description"]', "content", resolvedTwitterDesc);
    setMeta('[name="twitter:image"]',       "content", makeAbsolute(resolvedTwitterImage));

    if (canonicalPath !== undefined) {
      const canonicalUrl = `${CANONICAL_SITE_URL}${canonicalPath}`;
      setLink("canonical", canonicalUrl);
      setMeta('[property="og:url"]', "content", canonicalUrl);
    }
  }, [
    title, description, ogTitle, ogDescription, ogImage, ogType,
    twitterTitle, twitterDescription, twitterImage, canonicalPath,
  ]);
}
