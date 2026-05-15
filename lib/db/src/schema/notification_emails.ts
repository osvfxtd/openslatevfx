import { pgTable, serial, text, boolean, timestamp } from "drizzle-orm/pg-core";

export const notificationEmailsTable = pgTable("notification_emails", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  label: text("label").notNull().default(""),
  is_active: boolean("is_active").notNull().default(true),
  created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type NotificationEmail = typeof notificationEmailsTable.$inferSelect;
