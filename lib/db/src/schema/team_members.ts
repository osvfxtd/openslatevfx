import { pgTable, serial, text, integer, index } from "drizzle-orm/pg-core";

export const teamMembersTable = pgTable("team_members", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  role: text("role").notNull(),
  photo_url: text("photo_url").notNull(),
  bio: text("bio"),
  display_order: integer("display_order").notNull().default(0),
}, (t) => ({
  displayOrderIdx: index("team_members_display_order_idx").on(t.display_order),
}));

export type TeamMember = typeof teamMembersTable.$inferSelect;
