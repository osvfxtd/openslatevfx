import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";

import {
  jobOpeningsTable,
  projectsTable,
  servicesTable,
  siteSettingsTable,
  teamMembersTable,
} from "./schema";

import servicesSeed from "./seed-data/services.json" with { type: "json" };
import projectsSeed from "./seed-data/projects.json" with { type: "json" };
import teamMembersSeed from "./seed-data/team_members.json" with { type: "json" };
import jobOpeningsSeed from "./seed-data/job_openings.json" with { type: "json" };
import siteSettingsSeed from "./seed-data/site_settings.json" with { type: "json" };

type AnyDb = NodePgDatabase<Record<string, unknown>>;

export interface SeedReport {
  services: number;
  projects: number;
  team_members: number;
  job_openings: number;
  site_settings: number;
}

async function tableCount(db: AnyDb, tableName: string): Promise<number> {
  const result = await db.execute(
    sql.raw(`SELECT COUNT(*)::int AS c FROM ${tableName}`),
  );
  const rows = (result as unknown as { rows: Array<{ c: number }> }).rows;
  return rows[0]?.c ?? 0;
}

export async function seedIfEmpty(db: AnyDb): Promise<SeedReport> {
  const report: SeedReport = {
    services: 0,
    projects: 0,
    team_members: 0,
    job_openings: 0,
    site_settings: 0,
  };

  const servicesResult = await db
    .insert(servicesTable)
    .values(servicesSeed as (typeof servicesTable.$inferInsert)[])
    .onConflictDoNothing({ target: servicesTable.slug })
    .returning({ id: servicesTable.id });
  report.services = servicesResult.length;

  const projectsResult = await db
    .insert(projectsTable)
    .values(projectsSeed as (typeof projectsTable.$inferInsert)[])
    .onConflictDoNothing({ target: projectsTable.slug })
    .returning({ id: projectsTable.id });
  report.projects = projectsResult.length;

  const settingsResult = await db
    .insert(siteSettingsTable)
    .values(siteSettingsSeed as (typeof siteSettingsTable.$inferInsert)[])
    .onConflictDoNothing({ target: siteSettingsTable.key })
    .returning({ id: siteSettingsTable.id });
  report.site_settings = settingsResult.length;

  if ((await tableCount(db, "team_members")) === 0) {
    const inserted = await db
      .insert(teamMembersTable)
      .values(teamMembersSeed as (typeof teamMembersTable.$inferInsert)[])
      .returning({ id: teamMembersTable.id });
    report.team_members = inserted.length;
  }

  if ((await tableCount(db, "job_openings")) === 0) {
    const inserted = await db
      .insert(jobOpeningsTable)
      .values(jobOpeningsSeed as (typeof jobOpeningsTable.$inferInsert)[])
      .returning({ id: jobOpeningsTable.id });
    report.job_openings = inserted.length;
  }

  return report;
}

export async function seedAndLog(db: AnyDb, label = "seed"): Promise<void> {
  try {
    const report = await seedIfEmpty(db);
    const total =
      report.services +
      report.projects +
      report.team_members +
      report.job_openings +
      report.site_settings;
    if (total === 0) {
      console.log(`[${label}] DB already populated — nothing to seed.`);
    } else {
      console.log(
        `[${label}] Inserted: ${report.services} services, ${report.projects} projects, ${report.team_members} team members, ${report.job_openings} job openings, ${report.site_settings} site settings.`,
      );
    }
  } catch (err) {
    console.error(`[${label}] Seed failed:`, err instanceof Error ? err.message : err);
  }
}
