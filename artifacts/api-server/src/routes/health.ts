import { Router, type IRouter } from "express";
import { HealthCheckResponse } from "@workspace/api-zod";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

const router: IRouter = Router();

async function dbPing(): Promise<boolean> {
  try {
    await db.execute(sql`SELECT 1`);
    return true;
  } catch {
    return false;
  }
}

router.get("/healthz", async (_req, res) => {
  const dbOk = await dbPing();
  const data = HealthCheckResponse.parse({ status: dbOk ? "ok" : "degraded" });
  res.status(dbOk ? 200 : 503).json(data);
});

router.get("/health", async (_req, res) => {
  const dbOk = await dbPing();
  const data = HealthCheckResponse.parse({ status: dbOk ? "ok" : "degraded" });
  res.status(dbOk ? 200 : 503).json(data);
});

export default router;
