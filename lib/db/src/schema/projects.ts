import { pgTable, serial, text, integer, boolean, timestamp, pgEnum, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const categoryEnum = pgEnum("category", [
  "film_tv",
  "advertising",
  "ai",
  "unreal",
  "web_series",
]);

export const studioStatusEnum = pgEnum("studio_status", [
  "Sole VFX Vendor",
  "2nd VFX Vendor",
  "Primary VFX Vendor",
]);

export const clientDisplayModeEnum = pgEnum("client_display_mode", [
  "logo",
  "text",
]);

export const projectsTable = pgTable("projects", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  category: categoryEnum("category").notNull(),
  client: text("client").notNull(),
  client_logo: text("client_logo"),
  client_display_mode: clientDisplayModeEnum("client_display_mode").notNull().default("text"),
  client_display_text: text("client_display_text"),
  year: integer("year").notNull(),
  highlights: text("highlights").notNull(),
  vfx_supervisor: text("vfx_supervisor").notNull(),
  vfx_producer: text("vfx_producer"),
  studio_status: studioStatusEnum("studio_status").notNull().default("Sole VFX Vendor"),
  studio_supervision: text("studio_supervision").notNull().default("Yes"),
  awards: text("awards").array().notNull().default([]),
  video_url: text("video_url").notNull(),
  poster_url: text("poster_url"),
  is_featured: boolean("is_featured").notNull().default(false),
  created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  categoryIdx: index("projects_category_idx").on(t.category),
  featuredIdx: index("projects_is_featured_idx").on(t.is_featured),
  createdAtIdx: index("projects_created_at_idx").on(t.created_at.desc()),
  categoryFeaturedIdx: index("projects_category_featured_idx").on(t.category, t.is_featured),
}));

export const insertProjectSchema = createInsertSchema(projectsTable).omit({ id: true, created_at: true });
export type InsertProject = z.infer<typeof insertProjectSchema>;
export type Project = typeof projectsTable.$inferSelect;
