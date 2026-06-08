import { pgTable, serial, text, integer, timestamp, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const servicesTable = pgTable("services", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  features: text("features").array().notNull().default([]),
  video_url: text("video_url"),
  poster_url: text("poster_url"),
  carousel_tag: text("carousel_tag"),
  display_order: integer("display_order").notNull().default(0),
  created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("services_display_order_idx").on(t.display_order),
]);

export const insertServiceSchema = createInsertSchema(servicesTable).omit({ id: true, created_at: true, updated_at: true });
export type InsertService = z.infer<typeof insertServiceSchema>;
export type Service = typeof servicesTable.$inferSelect;
