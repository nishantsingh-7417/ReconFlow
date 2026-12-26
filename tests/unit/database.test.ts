import { PGlite } from "@electric-sql/pglite";
import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { localRpc, migrateLocal } from "../../src/lib/db/local-bootstrap";
import { seedDemo } from "../../supabase/seed/demo";

describe("PostgreSQL migrations", () => {
  let db: PGlite;
  beforeAll(async () => {
    db = new PGlite();
    await migrateLocal(db);
  }, 30000);
  afterAll(async () => {
    await db.close();
  });
  it("seeds internally consistent fictional transactions", async () => {
    await seedDemo(db);
    const memberships = await localRpc<{ id: string }[]>(db, "rf_memberships");
    const result = await localRpc<{
      job_orders: unknown[];
      vendors: unknown[];
      materials: unknown[];
    }>(db, "rf_snapshot", [memberships[0].id]);
    expect(result.job_orders).toHaveLength(50);
    expect(result.vendors).toHaveLength(12);
    expect(result.materials).toHaveLength(20);
    await expect(localRpc(db, "rf_snapshot", [randomUUID()])).rejects.toThrow(
      /permission/,
    );
  }, 60000);
});
