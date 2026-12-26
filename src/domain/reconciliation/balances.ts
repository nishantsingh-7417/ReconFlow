import Decimal from "decimal.js";
import type { Snapshot, JobLine } from "@/lib/db/types";
import { reconcileMaterial, decimal } from "./engine";

export function lineBalance(s: Snapshot, line: JobLine) {
  const issues = s.material_issue_lines.filter(
    (x) =>
      x.job_line_id === line.id &&
      !(s.material_reversals ?? []).some((r) => r.issue_line_id === x.id),
  );
  const receipts = s.material_receipt_lines.filter(
    (x) =>
      x.job_line_id === line.id &&
      !(s.material_reversals ?? []).some((r) => r.receipt_line_id === x.id),
  );
  const inspections = s.quality_inspections.filter((x) =>
    receipts.some((r) => r.id === x.receipt_line_id),
  );
  const sum = <T>(rows: T[], field: (row: T) => Decimal.Value) =>
    rows.reduce((total, row) => total.plus(field(row)), decimal());
  const issued = sum(
    issues.filter((x) => x.movement_type === "issue"),
    (x) => x.quantity,
  );
  const reworkIssued = sum(
    issues.filter((x) => x.movement_type === "rework_issue"),
    (x) => x.quantity,
  );
  const physicallyReceived = sum(receipts, (x) => x.quantity);
  const accepted = sum(receipts, (x) => x.accepted).plus(
    sum(inspections, (x) => x.accepted),
  );
  const rejected = sum(receipts, (x) => x.rejected).plus(
    sum(inspections, (x) => x.rejected),
  );
  const reworkClassified = sum(receipts, (x) => x.rework).plus(
    sum(inspections, (x) => x.rework),
  );
  const pendingInspection = sum(receipts, (x) => x.pending_inspection).minus(
    sum(inspections, (x) =>
      decimal(x.accepted).plus(x.rejected).plus(x.rework),
    ),
  );
  const returnedUnused = sum(receipts, (x) => x.unused);
  const returnedScrap = sum(receipts, (x) => x.scrap);
  const job = s.job_orders.find((x) => x.id === line.job_order_id)!;
  const unit = s.units.find((x) => x.id === line.unit_id)?.code ?? "";
  const flow = reconcileMaterial({
    issued,
    physicallyReceived,
    returnedUnused,
    returnedScrap,
    reworkIssued,
    pendingInspection,
    rejected,
    reworkClassified,
    allowedLossPercent: line.allowed_loss,
    materialValue: line.material_value,
    completed: !!job.completed_at,
    unit,
  });
  return {
    ...flow,
    accepted,
    reworkIssued,
    reworkClassified,
    pendingInspection,
    unit,
    job,
    line,
  };
}
export function balances(s: Snapshot) {
  return s.job_order_lines.map((line) => lineBalance(s, line));
}
export function byUnit<T>(
  rows: T[],
  unit: (row: T) => string,
  value: (row: T) => Decimal.Value,
) {
  const totals = new Map<string, Decimal>();
  for (const row of rows)
    totals.set(
      unit(row),
      (totals.get(unit(row)) ?? decimal()).plus(value(row)),
    );
  return Array.from(totals.entries());
}
