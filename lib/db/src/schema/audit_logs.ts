import { pgTable, serial, text, timestamp, index, jsonb } from "drizzle-orm/pg-core";

export const auditLogsTable = pgTable("audit_logs", {
  id: serial("id").primaryKey(),
  action: text("action").notNull(),
  actor: text("actor").notNull().default("admin"),
  ip_address: text("ip_address"),
  details: jsonb("details"),
  created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("audit_logs_action_idx").on(table.action),
  index("audit_logs_created_at_idx").on(table.created_at),
]);

export type AuditLog = typeof auditLogsTable.$inferSelect;
