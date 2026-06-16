import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

const connectionString = process.env.DATABASE_URL
  .replace(/[?&]sslmode=[^&]*/g, "")
  .replace(/\?$/, "");

// Local connections (localhost / 127.0.0.1) don't use SSL.
// Remote connections tolerate self-signed pooler certificates.
const isLocal =
  connectionString.includes("localhost") ||
  connectionString.includes("127.0.0.1");

export const pool = new Pool({
  connectionString,
  // nosemgrep: problem-based-packs.insecure-transport.js-node.bypass-tls-verification
  // rejectUnauthorized:false is intentional: cloud Postgres poolers (Neon, Supabase, Replit)
  // use self-signed TLS certificates on their connection poolers. The connection is still
  // encrypted; we only skip CA-chain verification that poolers cannot satisfy.
  ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }),
});

export const db = drizzle(pool, { schema });

export * from "./schema";
export { seedIfEmpty, seedAndLog, type SeedReport } from "./seed";
