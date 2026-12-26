import { balances } from "@/domain/reconciliation/balances";
import type { Snapshot } from "@/lib/db/types";
import { quantity, money, dateLabel } from "@/lib/format";
import { PageHeading, Panel, DataTable, TextLink } from "@/components/ui/data";
import { Button } from "@/components/ui/button";
import { Download, FileText } from "lucide-react";
import { Field } from "@/components/ui/form";
import { options } from "@/features/masters/masters";
export const reports = [
  ["outstanding", "Vendor-wise outstanding material"],
  ["jobs", "Job order summary"],
  ["issues", "Material issue register"],
  ["receipts", "Material receipt register"],
  ["reconciliation", "Material reconciliation"],
  ["loss", "Excess loss report"],
  ["process_loss", "Process-wise loss"],
  ["invoices", "Vendor invoice reconciliation"],
  ["discrepancies", "Discrepancy summary"],
  ["ageing", "Pending material ageing"],
  ["quality", "Rejected material"],
  ["rework", "Rework report"],
  ["ledger", "Material ledger"],
] as const;
export function Reports({
  s,
  params,
}: {
  s: Snapshot;
  params: Record<string, string | undefined>;
}) {
  const rows = balances(s).filter(
    (r) =>
      (!params.vendor || r.job.vendor_id === params.vendor) &&
      (!params.process || r.job.process_id === params.process) &&
      (!params.unit || r.unit === params.unit) &&
      (!params.from || r.job.issue_date >= params.from) &&
      (!params.to || r.job.issue_date <= params.to),
  );
  const suffix = new URLSearchParams(
    Object.entries(params).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  ).toString();
  return (
    <>
      <PageHeading
        title="Reports"
        description="Export operational transaction registers and reconciliation calculations."
      />
      <form className="filters" action="/app/reports">
        <Field name="from" label="From date" type="date" value={params.from} />
        <Field name="to" label="To date" type="date" value={params.to} />
        <Field
          name="vendor"
          label="Vendor"
          options={options(s.vendors, (v) => v.name)}
          value={params.vendor}
        />
        <Field
          name="process"
          label="Process"
          options={options(s.processes, (p) => p.name)}
          value={params.process}
        />
        <Field
          name="unit"
          label="Unit"
          options={s.units.map((u) => ({ value: u.code, label: u.code }))}
          value={params.unit}
        />
        <Button type="submit" variant="outline">
          Apply filters
        </Button>
      </form>
      <Panel title="Available reports" className="mb-4">
        <DataTable
          headers={["Report", "Download Excel", "Download PDF"]}
          rows={reports
            .filter(
              ([key]) =>
                key !== "invoices" ||
                ["owner", "admin", "accountant"].includes(s.role),
            )
            .map(([key, label]) => [
              label,
              <a
                className="text-link"
                key={key + "x"}
                href={"/api/export?report=" + key + "&format=xlsx&" + suffix}
              >
                <Download size={15} /> Excel
              </a>,
              <a
                className="text-link"
                key={key + "p"}
                href={"/api/export?report=" + key + "&format=pdf&" + suffix}
              >
                <FileText size={15} /> PDF
              </a>,
            ])}
        />
      </Panel>
      <Panel title="Filtered reconciliation preview">
        <DataTable
          headers={[
            "Job order",
            "Date",
            "Unit",
            "Pending",
            "Excess loss",
            "Exposure",
          ]}
          rows={rows.map((r) => [
            <TextLink key={r.line.id} href={"/app/jobs/" + r.job.id}>
              {r.job.number}
            </TextLink>,
            dateLabel(r.job.issue_date),
            r.unit,
            quantity(r.outstanding),
            r.excessLoss ? quantity(r.excessLoss) : "—",
            r.exposure ? money(r.exposure) : "—",
          ])}
        />
      </Panel>
    </>
  );
}
