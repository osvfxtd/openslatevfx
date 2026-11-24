/**
 * Integration tests for the JSON compression middleware over real HTTP.
 * Run: pnpm --filter @workspace/api-server test   (Node ≥ 22.6, no extra deps)
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import express from "express";
import { compressJson } from "../src/lib/compressJson.ts";

const big = { data: Array.from({ length: 200 }, (_, i) => ({ id: i, title: `Project ${i}` })) };
const bigJson = JSON.stringify(big);
let server: http.Server;
let port = 0;

before(async () => {
  const app = express();
  app.use("/api", compressJson);
  app.get("/api/big", (_req, res) => { res.json(big); });
  app.get("/api/small", (_req, res) => { res.json({ ok: true }); });
  app.get("/api/text", (_req, res) => { res.type("text").send("x".repeat(5000)); });
  app.get("/api/missing", (_req, res) => { res.status(404).json({ error: "x".repeat(2000) }); });
  await new Promise<void>((resolve) => { server = app.listen(0, resolve); });
  port = (server.address() as AddressInfo).port;
});
after(() => { server.close(); });

function get(path: string, acceptEncoding: string, method = "GET", headers: Record<string, string> = {}) {
  return new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }>((resolve, reject) => {
    http
      .request({ port, path, method, headers: { "accept-encoding": acceptEncoding, ...headers } }, (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }));
      })
      .on("error", reject)
      .end();
  });
}

test("brotli is preferred and round-trips exactly", async () => {
  const r = await get("/api/big", "gzip, deflate, br");
  assert.equal(r.headers["content-encoding"], "br");
  assert.match(String(r.headers.vary), /Accept-Encoding/);
  assert.ok(r.body.length < bigJson.length / 4);
  assert.equal(brotliDecompressSync(r.body).toString(), bigJson);
});

test("gzip fallback round-trips exactly", async () => {
  const r = await get("/api/big", "gzip");
  assert.equal(r.headers["content-encoding"], "gzip");
  assert.equal(gunzipSync(r.body).toString(), bigJson);
});

test("identity clients get the plain body", async () => {
  const r = await get("/api/big", "identity");
  assert.equal(r.headers["content-encoding"], undefined);
  assert.equal(r.body.toString(), bigJson);
});

test("conditional requests still return 304", async () => {
  const first = await get("/api/big", "br");
  const r = await get("/api/big", "br", "GET", { "if-none-match": String(first.headers.etag) });
  assert.equal(r.status, 304);
});

test("small, non-JSON and HEAD responses are left alone", async () => {
  assert.equal((await get("/api/small", "br")).headers["content-encoding"], undefined);
  assert.equal((await get("/api/text", "br")).headers["content-encoding"], undefined);
  const head = await get("/api/big", "br", "HEAD");
  assert.equal(head.headers["content-encoding"], undefined);
  assert.equal(head.body.length, 0);
});

test("error responses keep their status", async () => {
  const r = await get("/api/missing", "br");
  assert.equal(r.status, 404);
  assert.equal(JSON.parse(brotliDecompressSync(r.body).toString()).error.length, 2000);
});
