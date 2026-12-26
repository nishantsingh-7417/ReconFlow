import Link from "next/link";
import {
  ClipboardList,
  ArrowUpFromLine,
  ArrowDownToLine,
  Boxes,
  CalendarClock,
  IndianRupee,
  TriangleAlert,
  ShieldCheck,
  Plus,
  Download,
  RefreshCw,
  ChevronRight,
} from "lucide-react";
import type { Snapshot } from "@/lib/db/types";
import { balances, byUnit } from "@/domain/reconciliation/balances";
import { decimal } from "@/domain/reconciliation/engine";
import { money, quantity, dateLabel, today } from "@/lib/format";
import { Button } from "@/components/ui/button";
import {
  DataTable,
  Panel,
  PageHeading,
  Status,
  TextLink,
  Empty,
} from "@/components/ui/data";
import { Field } from "@/components/ui/form";
import { MaterialChart } from "./chart";
import { can } from "@/domain/permissions/roles";

type Filters = {
  vendor?: string;
  process?: string;
  from?: string;
  to?: string;
  unit?: string;
};
export function Dashboard({ s, filters }: { s: Snapshot; filters: Filters }) {
  const jobs = s.job_orders.filter(
    (j) =>
      (!filters.vendor || j.vendor_id === filters.vendor) &&
      (!filters.process || j.process_id === filters.process) &&
      (!filters.from || j.issue_date >= filters.from) &&
      (!filters.to || j.issue_date <= filters.to),
  );
  const jobIds = new Set(jobs.map((j) => j.id));
  const rows = balances(s).filter(
    (x) => jobIds.has(x.job.id) && (!filters.unit || x.unit === filters.unit),
  );
  const active = jobs.filter(
    (j) =>
      !["draft", "cancelled", "reconciled", "closed", "disputed"].includes(
        j.status,
      ) && !j.completed_at,
  );
  const overdue = active.filter((j) => j.due_date < today());
  const exceptions = s.discrepancies.filter(
    (x) =>
      jobIds.has(x.job_order_id) &&
      !["resolved", "accepted", "dismissed"].includes(x.status),
  );
  const invoiceExceptions = exceptions.filter((x) =>
    ["Invoice mismatch", "Duplicate invoice"].includes(x.type),
  );
  const formatUnits = (
    value: (row: (typeof rows)[number]) => ReturnType<typeof decimal>,
  ) =>
    byUnit(rows, (x) => x.unit, value)
      .map(([u, v]) => quantity(v) + " " + u)
      .join(" · ") || "0";
  const issued = formatUnits((x) => x.issued.plus(x.reworkIssued)),
    received = formatUnits((x) => x.received),
    pending = formatUnits((x) => x.outstanding);
  const loss = rows.reduce((v, r) => v.plus(r.exposure ?? 0), decimal());
  const approvals =
    jobs.filter((j) => j.status === "draft").length +
    s.vendor_invoices.filter(
      (i) => jobIds.has(i.job_order_id) && i.approval_status === "pending",
    ).length;
  const metrics = [
    {
      label: "Active job orders",
      value: String(active.length),
      caption: "Approved and in progress",
      icon: ClipboardList,
      href: "jobs?status=active",
    },
    {
      label: "Material issued",
      value: issued,
      caption: "Across selected job orders",
      icon: ArrowUpFromLine,
      href: "issues",
    },
    {
      label: "Material received",
      value: received,
      caption: "Physical receipts",
      icon: ArrowDownToLine,
      href: "receipts",
    },
    {
      label: "Material pending",
      value: pending,
      caption: "Outstanding with vendors",
      icon: Boxes,
      href: "reconciliation?status=open",
    },
    {
      label: "Overdue job orders",
      value: String(overdue.length),
      caption: "Past expected delivery",
      icon: CalendarClock,
      href: "jobs?status=overdue",
      warning: true,
    },
    {
      label: "Excess loss exposure",
      value: money(loss),
      caption: "Confirmed completions",
      icon: IndianRupee,
      href: "reconciliation?status=excess",
      warning: true,
    },
    {
      label: "Invoice discrepancies",
      value: String(invoiceExceptions.length),
      caption: "Awaiting review",
      icon: TriangleAlert,
      href: "discrepancies?type=invoice",
      warning: true,
    },
    {
      label: "Pending approvals",
      value: String(approvals),
      caption: "Orders and invoices",
      icon: ShieldCheck,
      href: "jobs?status=draft",
    },
  ];
  const selectedUnit = filters.unit ?? rows[0]?.unit ?? "kg";
  const chartLines = new Set(
    rows.filter((x) => x.unit === selectedUnit).map((x) => x.line.id),
  );
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - 5 + i);
    return {
      key: d.toISOString().slice(0, 7),
      month: d.toLocaleString("en-IN", { month: "short" }),
      issued: decimal(),
      received: decimal(),
    };
  });
  for (const x of s.material_issue_lines.filter(
    (x) =>
      chartLines.has(x.job_line_id) &&
      !s.material_reversals.some((r) => r.issue_line_id === x.id),
  )) {
    const head = s.material_issues.find((h) => h.id === x.issue_id);
    const month = months.find((m) => m.key === head?.posted_on.slice(0, 7));
    if (month) month.issued = month.issued.plus(x.quantity);
  }
  for (const x of s.material_receipt_lines.filter(
    (x) =>
      chartLines.has(x.job_line_id) &&
      !s.material_reversals.some((r) => r.receipt_line_id === x.id),
  )) {
    const head = s.material_receipts.find((h) => h.id === x.receipt_id);
    const month = months.find((m) => m.key === head?.posted_on.slice(0, 7));
    if (month) month.received = month.received.plus(x.quantity);
  }
  const vendorPending = s.vendors
    .map((v) => ({
      vendor: v,
      totals: byUnit(
        rows.filter((x) => x.job.vendor_id === v.id && x.outstanding.gt(0)),
        (x) => x.unit,
        (x) => x.outstanding,
      ),
    }))
    .filter((v) => v.totals.length);
  const name = (id: string) => s.vendors.find((v) => v.id === id)?.name ?? "—";
  const recent = [...jobs]
    .sort((a, b) => b.issue_date.localeCompare(a.issue_date))
    .slice(0, 7);
  return (
    <>
      <PageHeading
        title="Dashboard"
        description={"Operational overview · " + s.organization.name}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/app/dashboard">
                <RefreshCw size={15} /> Refresh
              </Link>
            </Button>
            <Button asChild variant="outline">
              <a href="/api/export?format=xlsx&report=reconciliation">
                <Download size={15} /> Export
              </a>
            </Button>
            {can.job(s.role) && (
              <Button asChild>
                <Link href="/app/jobs?new=1">
                  <Plus size={17} /> Create Job Work Order
                </Link>
              </Button>
            )}
          </>
        }
      />
      <form className="filters" action="/app/dashboard">
        <Field name="from" label="From date" type="date" value={filters.from} />
        <Field name="to" label="To date" type="date" value={filters.to} />
        <Field
          name="vendor"
          label="Vendor"
          value={filters.vendor}
          options={s.vendors.map((v) => ({ value: v.id, label: v.name }))}
        />
        <Field
          name="process"
          label="Process"
          value={filters.process}
          options={s.processes.map((p) => ({ value: p.id, label: p.name }))}
        />
        <Field
          name="unit"
          label="Unit"
          value={filters.unit}
          options={s.units.map((u) => ({ value: u.code, label: u.code }))}
        />
        <Button type="submit" variant="outline">
          Apply filters
        </Button>
      </form>
      <div className="kpi-grid">
        {metrics.map((m) => (
          <Link className="kpi" href={"/app/" + m.href} key={m.label}>
            <div className="kpi-top">
              <span>{m.label}</span>
              <span
                className={
                  "kpi-icon " +
                  (m.warning ? "!bg-amber-50 !text-amber-600" : "")
                }
              >
                <m.icon size={16} />
              </span>
            </div>
            <div
              className={"kpi-value " + (m.value.length > 15 ? "multi" : "")}
            >
              {m.value}
            </div>
            <div className="kpi-caption">{m.caption}</div>
          </Link>
        ))}
      </div>
      <div className="subsection">
        Material movement{" "}
        <span className="text-xs font-normal text-slate-500">
          Last 6 months
        </span>
      </div>
      <div className="dashboard-grid">
        <Panel
          title="Issued vs. received"
          description={"Monthly physical movements · " + selectedUnit}
          action={
            <div className="text-xs flex gap-3 text-slate-500">
              <span className="flex items-center gap-1.5">
                <i className="w-2 h-2 rounded-sm bg-blue-600" />
                Issued
              </span>
              <span className="flex items-center gap-1.5">
                <i className="w-2 h-2 rounded-sm bg-blue-300" />
                Received
              </span>
            </div>
          }
        >
          {rows.length ? (
            <MaterialChart
              unit={selectedUnit}
              data={months.map((m) => ({
                month: m.month,
                issued: m.issued.toNumber(),
                received: m.received.toNumber(),
              }))}
            />
          ) : (
            <Empty heading="No material movement" />
          )}
        </Panel>
        <Panel
          title="Job order status"
          description="Current distribution"
          action={<TextLink href="/app/jobs">View all</TextLink>}
        >
          <div className="panel-body space-y-3">
            {jobs.length ? (
              Object.entries(
                jobs.reduce<Record<string, number>>((a, j) => {
                  a[j.status] = (a[j.status] ?? 0) + 1;
                  return a;
                }, {}),
              )
                .sort((a, b) => b[1] - a[1])
                .slice(0, 6)
                .map(([status, count]) => (
                  <Link
                    className="block"
                    key={status}
                    href={"/app/jobs?status=" + status}
                  >
                    <div className="flex justify-between items-center text-xs mb-1.5">
                      <span className="capitalize text-slate-600">
                        {status.replaceAll("_", " ")}
                      </span>
                      <strong>{count}</strong>
                    </div>
                    <div className="h-2 bg-slate-100 rounded">
                      <div
                        className="h-2 rounded bg-blue-500"
                        style={{ width: (count / jobs.length) * 100 + "%" }}
                      />
                    </div>
                  </Link>
                ))
            ) : (
              <Empty heading="No job orders" />
            )}
          </div>
        </Panel>
      </div>
      <div className="subsection">
        Requires attention{" "}
        <Link className="text-link text-xs" href="/app/discrepancies">
          Discrepancy center <ChevronRight size={14} />
        </Link>
      </div>
      <div className="dashboard-grid">
        <Panel
          title="High-priority discrepancies"
          description={exceptions.length + " open exceptions"}
        >
          <DataTable
            headers={["Reference", "Issue", "Exposure", "Status"]}
            rows={exceptions
              .sort((a, b) => decimal(b.exposure).comparedTo(a.exposure))
              .slice(0, 5)
              .map((x) => [
                <TextLink
                  key={x.id}
                  href={"/app/discrepancies?selected=" + x.id}
                >
                  {x.reference}
                </TextLink>,
                x.type,
                money(x.exposure),
                <Status key={x.id} value={x.severity} />,
              ])}
            empty="No open discrepancies"
          />
        </Panel>
        <Panel
          title="Overdue job orders"
          description="Delivery dates requiring follow-up"
        >
          <DataTable
            headers={["Order", "Vendor", "Due date"]}
            rows={overdue.slice(0, 5).map((j) => [
              <TextLink key={j.id} href={"/app/jobs/" + j.id}>
                {j.number}
              </TextLink>,
              name(j.vendor_id),
              <span key={j.id} className="text-red-600">
                {dateLabel(j.due_date)}
              </span>,
            ])}
            empty="No overdue orders"
          />
        </Panel>
      </div>
      <div className="subsection">Operations</div>
      <div className="dashboard-grid">
        <Panel
          title="Recent job orders"
          action={<TextLink href="/app/jobs">View orders</TextLink>}
        >
          <DataTable
            headers={["Job order", "Vendor", "Delivery", "Status"]}
            rows={recent.map((j) => [
              <TextLink key={j.id} href={"/app/jobs/" + j.id}>
                {j.number}
              </TextLink>,
              name(j.vendor_id),
              dateLabel(j.due_date),
              <Status key={j.id} value={j.status} />,
            ])}
          />
        </Panel>
        <Panel
          title="Material pending by vendor"
          action={
            <TextLink href="/app/reconciliation?status=open">
              View balances
            </TextLink>
          }
        >
          <DataTable
            headers={["Vendor", "Pending quantity"]}
            rows={vendorPending
              .slice(0, 7)
              .map((v) => [
                v.vendor.name,
                v.totals.map(([u, q]) => quantity(q) + " " + u).join(" · "),
              ])}
            empty="No pending material"
          />
        </Panel>
      </div>
    </>
  );
}
