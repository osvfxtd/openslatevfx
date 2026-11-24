import { useState, type ComponentProps } from "react";
import { getWebpSibling } from "@/lib/imageSources";

/**
 * Drop-in `<img>` that serves a smaller WebP sibling when one is known to
 * exist (see lib/imageSources.ts). Unlike a `<picture>` wrapper it renders
 * exactly one plain `<img>` — same DOM, same classes, same layout — so code
 * that relies on sibling elements (e.g. an onError handler that reveals the
 * element after the image) keeps working. If the WebP ever fails to load it
 * falls back once to the original `src` before the caller's `onError` runs.
 * `ref` is passed straight through to the `<img>` (React 19 ref-as-prop), so
 * it also works for elements animated by GSAP.
 */
export function OptimizedImage({
  src,
  onError,
  ...rest
}: ComponentProps<"img">) {
  const webp = getWebpSibling(src);
  const [failedWebp, setFailedWebp] = useState<string | null>(null);
  const useWebp = webp !== null && failedWebp !== webp;

  return (
    <img
      {...rest}
      src={useWebp ? webp : src}
      onError={(e) => {
        if (useWebp) {
          setFailedWebp(webp);
          return; // retry with the original URL
        }
        onError?.(e);
      }}
    />
  );
}
