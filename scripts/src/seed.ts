import { db, pool, seedIfEmpty } from "@workspace/db";

async function main(): Promise<void> {
  console.log("Running database seed...");
  const report = await seedIfEmpty(db);
  const total =
    report.services +
    report.projects +
    report.team_members +
    report.job_openings +
    report.site_settings;
  if (total === 0) {
    console.log("Nothing to insert — every content table already has data.");
    console.log("(The seed is idempotent and never overwrites existing rows.)");
  } else {
    console.log("Inserted:");
    console.log(`  services       : ${report.services}`);
    console.log(`  projects       : ${report.projects}`);
    console.log(`  team_members   : ${report.team_members}`);
    console.log(`  job_openings   : ${report.job_openings}`);
    console.log(`  site_settings  : ${report.site_settings}`);
  }
  await pool.end();
}

main().catch((err) => {
  console.error("Seed failed:", err);
  pool.end().finally(() => process.exit(1));
});
