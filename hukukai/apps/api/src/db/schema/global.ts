import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// SPEC-001 §6.12 — Global reference (no tenant_id, no RLS)

export const courtCatalog = pgTable("court_catalog", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  unit: text("unit"),
  branch: text("branch"),
  city: text("city"),
  code: text("code"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const mevzuatCache = pgTable(
  "mevzuat_cache",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    articleNo: text("article_no"),
    text: text("text").notNull(),
    versionLabel: text("version_label"),
    sourceUrl: text("source_url"),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    titleArticleIdx: index("mevzuat_cache_title_article_no_idx").on(t.title, t.articleNo),
  }),
);
