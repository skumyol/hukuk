import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/db/schema/index.ts",
  out: "./src/db/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgres://hukukai:hukukai_dev_pw@localhost:5432/hukukai",
  },
  verbose: true,
  strict: true,
});
