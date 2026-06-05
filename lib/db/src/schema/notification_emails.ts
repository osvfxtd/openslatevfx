import { pgTable, serial, text, boolean, timestamp, index } from "drizzle-orm/pg-core";

export const notificationEmailsTable = pgTable("notification_emails", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  label: text("label").notNull().default(""),
  is_active: boolean("is_active").notNull().default(true),
  created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("notification_emails_is_active_idx").on(t.is_active),
]);

export type NotificationEmail = typeof notificationEmailsTable.$inferSelect;
