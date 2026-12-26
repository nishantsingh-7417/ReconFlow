import { randomUUID } from "node:crypto";
import Link from "next/link";
import { Download, Plus } from "lucide-react";
import { decimal } from "@/domain/reconciliation/engine";
import type { Snapshot } from "@/lib/db/types";
import { quantity, money, dateLabel, title } from "@/lib/format";
import {
  PageHeading,
  Panel,
  DataTable,
  TextLink,
  Status,
} from "@/components/ui/data";
import { Button } from "@/components/ui/button";
import { ActionForm, Field, Hidden } from "@/components/ui/form";
import { can } from "@/domain/permissions/roles";

export function Registers({ s, module }: { s: Snapshot; module: string }) {
  const job = (id: string) => s.job_orders.find((x) => x.id === id);
  const line = (id: string) => s.job_order_lines.find((x) => x.id === id);
  const jobLink = (id: string) => (
    <TextLink href={"/app/jobs/" + id}>{job(id)?.number ?? "—"}</TextLink>
  );
  const unit = (id: string) =>
    s.units.find((u) => u.id === line(id)?.unit_id)?.code ?? "";
  const titles: Record<string, string> = {
    issues: "Material Issues",
    receipts: "Material Receipts",
    ledger: "Material Ledger",
    quality: "Quality Inspection",
    rework: "Returns & Rework",
  };
  let table: React.ReactNode;
  if (module === "issues")
    table = (
      <DataTable
        headers={[
          "Challan",
          "Job order",
          "Date",
          "Material",
          "Quantity",
          "Document",
        ]}
        rows={s.material_issue_lines.map((l) => {
          const h = s.material_issues.find((x) => x.id === l.issue_id)!;
          return [
            h.number,
            jobLink(h.job_order_id),
            dateLabel(h.posted_on),
            s.materials.find((m) => m.id === line(l.job_line_id)?.material_id)
              ?.name,
            quantity(l.quantity) + " " + unit(l.job_line_id),
            <a
              key={l.id}
              className="text-link"
              href={"/api/export?format=pdf&report=challan&id=" + h.id}
            >
              Download PDF
            </a>,
          ];
        })}
      />
    );
  else if (module === "receipts")
    table = (
      <DataTable
        headers={[
          "Receipt",
          "Job order",
          "Date",
          "Physical",
          "Accepted",
          "Rejected",
          "Pending inspection",
        ]}
        rows={s.material_receipt_lines.map((l) => {
          const h = s.material_receipts.find((x) => x.id === l.receipt_id)!;
          return [
            h.number,
            jobLink(h.job_order_id),
            dateLabel(h.posted_on),
            quantity(l.quantity) + " " + unit(l.job_line_id),
            quantity(l.accepted),
            quantity(l.rejected),
            quantity(l.pending_inspection),
          ];
        })}
      />
    );
  else if (module === "ledger")
    table = (
      <DataTable
        headers={[
          "Date",
          "Job order",
          "Movement",
          "Material",
          "Signed quantity",
          "Source reference",
        ]}
        rows={[...s.material_ledger]
          .sort(
            (a, b) =>
              b.posted_on.localeCompare(a.posted_on) ||
              b.created_at.localeCompare(a.created_at),
          )
          .map((l) => [
            dateLabel(l.posted_on),
            jobLink(line(l.job_line_id)?.job_order_id ?? ""),
            title(l.movement_type),
            s.materials.find((m) => m.id === line(l.job_line_id)?.material_id)
              ?.name,
            quantity(l.quantity) + " " + unit(l.job_line_id),
            l.source_id.slice(0, 8),
          ])}
      />
    );
  else if (module === "quality")
    table = (
      <DataTable
        headers={[
          "Receipt",
          "Job order",
          "Accepted",
          "Rejected",
          "Rework",
          "Awaiting inspection",
          "Action",
        ]}
        rows={s.material_receipt_lines.map((l) => {
          const h = s.material_receipts.find((x) => x.id === l.receipt_id)!;
          const inspections = s.quality_inspections.filter(
            (i) => i.receipt_line_id === l.id,
          );
          const accepted = inspections.reduce(
            (a, i) => a.plus(i.accepted),
            decimal(l.accepted),
          );
          const rejected = inspections.reduce(
            (a, i) => a.plus(i.rejected),
            decimal(l.rejected),
          );
          const rework = inspections.reduce(
            (a, i) => a.plus(i.rework),
            decimal(l.rework),
          );
          const pending = inspections.reduce(
            (a, i) => a.minus(i.accepted).minus(i.rejected).minus(i.rework),
            decimal(l.pending_inspection),
          );
          return [
            h.number,
            jobLink(h.job_order_id),
            quantity(accepted),
            quantity(rejected),
            quantity(rework),
            quantity(pending),
            <Link
              className="text-link"
              key={l.id}
              href={"/app/jobs/" + h.job_order_id}
            >
              {pending.gt(0) ? "Inspect" : "View"}
            </Link>,
          ];
        })}
      />
    );
  else
    table = (
      <DataTable
        headers={["Date", "Job order", "Movement", "Quantity"]}
        rows={s.material_ledger
          .filter((l) =>
            [
              "unused_return",
              "scrap_return",
              "rework_issue",
              "rework_receipt",
            ].includes(l.movement_type),
          )
          .map((l) => [
            dateLabel(l.posted_on),
            jobLink(line(l.job_line_id)?.job_order_id ?? ""),
            title(l.movement_type),
            quantity(l.quantity) + " " + unit(l.job_line_id),
          ])}
      />
    );
  return (
    <>
      <PageHeading
        title={titles[module]}
        description="Trace posted material transactions to their underlying job orders."
        actions={
          <>
            <Button asChild variant="outline">
              <a href={"/api/export?report=" + module + "&format=xlsx"}>
                <Download size={15} /> Export
              </a>
            </Button>
            <Button asChild>
              <Link href="/app/jobs">
                <Plus size={16} /> Open job orders
              </Link>
            </Button>
          </>
        }
      />
      <Panel title={titles[module]}>{table}</Panel>
    </>
  );
}
export function Invoices({
  s,
  params,
}: {
  s: Snapshot;
  params: Record<string, string | undefined>;
}) {
  if (!can.finance(s.role))
    return (
      <PageHeading
        title="Invoice Reconciliation"
        description="Your role does not have access to vendor invoices."
      />
    );
  const selected = s.vendor_invoices.find((i) => i.id === params.selected),
    l = s.vendor_invoice_lines.find((x) => x.invoice_id === selected?.id);
  return (
    <>
      <PageHeading
        title="Invoice Reconciliation"
        description="Match vendor invoices against commercial terms, accepted material and prior billing."
        actions={
          <>
            <Button asChild variant="outline">
              <a href="/api/export?report=invoices&format=xlsx">
                <Download size={16} /> Export
              </a>
            </Button>
            <Button asChild>
              <Link href="/app/jobs">
                <Plus size={15} /> Record from job order
              </Link>
            </Button>
          </>
        }
      />
      <div className={selected ? "two-column" : "space-y-4"}>
        <Panel title="Vendor invoices">
          <DataTable
            headers={[
              "Invoice",
              "Vendor",
              "Job",
              "Date",
              "Billed pre-tax",
              "Expected",
              "Exposure",
              "Status",
            ]}
            rows={s.vendor_invoices.map((i) => {
              const l = s.vendor_invoice_lines.find(
                (x) => x.invoice_id === i.id,
              )!;
              return [
                <TextLink key={i.id} href={"/app/invoices?selected=" + i.id}>
                  {i.number}
                </TextLink>,
                s.vendors.find((x) => x.id === i.vendor_id)?.name,
                <TextLink key={i.id + "j"} href={"/app/jobs/" + i.job_order_id}>
                  {s.job_orders.find((x) => x.id === i.job_order_id)?.number}
                </TextLink>,
                dateLabel(i.invoice_date),
                money(l.pretax),
                money(l.expected),
                money(l.exposure),
                <Status key={i.id} value={i.approval_status} />,
              ];
            })}
          />
        </Panel>
        {selected && l && (
          <Panel
            title={selected.number}
            action={
              <Link className="text-link" href="/app/invoices">
                Close
              </Link>
            }
          >
            <div className="panel-body space-y-4">
              <dl className="details-grid">
                {[
                  ["Billed quantity", quantity(l.quantity)],
                  ["Rate", money(l.billed_rate)],
                  ["Expected pre-tax", money(l.expected)],
                  ["Billed pre-tax", money(l.pretax)],
                  ["Tax", money(l.tax)],
                  ["Potential overbilling", money(l.exposure)],
                ].map(([key, v]) => (
                  <div key={key}>
                    <dt>{key}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              {l.flags.length > 0 && (
                <div className="feedback error">{l.flags.join(" · ")}</div>
              )}
              {can.approve(s.role) &&
                selected.approval_status === "pending" && (
                  <ActionForm
                    organizationId={s.organization.id}
                    requestId={randomUUID()}
                    action="invoice_approval"
                    submit="Save decision"
                  >
                    <Hidden name="id" value={selected.id} />
                    <Field
                      name="status"
                      label="Approval decision"
                      options={[
                        { value: "approved", label: "Approve" },
                        { value: "rejected", label: "Reject" },
                      ]}
                      required
                    />
                  </ActionForm>
                )}
            </div>
          </Panel>
        )}
      </div>
    </>
  );
}
export function Discrepancies({
  s,
  params,
}: {
  s: Snapshot;
  params: Record<string, string | undefined>;
}) {
  const visible = s.discrepancies.filter(
    (x) =>
      (!params.type ||
        (params.type === "invoice" &&
          ["Invoice mismatch", "Duplicate invoice"].includes(x.type))) &&
      (!params.status || x.status === params.status),
  );
  const selected = s.discrepancies.find((x) => x.id === params.selected);
  return (
    <>
      <PageHeading
        title="Discrepancy Center"
        description="Investigate exceptions, document evidence and record resolution decisions."
        actions={
          <Button asChild variant="outline">
            <a href="/api/export?report=discrepancies&format=xlsx">
              <Download size={15} /> Export
            </a>
          </Button>
        }
      />
      <form action="/app/discrepancies" className="filters">
        <Field
          name="status"
          label="Status"
          value={params.status}
          options={[
            "open",
            "under_review",
            "awaiting_vendor",
            "accepted",
            "resolved",
            "dismissed",
            "reopened",
          ].map((value) => ({ value, label: title(value) }))}
        />
        <Button variant="outline" type="submit">
          Filter
        </Button>
      </form>
      <div className={selected ? "two-column" : "space-y-4"}>
        <Panel title="Exceptions" description={visible.length + " records"}>
          <DataTable
            headers={[
              "Reference",
              "Type",
              "Job order",
              "Severity",
              "Exposure",
              "Status",
            ]}
            rows={visible.map((x) => [
              <TextLink key={x.id} href={"/app/discrepancies?selected=" + x.id}>
                {x.reference}
              </TextLink>,
              x.type,
              <TextLink key={x.id + "j"} href={"/app/jobs/" + x.job_order_id}>
                {s.job_orders.find((j) => j.id === x.job_order_id)?.number}
              </TextLink>,
              <Status key={x.id + "s"} value={x.severity} />,
              money(x.exposure),
              <Status key={x.id + "st"} value={x.status} />,
            ])}
          />
        </Panel>
        {selected && (
          <Panel
            title={selected.reference + " · " + selected.type}
            action={
              <Link className="text-link" href="/app/discrepancies">
                Close
              </Link>
            }
          >
            <div className="panel-body space-y-4">
              <Status value={selected.status} />
              <p className="text-sm text-slate-600">{selected.explanation}</p>
              <dl className="details-grid">
                {[
                  [
                    "Expected",
                    selected.expected === null
                      ? "—"
                      : quantity(selected.expected),
                  ],
                  [
                    "Actual",
                    selected.actual === null ? "—" : quantity(selected.actual),
                  ],
                  ["Potential exposure", money(selected.exposure)],
                ].map(([key, v]) => (
                  <div key={key}>
                    <dt>{key}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              <TextLink href={"/app/jobs/" + selected.job_order_id}>
                View source job and evidence
              </TextLink>
              {selected.resolution_notes && (
                <p className="text-xs text-slate-500">
                  Latest notes: {selected.resolution_notes}
                </p>
              )}
              {can.review(s.role) && (
                <>
                  <ActionForm
                    organizationId={s.organization.id}
                    requestId={randomUUID()}
                    action="discrepancy"
                    submit="Update review"
                  >
                    <Hidden name="id" value={selected.id} />
                    <Field
                      name="status"
                      label="Review status"
                      value={selected.status}
                      options={[
                        "open",
                        "under_review",
                        "awaiting_vendor",
                        "accepted",
                        "resolved",
                        "dismissed",
                        "reopened",
                      ].map((value) => ({ value, label: title(value) }))}
                      required
                    />
                    <Field
                      name="notes"
                      label="Review or resolution notes"
                      type="textarea"
                      required
                    />
                  </ActionForm>
                  <div className="border-t border-slate-200 pt-4">
                    <ActionForm
                      organizationId={s.organization.id}
                      requestId={randomUUID()}
                      action="comment"
                      submit="Add comment"
                    >
                      <Hidden name="id" value={selected.id} />
                      <Field
                        name="body"
                        label="Comment"
                        type="textarea"
                        required
                      />
                    </ActionForm>
                    {s.discrepancy_comments
                      .filter((c) => c.discrepancy_id === selected.id)
                      .map((c) => (
                        <div
                          className="bg-slate-50 rounded p-2 mt-2 text-xs"
                          key={c.id}
                        >
                          {c.body}
                          <small className="block text-slate-500 mt-1">
                            {dateLabel(c.created_at)}
                          </small>
                        </div>
                      ))}
                  </div>
                </>
              )}
            </div>
          </Panel>
        )}
      </div>
    </>
  );
}
export function SearchResults({ s, q }: { s: Snapshot; q: string }) {
  const query = q.toLowerCase();
  return (
    <>
      <PageHeading
        title="Search"
        description={
          q
            ? "Results for " + q
            : "Enter a vendor, job number or material name."
        }
      />
      <Panel title="Matching records">
        <DataTable
          headers={["Type", "Reference", "Name / detail"]}
          rows={
            q
              ? [
                  ...s.job_orders
                    .filter((j) => j.number.toLowerCase().includes(query))
                    .map((j) => [
                      "Job order",
                      <TextLink key={j.id} href={"/app/jobs/" + j.id}>
                        {j.number}
                      </TextLink>,
                      s.vendors.find((v) => v.id === j.vendor_id)?.name,
                    ]),
                  ...s.vendors
                    .filter((v) =>
                      (v.name + " " + v.code).toLowerCase().includes(query),
                    )
                    .map((v) => [
                      "Vendor",
                      v.code,
                      <TextLink key={v.id} href={"/app/vendors?edit=" + v.id}>
                        {v.name}
                      </TextLink>,
                    ]),
                  ...s.materials
                    .filter((m) =>
                      (m.name + " " + m.code).toLowerCase().includes(query),
                    )
                    .map((m) => [
                      "Material",
                      m.code,
                      <TextLink key={m.id} href={"/app/materials?edit=" + m.id}>
                        {m.name}
                      </TextLink>,
                    ]),
                ]
              : []
          }
        />
      </Panel>
    </>
  );
}
