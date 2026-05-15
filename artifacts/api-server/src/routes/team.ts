import { Router, type IRouter } from "express";
import { db, teamMembersTable } from "@workspace/db";
import { asc } from "drizzle-orm";

const router: IRouter = Router();

router.get("/", async (_req, res) => {
  const members = await db
    .select()
    .from(teamMembersTable)
    .orderBy(asc(teamMembersTable.display_order));
  res.json(members);
});

export default router;
