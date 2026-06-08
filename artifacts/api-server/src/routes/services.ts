import { Router, type IRouter } from "express";
import { db, servicesTable } from "@workspace/db";

const router: IRouter = Router();

router.get("/", async (_req, res) => {
  try {
    const services = await db.select().from(servicesTable).orderBy(servicesTable.display_order);
    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    res.json(services);
  } catch {
    res.status(500).json({ error: "Failed to fetch services" });
  }
});

export default router;
