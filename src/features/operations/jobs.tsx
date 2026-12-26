import { randomUUID } from "node:crypto";
import Link from "next/link";
import { Plus, Download, ArrowLeft, FileText } from "lucide-react";
import type { Snapshot, Job } from "@/lib/db/types";
import { can } from "@/domain/permissions/roles";
import { balances, lineBalance } from "@/domain/reconciliation/balances";
import { decimal } from "@/domain/reconciliation/engine";
import { money, quantity, dateLabel, title, today } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { ActionForm, Field, Hidden } from "@/components/ui/form";
import {
  PageHeading,
  Panel,
  DataTable,
  Status,
  TextLink,
} from "@/components/ui/data";
import { billingOptions, options } from "@/features/masters/masters";

const jobStatus = [
  "draft",
  "approved",
  "partially_issued",
  "issued",
  "in_process",
  "partially_received",
  "awaiting_inspection",
  "awaiting_reconciliation",
  "disputed",
  "reconciled",
  "closed",
  "cancelled",
];
const numberField = { type: "number", step: "0.000001", min: "0" } as const;
export function JobList({
  s,
  params,
}: {
  s: Snapshot;
  params: Record<string, string | undefined>;
}) {
  const open = params.new === "1" && can.job(s.role),
    q = (params.q ?? "").toLowerCase();
  const filtered = s.job_orders
    .filter(
      (j) =>
        (!q ||
          [
            j.number,
            s.vendors.find((v) => v.id === j.vendor_id)?.name,
            s.processes.find((p) => p.id === j.process_id)?.name,
          ]
            .join(" ")
            .toLowerCase()
            .includes(q)) &&
        (!params.status ||
          (params.status === "active" &&
            !j.completed_at &&
            !["draft", "cancelled"].includes(j.status)) ||
          (params.status === "overdue" &&
            !j.completed_at &&
            !["draft", "cancelled"].includes(j.status) &&
            j.due_date < today()) ||
          j.status === params.status) &&
        (!params.vendor || j.vendor_id === params.vendor),
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  return (
    <>
      <PageHeading
        title="Job Work Orders"
        description="Create, approve and track outsourced manufacturing orders."
        actions={
          <>
            <Button variant="outline" asChild>
              <a href="/api/export?report=jobs&format=xlsx">
                <Download size={15} /> Export
              </a>
            </Button>
            {can.job(s.role) && (
              <Button asChild>
                <Link href="/app/jobs?new=1">
                  <Plus size={16} /> Create Job Work Order
                </Link>
              </Button>
            )}
          </>
        }
      />
      <form action="/app/jobs" className="filters">
        <Field
          name="q"
          label="Search"
          value={params.q}
          placeholder="Job number or vendor"
        />
        <Field
          name="status"
          label="Status"
          options={["active", "overdue", ...jobStatus].map((value) => ({
            value,
            label: title(value),
          }))}
          value={params.status}
        />
        <Field
          name="vendor"
          label="Vendor"
          options={options(s.vendors, (v) => v.name)}
          value={params.vendor}
        />
        <Button variant="outline" type="submit">
          Filter
        </Button>
      </form>
      {open && (
        <Panel
          className="mb-4"
          title="New job work order"
          description="Commercial terms are snapshotted when the order is saved."
          action={
            <Link href="/app/jobs" className="text-link">
              Close
            </Link>
          }
        >
          <div className="panel-body">
            <ActionForm
              action="job"
              organizationId={s.organization.id}
              requestId={randomUUID()}
              submit="Create job order"
              successHref="/app/jobs/:id"
            >
              <div className="form-grid three">
                <Field
                  name="vendor_id"
                  label="Vendor"
                  options={options(
                    s.vendors.filter((v) => !v.archived),
                    (v) => v.name,
                  )}
                  required
                />
                <Field
                  name="process_id"
                  label="Process"
                  options={options(
                    s.processes.filter((p) => !p.archived),
                    (p) => p.name,
                  )}
                  required
                />
                <Field
                  name="material_id"
                  label="Material"
                  options={options(
                    s.materials.filter((m) => !m.archived),
                    (m) =>
                      m.name +
                      " · " +
                      s.units.find((u) => u.id === m.unit_id)?.code,
                  )}
                  required
                />
                <Field
                  name="quantity"
                  label="Planned quantity (base unit)"
                  {...numberField}
                  required
                />
                <Field
                  name="rate"
                  label="Processing rate (₹)"
                  {...numberField}
                  value="45"
                  required
                />
                <Field
                  name="billing_basis"
                  label="Billing basis"
                  options={billingOptions.filter(
                    (x) => x.value !== "approved_operation",
                  )}
                  value="accepted"
                  required
                />
                <Field
                  name="agreement_id"
                  label="Rate agreement (optional)"
                  options={options(
                    s.rate_agreements,
                    (a) =>
                      s.vendors.find((v) => v.id === a.vendor_id)?.name +
                      " · " +
                      s.materials.find((m) => m.id === a.material_id)?.name +
                      " · " +
                      money(a.rate),
                  )}
                />
                <Field
                  name="allowed_loss"
                  label="Allowed loss (%)"
                  {...numberField}
                  value="5"
                  required
                />
                <Field
                  name="allowed_gain"
                  label="Allowed gain (%)"
                  {...numberField}
                  value="2"
                  required
                />
                <Field
                  name="issue_date"
                  label="Issue date"
                  type="date"
                  value={today()}
                  required
                />
                <Field
                  name="due_date"
                  label="Expected delivery"
                  type="date"
                  value={today()}
                  required
                />
                <Field
                  name="priority"
                  label="Priority"
                  options={["low", "normal", "high", "urgent"].map((value) => ({
                    value,
                    label: title(value),
                  }))}
                  value="normal"
                  required
                />
                <Field name="lot" label="Lot number" />
                <Field name="batch" label="Batch number" />
                <Field name="shade" label="Shade number" />
                <Field name="buyer_reference" label="Buyer reference" />
                <Field name="style_number" label="Style number" />
              </div>
              <Field name="notes" label="Notes" type="textarea" />
            </ActionForm>
          </div>
        </Panel>
      )}
      <Panel title="Job orders" description={filtered.length + " records"}>
        <DataTable
          headers={[
            "Job number",
            "Vendor",
            "Process",
            "Planned quantity",
            "Delivery",
            "Status",
          ]}
          rows={filtered.map((j) => [
            <TextLink key={j.id} href={"/app/jobs/" + j.id}>
              {j.number}
            </TextLink>,
            s.vendors.find((v) => v.id === j.vendor_id)?.name,
            s.processes.find((p) => p.id === j.process_id)?.name,
            s.job_order_lines
              .filter((l) => l.job_order_id === j.id)
              .map(
                (l) =>
                  quantity(l.planned_quantity) +
                  " " +
                  s.units.find((u) => u.id === l.unit_id)?.code,
              )
              .join(" · "),
            dateLabel(j.due_date),
            <Status key={j.id} value={j.status} />,
          ])}
          empty="No matching job orders"
        />
      </Panel>
    </>
  );
}

export function JobDetail({
  s,
  j,
  selectedLine,
}: {
  s: Snapshot;
  j: Job;
  selectedLine?: string;
}) {
  const org = s.organization.id,
    lines = s.job_order_lines.filter((x) => x.job_order_id === j.id),
    line = lines.find((l) => l.id === selectedLine) ?? lines[0],
    b = lineBalance(s, line);
  const unit = b.unit,
    open =
      !j.completed_at && !["draft", "cancelled", "closed"].includes(j.status);
  const issueRows = s.material_issues.filter(
    (x) =>
      x.job_order_id === j.id &&
      s.material_issue_lines.some(
        (l) => l.issue_id === x.id && l.job_line_id === line.id,
      ),
  );
  const receiptRows = s.material_receipts.filter(
    (x) =>
      x.job_order_id === j.id &&
      s.material_receipt_lines.some(
        (l) => l.receipt_id === x.id && l.job_line_id === line.id,
      ),
  );
  const invoices = s.vendor_invoices.filter((x) => x.job_order_id === j.id);
  const ex = s.discrepancies.filter((x) => x.job_order_id === j.id);
  const actionProps = { organizationId: org };
  const shared = (
    <>
      <Hidden name="job_id" value={j.id} />
      <Hidden name="line_id" value={line.id} />
    </>
  );
  const stats = [
    ["Planned", quantity(line.planned_quantity) + " " + unit],
    ["Issued", quantity(b.issued.plus(b.reworkIssued)) + " " + unit],
    ["Physically received", quantity(b.received) + " " + unit],
    ["Pending with vendor", quantity(b.outstanding) + " " + unit],
  ];
  const reversibleIssues = s.material_issue_lines.filter(
    (x) =>
      x.job_line_id === line.id &&
      !s.material_reversals.some((r) => r.issue_line_id === x.id),
  );
  const reversibleReceipts = s.material_receipt_lines.filter(
    (x) =>
      x.job_line_id === line.id &&
      !s.material_reversals.some((r) => r.receipt_line_id === x.id),
  );
  const pendingReceipts = s.material_receipt_lines.filter(
    (r) =>
      r.job_line_id === line.id &&
      !s.material_reversals.some((x) => x.receipt_line_id === r.id) &&
      decimal(r.pending_inspection).gt(
        s.quality_inspections
          .filter((i) => i.receipt_line_id === r.id)
          .reduce(
            (sum, i) => sum.plus(i.accepted).plus(i.rejected).plus(i.rework),
            decimal(),
          ),
      ),
  );
  return (
    <>
      <Link className="text-link mb-3" href="/app/jobs">
        <ArrowLeft size={15} /> Job Work Orders
      </Link>
      <PageHeading
        title={j.number}
        description={
          s.vendors.find((v) => v.id === j.vendor_id)?.name +
          " · " +
          s.processes.find((p) => p.id === j.process_id)?.name
        }
        actions={
          <>
            <Status value={j.status} />
            {j.status === "reconciled" && can.approve(s.role) && (
              <ActionForm
                {...actionProps}
                action="close"
                requestId={randomUUID()}
                submit="Close order"
                compact
              >
                <Hidden name="job_id" value={j.id} />
              </ActionForm>
            )}
            <Button asChild variant="outline">
              <a href={"/api/export?report=job&format=pdf&id=" + j.id}>
                <FileText size={15} /> Job order PDF
              </a>
            </Button>
            {j.status === "draft" && can.approve(s.role) && (
              <ActionForm
                {...actionProps}
                action="approve"
                requestId={randomUUID()}
                submit="Approve order"
                compact
              >
                <Hidden name="job_id" value={j.id} />
              </ActionForm>
            )}
          </>
        }
      />
      <Panel className="mb-4" title="Material lines">
        <DataTable
          headers={["Material", "Lot", "Planned", "Unit", "Action"]}
          rows={lines.map((l) => [
            s.materials.find((m) => m.id === l.material_id)?.name,
            l.lot || "—",
            quantity(l.planned_quantity),
            s.units.find((u) => u.id === l.unit_id)?.code,
            <Link
              key={l.id}
              className="text-link"
              href={"/app/jobs/" + j.id + "?line=" + l.id}
            >
              {l.id === line.id ? "Selected" : "Open line"}
            </Link>,
          ])}
        />
        {j.status === "draft" && can.job(s.role) && (
          <details className="panel-body border-t border-slate-100">
            <summary className="cursor-pointer font-semibold text-sm text-blue-600">
              Add material line
            </summary>
            <div className="mt-4">
              <ActionForm
                {...actionProps}
                action="job_line"
                requestId={randomUUID()}
                submit="Add line"
              >
                <Hidden name="job_id" value={j.id} />
                <div className="form-grid three">
                  <Field
                    name="material_id"
                    label="Line material"
                    options={options(
                      s.materials.filter((m) => !m.archived),
                      (m) => m.name,
                    )}
                    required
                  />
                  <Field
                    name="quantity"
                    label="Line planned quantity"
                    {...numberField}
                    required
                  />
                  <Field
                    name="rate"
                    label="Line processing rate"
                    {...numberField}
                    required
                  />
                  <Field
                    name="billing_basis"
                    label="Line billing basis"
                    options={billingOptions.filter(
                      (x) => x.value !== "approved_operation",
                    )}
                    value="accepted"
                    required
                  />
                  <Field
                    name="allowed_loss"
                    label="Line allowed loss (%)"
                    {...numberField}
                    value="5"
                    required
                  />
                  <Field
                    name="allowed_gain"
                    label="Line allowed gain (%)"
                    {...numberField}
                    value="2"
                    required
                  />
                  <Field name="lot" label="Line lot" />
                </div>
              </ActionForm>
            </div>
          </details>
        )}
      </Panel>
      <div className="kpi-grid mb-4">
        {stats.map(([label, value]) => (
          <div className="kpi" key={label}>
            <div className="kpi-top">{label}</div>
            <div className="kpi-value">{value}</div>
          </div>
        ))}
      </div>
      <Panel title="Order details" className="mb-4">
        <div className="panel-body">
          <dl className="details-grid">
            {[
              [
                "Material",
                s.materials.find((m) => m.id === line.material_id)?.name,
              ],
              [
                "Lot / batch",
                [line.lot, line.batch].filter(Boolean).join(" / ") || "—",
              ],
              ["Expected delivery", dateLabel(j.due_date)],
              ["Processing rate", money(line.rate) + " / " + unit],
              ["Material value", money(line.material_value) + " / " + unit],
              ["Billing basis", title(line.billing_basis)],
              ["Allowed loss", quantity(line.allowed_loss) + "%"],
              ["Allowed gain", quantity(line.allowed_gain) + "%"],
              ["Priority", title(j.priority)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {j.notes && <p className="text-slate-500 mt-4 text-xs">{j.notes}</p>}
        </div>
      </Panel>
      {j.status === "draft" && can.job(s.role) && (
        <Panel
          className="mb-4"
          title="Draft order"
          description="Approval is required before material can be issued."
        >
          <div className="panel-body">
            <ActionForm
              {...actionProps}
              action="cancel"
              requestId={randomUUID()}
              submit="Cancel unissued order"
              compact
            >
              <Hidden name="job_id" value={j.id} />
            </ActionForm>
          </div>
        </Panel>
      )}
      {open && can.movement(s.role) && (
        <div className="two-column mb-4">
          <Panel
            title="Issue material"
            description="Post an immutable outward challan."
          >
            <div className="panel-body">
              <ActionForm
                {...actionProps}
                action="issue"
                requestId={randomUUID()}
                submit="Post material issue"
              >
                {shared}
                <div className="form-grid">
                  <Field
                    name="quantity"
                    label={"Issue quantity (" + unit + ")"}
                    {...numberField}
                    required
                  />
                  <Field
                    name="posted_on"
                    label="Issue date"
                    type="date"
                    value={today()}
                    required
                  />
                  <Field name="vehicle" label="Vehicle number" />
                  <Field name="transporter" label="Transporter" />
                </div>
                <Field name="remarks" label="Remarks" type="textarea" />
              </ActionForm>
            </div>
          </Panel>
          <Panel
            title="Receive material"
            description="Allocate physical returns against outstanding challans. Classification must equal the physical quantity."
          >
            <div className="panel-body">
              <ActionForm
                {...actionProps}
                action="receipt"
                requestId={randomUUID()}
                submit="Post receipt"
              >
                {shared}
                <div className="form-grid three">
                  <Field
                    name="quantity"
                    label={"Physical quantity (" + unit + ")"}
                    {...numberField}
                    required
                  />
                  <Field
                    name="posted_on"
                    label="Receipt date"
                    type="date"
                    value={today()}
                    required
                  />
                  <Field
                    name="accepted"
                    label="Accepted"
                    {...numberField}
                    value="0"
                    required
                  />
                  <Field
                    name="rejected"
                    label="Rejected"
                    {...numberField}
                    value="0"
                    required
                  />
                  <Field
                    name="rework"
                    label="Rework"
                    {...numberField}
                    value="0"
                    required
                  />
                  <Field
                    name="pending_inspection"
                    label="Pending inspection"
                    {...numberField}
                    value="0"
                    required
                  />
                  <Field
                    name="unused"
                    label="Returned unused"
                    {...numberField}
                    value="0"
                    required
                  />
                  <Field
                    name="scrap"
                    label="Returned scrap"
                    {...numberField}
                    value="0"
                    required
                  />
                </div>
                <Field name="remarks" label="Remarks" />
              </ActionForm>
            </div>
          </Panel>
        </div>
      )}
      {open &&
        can.movement(s.role) &&
        b.reworkClassified.gt(b.reworkIssued) && (
          <Panel className="mb-4" title="Send classified material for rework">
            <div className="panel-body">
              <ActionForm
                {...actionProps}
                action="rework_issue"
                requestId={randomUUID()}
                submit="Post rework issue"
              >
                {shared}
                <div className="form-grid">
                  <Field
                    name="quantity"
                    label={"Rework quantity (" + unit + ")"}
                    {...numberField}
                    required
                    help={
                      "Available classified rework: " +
                      quantity(b.reworkClassified.minus(b.reworkIssued)) +
                      " " +
                      unit
                    }
                  />
                  <Field
                    name="posted_on"
                    label="Date"
                    type="date"
                    value={today()}
                    required
                  />
                </div>
              </ActionForm>
            </div>
          </Panel>
        )}
      {open && can.inspect(s.role) && pendingReceipts.length > 0 && (
        <Panel className="mb-4" title="Record inspection">
          <div className="panel-body">
            <ActionForm
              {...actionProps}
              action="inspect"
              requestId={randomUUID()}
              submit="Post inspection"
            >
              {shared}
              <Field
                name="receipt_line_id"
                label="Receipt"
                options={options(
                  pendingReceipts,
                  (r) =>
                    s.material_receipts.find((h) => h.id === r.receipt_id)
                      ?.number +
                    " · " +
                    quantity(r.pending_inspection) +
                    " " +
                    unit,
                )}
                required
              />
              <div className="form-grid three">
                <Field
                  name="accepted"
                  label="Accepted"
                  {...numberField}
                  value="0"
                  required
                />
                <Field
                  name="rejected"
                  label="Rejected"
                  {...numberField}
                  value="0"
                  required
                />
                <Field
                  name="rework"
                  label="Rework"
                  {...numberField}
                  value="0"
                  required
                />
              </div>
              <Field name="notes" label="Inspection notes" />
            </ActionForm>
          </div>
        </Panel>
      )}
      <div className="dashboard-grid mb-4">
        <Panel title="Material issue history">
          <DataTable
            headers={["Challan", "Date", "Quantity", "Status", "Document"]}
            rows={issueRows.map((h) => [
              h.number,
              dateLabel(h.posted_on),
              s.material_issue_lines
                .filter((x) => x.issue_id === h.id)
                .map((x) => quantity(x.quantity) + " " + unit)
                .join(" · "),
              s.material_issue_lines.some(
                (l) =>
                  l.issue_id === h.id &&
                  s.material_reversals.some((r) => r.issue_line_id === l.id),
              )
                ? "Reversed"
                : "Posted",
              <a
                key={h.id}
                className="text-link"
                href={"/api/export?format=pdf&report=challan&id=" + h.id}
              >
                PDF
              </a>,
            ])}
          />
        </Panel>
        <Panel title="Material receipt history">
          <DataTable
            headers={[
              "Receipt",
              "Date",
              "Physical",
              "Accepted",
              "Rejected",
              "Status",
            ]}
            rows={receiptRows.map((h) => {
              const r = s.material_receipt_lines.find(
                (x) => x.receipt_id === h.id,
              )!;
              return [
                h.number,
                dateLabel(h.posted_on),
                quantity(r.quantity) + " " + unit,
                quantity(r.accepted),
                quantity(r.rejected),
                s.material_reversals.some((x) => x.receipt_line_id === r.id)
                  ? "Reversed"
                  : "Posted",
              ];
            })}
          />
        </Panel>
      </div>
      {open &&
        can.approve(s.role) &&
        (reversibleIssues.length > 0 || reversibleReceipts.length > 0) && (
          <Panel
            title="Material movement corrections"
            className="mb-4"
            description="Post an auditable compensating entry. Dependent allocations, invoices or inspections must be reviewed first."
          >
            <div className="panel-body">
              <details>
                <summary className="cursor-pointer text-sm font-semibold text-blue-600">
                  Reverse a posted movement
                </summary>
                <div className="form-grid mt-4">
                  {reversibleReceipts.length > 0 && (
                    <ActionForm
                      {...actionProps}
                      action="reversal"
                      requestId={randomUUID()}
                      submit="Reverse receipt"
                    >
                      <Hidden name="kind" value="receipt" />
                      <Field
                        name="source_line"
                        label="Receipt to reverse"
                        required
                        options={options(
                          reversibleReceipts,
                          (r) =>
                            s.material_receipts.find(
                              (h) => h.id === r.receipt_id,
                            )?.number +
                            " · " +
                            quantity(r.quantity) +
                            " " +
                            unit,
                        )}
                      />
                      <Field
                        name="reason"
                        label="Receipt reversal reason"
                        required
                        type="textarea"
                      />
                    </ActionForm>
                  )}
                  {reversibleIssues.length > 0 && (
                    <ActionForm
                      {...actionProps}
                      action="reversal"
                      requestId={randomUUID()}
                      submit="Reverse issue"
                    >
                      <Hidden name="kind" value="issue" />
                      <Field
                        name="source_line"
                        label="Issue to reverse"
                        required
                        options={options(
                          reversibleIssues,
                          (r) =>
                            s.material_issues.find((h) => h.id === r.issue_id)
                              ?.number +
                            " · " +
                            quantity(r.quantity) +
                            " " +
                            unit,
                        )}
                      />
                      <Field
                        name="reason"
                        label="Issue reversal reason"
                        required
                        type="textarea"
                      />
                    </ActionForm>
                  )}
                </div>
              </details>
            </div>
          </Panel>
        )}
      {s.material_reversals.some((r) => r.job_line_id === line.id) && (
        <Panel title="Reversal history" className="mb-4">
          <DataTable
            headers={["Date", "Movement", "Reason"]}
            rows={s.material_reversals
              .filter((r) => r.job_line_id === line.id)
              .map((r) => [
                dateLabel(r.created_at),
                r.issue_line_id ? "Issue reversal" : "Receipt reversal",
                r.reason,
              ])}
          />
        </Panel>
      )}
      <Panel
        title="Material reconciliation"
        description={
          j.completed_at
            ? "Final physical movement calculation"
            : "Live balance. Loss is classified when completion is confirmed."
        }
        className="mb-4"
      >
        <div className="panel-body">
          <dl className="details-grid">
            {[
              ["Physically received", quantity(b.received) + " " + unit],
              ["Unused return", quantity(b.unused) + " " + unit],
              ["Returned scrap", quantity(b.scrap) + " " + unit],
              ["Accepted", quantity(b.accepted) + " " + unit],
              ["Rejected", quantity(b.rejected) + " " + unit],
              [
                "Pending inspection",
                quantity(b.pendingInspection) + " " + unit,
              ],
              [
                "Actual loss",
                b.actualLoss
                  ? quantity(b.actualLoss) + " " + unit
                  : "Pending completion",
              ],
              ["Allowed loss", quantity(b.allowedLoss) + " " + unit],
              [
                "Excess loss",
                b.excessLoss
                  ? quantity(b.excessLoss) + " " + unit
                  : "Pending completion",
              ],
              ["Material gain", quantity(b.gain) + " " + unit],
              [
                "Potential loss exposure",
                b.exposure ? money(b.exposure) : "Pending completion",
              ],
              ["Result", b.status],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {open && b.issued.gt(0) && can.job(s.role) && (
            <div className="mt-5 border-t border-slate-200 pt-4">
              <ActionForm
                {...actionProps}
                action="complete"
                requestId={randomUUID()}
                submit="Confirm completion and reconcile"
              >
                <Hidden name="job_id" value={j.id} />
                <Field
                  name="confirmation"
                  label="Completion confirmation / reason"
                  required
                  placeholder="Confirm all physical returns have been recorded"
                  help="Completion classifies outstanding physical material as actual process loss. Review all movements first."
                />
              </ActionForm>
            </div>
          )}
        </div>
      </Panel>
      {can.finance(s.role) && (
        <div className="two-column mb-4">
          <Panel title="Vendor invoices">
            <DataTable
              headers={["Invoice", "Billed", "Expected", "Exposure", "Status"]}
              rows={invoices.map((i) => {
                const l = s.vendor_invoice_lines.find(
                  (x) => x.invoice_id === i.id,
                )!;
                return [
                  <TextLink key={i.id} href={"/app/invoices?selected=" + i.id}>
                    {i.number}
                  </TextLink>,
                  money(l.pretax),
                  money(l.expected),
                  money(l.exposure),
                  <Status key={i.id} value={i.approval_status} />,
                ];
              })}
            />
          </Panel>
          {!["draft", "cancelled", "closed"].includes(j.status) && (
            <Panel
              title="Record vendor invoice"
              description="Pre-tax charges are matched against the job terms and eligible quantity."
            >
              <div className="panel-body">
                <ActionForm
                  {...actionProps}
                  action="invoice"
                  requestId={randomUUID()}
                  submit="Record invoice and match"
                >
                  {shared}
                  <div className="form-grid">
                    <Field name="number" label="Invoice number" required />
                    <Field
                      name="invoice_date"
                      label="Invoice date"
                      type="date"
                      value={today()}
                      required
                    />
                    <Field
                      name="quantity"
                      label="Billed quantity"
                      {...numberField}
                      required
                    />
                    <Field
                      name="rate"
                      label="Billed rate (₹)"
                      {...numberField}
                      value={line.rate}
                      required
                    />
                    <Field
                      name="additional_charges"
                      label="Additional charges (₹)"
                      {...numberField}
                      value="0"
                      required
                    />
                    <Field
                      name="tax"
                      label="Tax amount (₹)"
                      {...numberField}
                      value="0"
                      required
                    />
                  </div>
                </ActionForm>
              </div>
            </Panel>
          )}
        </div>
      )}
      <Panel title="Discrepancies">
        <DataTable
          headers={["Reference", "Type", "Potential exposure", "Status"]}
          rows={ex.map((x) => [
            <TextLink key={x.id} href={"/app/discrepancies?selected=" + x.id}>
              {x.reference}
            </TextLink>,
            x.type,
            money(x.exposure),
            <Status key={x.id} value={x.status} />,
          ])}
        />
      </Panel>
    </>
  );
}
export function ReconciliationList({
  s,
  params,
}: {
  s: Snapshot;
  params: Record<string, string | undefined>;
}) {
  const rows = balances(s).filter(
    (x) =>
      (params.status !== "open" ||
        (!x.job.completed_at && x.outstanding.gt(0))) &&
      (params.status !== "excess" || x.excessLoss?.gt(0)) &&
      (!params.vendor || x.job.vendor_id === params.vendor) &&
      (!params.unit || x.unit === params.unit),
  );
  return (
    <>
      <PageHeading
        title="Material Reconciliation"
        description="Review physical balances, confirmed losses and tolerance by material and unit."
        actions={
          <>
            <Button asChild variant="outline">
              <a href="/api/export?report=reconciliation&format=xlsx">
                <Download size={15} /> Excel
              </a>
            </Button>
            <Button asChild variant="outline">
              <a href="/api/export?report=reconciliation&format=pdf">
                <FileText size={15} /> PDF
              </a>
            </Button>
          </>
        }
      />
      <form className="filters" action="/app/reconciliation">
        <Field
          name="status"
          label="Reconciliation status"
          value={params.status}
          options={[
            { value: "open", label: "Pending material" },
            { value: "excess", label: "Excess loss" },
          ]}
        />
        <Field
          name="vendor"
          label="Vendor"
          value={params.vendor}
          options={options(s.vendors, (v) => v.name)}
        />
        <Field
          name="unit"
          label="Unit"
          value={params.unit}
          options={s.units.map((u) => ({ value: u.code, label: u.code }))}
        />
        <Button type="submit" variant="outline">
          Apply filters
        </Button>
      </form>
      <Panel
        title="Material balance and variance"
        description={rows.length + " job lines"}
      >
        <DataTable
          headers={[
            "Job order",
            "Unit",
            "Issued",
            "Received",
            "Pending",
            "Actual loss",
            "Allowed loss",
            "Excess loss",
            "Exposure",
            "Result",
          ]}
          rows={rows.map((r) => [
            <TextLink key={r.line.id} href={"/app/jobs/" + r.job.id}>
              {r.job.number}
            </TextLink>,
            r.unit,
            quantity(r.issued.plus(r.reworkIssued)),
            quantity(r.received),
            quantity(r.outstanding),
            r.actualLoss ? quantity(r.actualLoss) : "—",
            quantity(r.allowedLoss),
            r.excessLoss ? quantity(r.excessLoss) : "—",
            r.exposure ? money(r.exposure) : "—",
            <Status key={r.line.id} value={r.status} />,
          ])}
        />
      </Panel>
    </>
  );
}
