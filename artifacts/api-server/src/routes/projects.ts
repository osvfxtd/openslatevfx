import { Router, type IRouter } from "express";
import { db, projectsTable } from "@workspace/db";
import { and, eq, count, desc } from "drizzle-orm";
import { z } from "zod";

const router: IRouter = Router();

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
  category: z.enum(["film_tv", "advertising", "ai", "unreal", "web_series"]).optional(),
  featured: z.enum(["true", "false"]).optional(),
});

router.get("/", async (req, res) => {
  const parsed = querySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid query parameters", details: parsed.error.flatten() });
    return;
  }
  const { page, limit, category, featured } = parsed.data;
  const offset = (page - 1) * limit;

  const conditions = [];
  if (category) conditions.push(eq(projectsTable.category, category));
  if (featured === "true") conditions.push(eq(projectsTable.is_featured, true));

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  try {
    const [data, totalResult] = await Promise.all([
      db.select().from(projectsTable).where(whereClause).limit(limit).offset(offset).orderBy(desc(projectsTable.created_at)),
      db.select({ count: count() }).from(projectsTable).where(whereClause),
    ]);

    const total = totalResult[0]?.count ?? 0;
    res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=120");
    res.json({
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  } catch (err) {
    console.error("[projects] DB select failed:", (err as Error)?.message ?? err);
    res.status(500).json({ error: "Failed to fetch projects" });
  }
});

router.get("/:slug", async (req, res) => {
  const { slug } = req.params;
  try {
    const projects = await db.select().from(projectsTable).where(eq(projectsTable.slug, slug)).limit(1);
    if (!projects.length) {
      res.status(404).json({ error: "Project not found" });
      return;
    }
    res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=120");
    res.json(projects[0]);
  } catch (err) {
    console.error("[projects] DB select by slug failed:", (err as Error)?.message ?? err);
    res.status(500).json({ error: "Failed to fetch project" });
  }
});

export default router;
