import "server-only";
import { PGlite } from "@electric-sql/pglite";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { migrateLocal } from "./local-bootstrap";
import { seedDemo } from "../../../supabase/seed/demo";

const globalDb = globalThis as typeof globalThis & {
  reconflowDb?: Promise<PGlite>;
};
export function demoEnabled() {
  return (
    process.env.RECONFLOW_DEMO_MODE === "true" ||
    (process.env.NODE_ENV === "development" &&
      !process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.RECONFLOW_DEMO_MODE !== "false")
  );
}
async function initialize() {
  const folder = path.resolve(process.env.RECONFLOW_DEMO_DIR ?? ".reconflow");
  await mkdir(folder, { recursive: true });
  const db = new PGlite(path.join(folder, "postgres"));
  await migrateLocal(db);
  await seedDemo(db);
  return db;
}
export function getDemoDb() {
  if (!demoEnabled()) throw new Error("Demo mode is disabled");
  globalDb.reconflowDb ??= initialize().catch((error) => {
    delete globalDb.reconflowDb;
    throw error;
  });
  return globalDb.reconflowDb;
}
