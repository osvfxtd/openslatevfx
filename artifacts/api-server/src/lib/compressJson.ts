import { brotliCompress, gzip, constants } from "node:zlib";
import type { Request, Response, NextFunction } from "express";

/**
 * Compresses JSON API responses (brotli or gzip, whichever the client
 * accepts). Built on Node's own zlib so it adds no dependency.
 *
 * - Only `application/json` bodies of at least MIN_BYTES are compressed;
 *   small payloads aren't worth the CPU and can end up larger.
 * - Compression is asynchronous, so it never blocks the event loop.
 * - Falls back to sending the original, uncompressed body on any problem.
 * - `Vary: Accept-Encoding` is set so shared caches keep variants apart.
 */
const MIN_BYTES = 1024;

export function compressJson(req: Request, res: Response, next: NextFunction): void {
  res.vary("Accept-Encoding");

  const accept = String(req.headers["accept-encoding"] ?? "");
  const encoding = /\bbr\b/.test(accept) ? "br" : /\bgzip\b/.test(accept) ? "gzip" : null;
  if (!encoding || req.method === "HEAD") {
    next();
    return;
  }

  const originalSend = res.send.bind(res) as (body?: unknown) => Response;

  res.send = function patchedSend(body?: unknown): Response {
    const contentType = String(res.getHeader("Content-Type") ?? "");
    if (
      typeof body !== "string" ||
      res.headersSent ||
      res.getHeader("Content-Encoding") ||
      !contentType.includes("application/json") ||
      Buffer.byteLength(body) < MIN_BYTES
    ) {
      return originalSend(body);
    }

    const done = (err: Error | null, compressed: Buffer) => {
      if (err || res.headersSent) {
        originalSend(body); // fall back to the plain body
        return;
      }
      res.setHeader("Content-Encoding", encoding);
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      originalSend(compressed);
    };

    if (encoding === "br") {
      brotliCompress(
        body,
        { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } }, // fast: ~gzip-9 ratio at far lower CPU
        done,
      );
    } else {
      gzip(body, done);
    }
    return res;
  } as typeof res.send;

  next();
}
