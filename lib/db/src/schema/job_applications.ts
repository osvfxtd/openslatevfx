import { pgTable, serial, text, timestamp, integer, boolean, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { jobOpeningsTable } from "./job_openings";

export const jobApplicationsTable = pgTable("job_applications", {
  id: serial("id").primaryKey(),
  job_id: integer("job_id").notNull().references(() => jobOpeningsTable.id),
  name: text("name").notNull(),
  email: text("email").notNull(),
  phone: text("phone").notNull(),
  showreel_link: text("showreel_link"),
  resume_filename: text("resume_filename"),
  resume_data: text("resume_data"),
  resume_mimetype: text("resume_mimetype"),
  notice_period: text("notice_period"),
  is_read: boolean("is_read").notNull().default(false),
  created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("job_applications_job_id_idx").on(table.job_id),
  index("job_applications_is_read_idx").on(table.is_read),
  index("job_applications_created_at_idx").on(table.created_at),
]);

export const insertJobApplicationSchema = createInsertSchema(jobApplicationsTable).omit({ id: true, created_at: true });
export type InsertJobApplication = z.infer<typeof insertJobApplicationSchema>;
export type JobApplication = typeof jobApplicationsTable.$inferSelect;
