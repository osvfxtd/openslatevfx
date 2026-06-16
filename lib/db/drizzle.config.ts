import { defineConfig } from "drizzle-kit";
import path from "path";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL, ensure the database is provisioned");
}

const url = process.env.DATABASE_URL.replace(/[?&]sslmode=[^&]*/g, "").replace(/\?$/, "");

// Local connections (localhost / 127.0.0.1) don't need SSL.
// Remote connections (Supabase, Neon, RDS, etc.) use ssl with
// rejectUnauthorized:false to tolerate pooler self-signed certs.
const isLocal =
  url.includes("localhost") || url.includes("127.0.0.1");

export default defineConfig({
  schema: path.join(__dirname, "./src/schema/index.ts"),
  dialect: "postgresql",
  dbCredentials: {
    url,
    // nosemgrep: problem-based-packs.insecure-transport.js-node.bypass-tls-verification
    // rejectUnauthorized:false is intentional: cloud Postgres poolers use self-signed
    // TLS certs. The connection is still encrypted; only CA-chain verification is skipped.
    ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }),
  },
});
