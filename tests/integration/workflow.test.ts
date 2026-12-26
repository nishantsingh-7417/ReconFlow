import { PGlite } from "@electric-sql/pglite";
import { randomUUID } from "node:crypto";
import { beforeAll, afterAll, expect, it, describe } from "vitest";
import {
  migrateLocal,
  localRpc,
  demoUser,
} from "../../src/lib/db/local-bootstrap";
import type { Snapshot } from "../../src/lib/db/types";
describe("tenant-scoped transactional operations", () => {
  let db: PGlite,
    org: string,
    other: string,
    job: string,
    line: string,
    receipt: string;
  const date = new Date().toISOString().slice(0, 10);
  const command = (action: string, payload: object, id = randomUUID()) =>
    localRpc<{ id: string }>(db, "rf_command", [
      org,
      id,
      action,
      JSON.stringify(payload),
    ]);
  const snapshot = () => localRpc<Snapshot>(db, "rf_snapshot", [org]);
  beforeAll(async () => {
    db = new PGlite();
    await migrateLocal(db);
    org = await localRpc<string>(db, "rf_create_org", ["Workflow Test"]);
    other = await localRpc<string>(db, "rf_create_org", ["Other Company"]);
    const state = await snapshot();
    const vendor = await command("vendor", { name: "Dye Works", code: "V-1" });
    const material = await command("material", {
      name: "Jersey",
      code: "M-1",
      category: "Greige fabric",
      unit_id: state.units.find((u) => u.code === "kg")!.id,
      material_value: "350",
    });
    job = (
      await command("job", {
        vendor_id: vendor.id,
        material_id: material.id,
        process_id: state.processes[0].id,
        quantity: "1000",
        rate: "45",
        allowed_loss: "5",
        allowed_gain: "2",
        billing_basis: "accepted",
        issue_date: date,
        due_date: date,
      })
    ).id;
    line = (await snapshot()).job_order_lines[0].id;
  }, 30000);
  afterAll(async () => {
    await db.close();
  });
  it("enforces approval, posts concurrent repeat id once and reconciles partial allocation", async () => {
    await expect(
      command("issue", {
        job_id: job,
        line_id: line,
        quantity: "1000",
        posted_on: date,
      }),
    ).rejects.toThrow(/does not accept/);
    await command("approve", { job_id: job });
    const request = randomUUID();
    const results = await Promise.all([
      command(
        "issue",
        { job_id: job, line_id: line, quantity: "1000", posted_on: date },
        request,
      ),
      command(
        "issue",
        { job_id: job, line_id: line, quantity: "1000", posted_on: date },
        request,
      ),
    ]);
    expect(results[0].id).toBe(results[1].id);
    await expect(
      command("issue", {
        job_id: job,
        line_id: line,
        quantity: "1",
        posted_on: date,
      }),
    ).rejects.toThrow(/planned quantity/);
    receipt = (
      await command("receipt", {
        job_id: job,
        line_id: line,
        quantity: "600",
        accepted: "600",
        posted_on: date,
      })
    ).id;
    expect((await snapshot()).receipt_allocations[0].quantity).toBe(
      "600.000000",
    );
    await expect(
      command("receipt", {
        job_id: job,
        line_id: line,
        quantity: "421",
        accepted: "421",
        posted_on: date,
      }),
    ).rejects.toThrow(/exceeds/);
    await command("receipt", {
      job_id: job,
      line_id: line,
      quantity: "320",
      accepted: "320",
      posted_on: date,
    });
    await command("complete", {
      job_id: job,
      confirmation: "All returns recorded",
    });
    const s = await snapshot();
    expect(s.material_issue_lines).toHaveLength(1);
    expect(s.receipt_allocations).toHaveLength(2);
    expect(Number(s.reconciliation_results[0].excess_loss)).toBe(30);
    expect(Number(s.reconciliation_results[0].exposure)).toBe(10500);
    expect(s.audit_logs.some((x) => x.action === "complete")).toBe(true);
  });
  it("matches invoices and rejects duplicate numbers", async () => {
    const invoice = await command("invoice", {
      job_id: job,
      line_id: line,
      number: "INV1",
      invoice_date: date,
      quantity: "1000",
      rate: "45",
      tax: "900",
    });
    const s = await snapshot();
    expect(Number(s.vendor_invoice_lines[0].exposure)).toBe(3600);
    expect(
      (
        await command("invoice", {
          job_id: job,
          line_id: line,
          number: " inv1 ",
          invoice_date: date,
          quantity: "1000",
          rate: "45",
        })
      ).id,
    ).toBe(invoice.id);
    expect(
      (await snapshot()).discrepancies.some(
        (x) => x.type === "Duplicate invoice",
      ),
    ).toBe(true);
    expect((await snapshot()).vendor_invoices).toHaveLength(1);
    await expect(
      command("invoice_approval", { id: invoice.id, status: "approved" }),
    ).rejects.toThrow(/Review invoice/);
    const discrepancy = s.discrepancies.find(
      (x) => x.type === "Invoice mismatch",
    )!;
    await command("discrepancy", {
      id: discrepancy.id,
      status: "under_review",
      notes: "Contacted vendor",
    });
    expect(
      (await snapshot()).discrepancies.find((x) => x.id === discrepancy.id)
        ?.status,
    ).toBe("under_review");
  });
  it("imports atomically, retains source rows and prevents duplicate uploads", async () => {
    const rows = [
      {
        row_number: 2,
        source: { code: "V-2", name: "Import Vendor" },
        data: { code: "V-2", name: "Import Vendor" },
      },
    ];
    const args = [
      org,
      "vendor",
      "vendors.csv",
      "a".repeat(64),
      JSON.stringify(rows),
    ];
    await localRpc(db, "rf_import_batch", args);
    await expect(localRpc(db, "rf_import_batch", args)).rejects.toThrow(
      /already imported/,
    );
    await expect(
      localRpc(db, "rf_import_batch", [
        org,
        "vendor",
        "bad.csv",
        "b".repeat(64),
        JSON.stringify([
          { row_number: 2, source: {}, data: { code: "V-3", name: "Valid" } },
          {
            row_number: 3,
            source: {},
            data: { code: "V-2", name: "Duplicate" },
          },
        ]),
      ]),
    ).rejects.toThrow(/Row 3/);
    expect((await snapshot()).vendors.some((x) => x.code === "V-3")).toBe(
      false,
    );
    expect(
      (
        await db.query("select * from import_rows where organization_id=$1", [
          org,
        ])
      ).rows,
    ).toHaveLength(1);
  });
  it("snapshots additional material lines in draft orders", async () => {
    let s = await snapshot();
    const j = await command("job", {
      vendor_id: s.vendors[0].id,
      material_id: s.materials[0].id,
      process_id: s.processes[0].id,
      quantity: "100",
      rate: "45",
      allowed_loss: "5",
      allowed_gain: "2",
      billing_basis: "accepted",
      issue_date: date,
      due_date: date,
    });
    await command("job_line", {
      job_id: j.id,
      material_id: s.materials[0].id,
      quantity: "200",
      rate: "50",
      allowed_loss: "4",
      allowed_gain: "2",
      billing_basis: "accepted",
      lot: "Second lot",
    });
    s = await snapshot();
    expect(
      s.job_order_lines.filter((l) => l.job_order_id === j.id),
    ).toHaveLength(2);
    await command("approve", { job_id: j.id });
    await expect(
      command("job_line", {
        job_id: j.id,
        material_id: s.materials[0].id,
        quantity: "200",
        rate: "50",
        allowed_loss: "4",
        allowed_gain: "2",
        billing_basis: "accepted",
      }),
    ).rejects.toThrow(/draft/);
  });
  it("reverses a receipt and reallocates without losing the original history", async () => {
    let s = await snapshot();
    const j = await command("job", {
      vendor_id: s.vendors[0].id,
      material_id: s.materials[0].id,
      process_id: s.processes[0].id,
      quantity: "100",
      rate: "45",
      allowed_loss: "5",
      allowed_gain: "2",
      billing_basis: "accepted",
      issue_date: date,
      due_date: date,
    });
    const l = (await snapshot()).job_order_lines.find(
      (x) => x.job_order_id === j.id,
    )!;
    await command("approve", { job_id: j.id });
    const issue = await command("issue", {
      job_id: j.id,
      line_id: l.id,
      quantity: "100",
      posted_on: date,
    });
    const receipt = await command("receipt", {
      job_id: j.id,
      line_id: l.id,
      quantity: "60",
      accepted: "60",
      posted_on: date,
    });
    s = await snapshot();
    const il = s.material_issue_lines.find((x) => x.issue_id === issue.id)!;
    const rl = s.material_receipt_lines.find(
      (x) => x.receipt_id === receipt.id,
    )!;
    await expect(
      localRpc(db, "rf_reverse_material", [
        org,
        randomUUID(),
        "issue",
        il.id,
        "Typo",
      ]),
    ).rejects.toThrow(/allocated receipts/);
    await localRpc(db, "rf_reverse_material", [
      org,
      randomUUID(),
      "receipt",
      rl.id,
      "Receipt entry correction",
    ]);
    await command("receipt", {
      job_id: j.id,
      line_id: l.id,
      quantity: "100",
      accepted: "100",
      posted_on: date,
    });
    s = await snapshot();
    expect(s.material_reversals.some((x) => x.receipt_line_id === rl.id)).toBe(
      true,
    );
    expect(
      s.material_receipt_lines.filter((x) => x.job_line_id === l.id),
    ).toHaveLength(2);
    expect(
      s.receipt_allocations
        .filter((x) => x.issue_line_id === il.id)
        .map((x) => Number(x.quantity)),
    ).toEqual([60, 100]);
    await command("complete", {
      job_id: j.id,
      confirmation: "All material returned",
    });
    expect(
      Number(
        (await snapshot()).reconciliation_results.find(
          (x) => x.job_line_id === l.id,
        )?.actual_loss,
      ),
    ).toBe(0);
  });
  it("blocks cross-tenant IDs and direct mutations with authenticated RLS", async () => {
    const user = randomUUID();
    await db.query("insert into auth.users values($1,$2)", [
      user,
      "viewer@example.test",
    ]);
    await db.query(
      "insert into organization_members(organization_id,user_id,role) values($1,$2,'viewer')",
      [other, user],
    );
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
      user,
    ]);
    await db.exec("set role authenticated");
    try {
      await expect(localRpc(db, "rf_snapshot", [org])).rejects.toThrow(
        /permission/,
      );
      await expect(
        localRpc(db, "rf_command", [
          other,
          randomUUID(),
          "vendor",
          JSON.stringify({ code: "X", name: "X" }),
        ]),
      ).rejects.toThrow(/permission/);
      expect(
        (await db.query("select * from public.vendors")).rows,
      ).toHaveLength(0);
      await expect(
        db.query("delete from public.material_receipts where id=$1", [receipt]),
      ).rejects.toThrow(/permission/);
    } finally {
      await db.exec("reset role");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        demoUser,
      ]);
    }
    await expect(
      db.query("delete from public.material_receipts where id=$1", [receipt]),
    ).rejects.toThrow(/immutable/);
  });
});
