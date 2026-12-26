import { randomUUID } from "node:crypto";
import Link from "next/link";
import { Plus, Download, Search } from "lucide-react";
import { ActionForm, Field, Hidden } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import {
  PageHeading,
  Panel,
  DataTable,
  Status,
  TextLink,
} from "@/components/ui/data";
import type { Snapshot, Vendor, Material } from "@/lib/db/types";
import { can } from "@/domain/permissions/roles";
import { money, quantity, dateLabel, today, title } from "@/lib/format";

export const options = <T extends { id: string }>(
  records: T[],
  name: (record: T) => string,
) => records.map((x) => ({ value: x.id, label: name(x) }));
export const billingOptions = [
  "issued",
  "received",
  "accepted",
  "fixed",
  "approved_operation",
].map((value) => ({ value, label: title(value) }));
const categories = [
  "Yarn",
  "Greige fabric",
  "Dyed fabric",
  "Finished fabric",
  "Cut panels",
  "Garments",
  "Trims",
  "Accessories",
  "Packaging",
  "Engineering components",
  "Other",
].map((value) => ({ value, label: value }));
const activeOptions = [
  { value: "false", label: "Active" },
  { value: "true", label: "Archived" },
];
const filter = (q: string, values: (string | undefined)[]) =>
  !q || values.join(" ").toLowerCase().includes(q.toLowerCase());
function MasterSearch({ module, q }: { module: string; q: string }) {
  return (
    <form action={"/app/" + module} className="filters">
      <div className="flex items-center gap-2 flex-1">
        <Search size={16} className="text-slate-500" />
        <input
          aria-label="Search records"
          name="q"
          defaultValue={q}
          placeholder="Search by code or name…"
          className="field-control"
        />
      </div>
      <Button type="submit" variant="outline">
        Search
      </Button>
    </form>
  );
}
function VendorForm({ s, v }: { s: Snapshot; v?: Vendor }) {
  return (
    <ActionForm
      organizationId={s.organization.id}
      requestId={randomUUID()}
      action="vendor"
      submit={v ? "Save vendor" : "Create vendor"}
      successHref="/app/vendors"
    >
      {v && <Hidden name="id" value={v.id} />}
      <div className="form-grid">
        <Field name="code" label="Vendor code" value={v?.code} required />
        <Field name="name" label="Company name" value={v?.name} required />
        <Field name="contact" label="Contact person" value={v?.contact} />
        <Field name="phone" label="Mobile number" value={v?.phone} />
        <Field name="email" label="Email" type="email" value={v?.email} />
        <Field name="gstin" label="GSTIN" value={v?.gstin} />
        <Field name="city" label="City" value={v?.city} />
        <Field name="state" label="State" value={v?.state} />
        <Field name="pin" label="PIN code" value={v?.pin} />
        <Field
          name="payment_terms"
          label="Payment terms"
          value={v?.payment_terms}
        />
        <Field
          name="default_rate"
          label="Default rate (₹)"
          type="number"
          step="0.000001"
          min="0"
          value={v?.default_rate ?? 0}
        />
        <Field
          name="lead_days"
          label="Lead time (days)"
          type="number"
          min="0"
          value={v?.lead_days ?? 7}
        />
        <Field
          name="loss_tolerance"
          label="Loss tolerance (%)"
          type="number"
          step="0.000001"
          min="0"
          value={v?.loss_tolerance ?? 5}
        />
        <Field
          name="archived"
          label="Status"
          options={activeOptions}
          value={String(v?.archived ?? false)}
        />
      </div>
      <Field name="address" label="Address" value={v?.address} />
      <Field name="notes" label="Notes" type="textarea" value={v?.notes} />
    </ActionForm>
  );
}
function MaterialForm({ s, m }: { s: Snapshot; m?: Material }) {
  return (
    <ActionForm
      organizationId={s.organization.id}
      requestId={randomUUID()}
      action="material"
      submit={m ? "Save material" : "Create material"}
      successHref="/app/materials"
    >
      {m && <Hidden name="id" value={m.id} />}
      <div className="form-grid">
        <Field name="code" label="Material code" value={m?.code} required />
        <Field name="name" label="Material name" value={m?.name} required />
        <Field
          name="category"
          label="Category"
          options={categories}
          value={m?.category}
          required
        />
        <Field
          name="unit_id"
          label="Base unit"
          options={options(s.units, (u) => u.name + " (" + u.code + ")")}
          value={m?.unit_id}
          required
        />
        <Field
          name="material_value"
          label="Standard value (₹ / base unit)"
          type="number"
          step="0.000001"
          min="0"
          value={m?.material_value ?? 0}
          required
        />
        <Field
          name="archived"
          label="Status"
          options={activeOptions}
          value={String(m?.archived ?? false)}
        />
        <Field name="gsm" label="GSM" value={m?.gsm} />
        <Field name="width" label="Fabric width" value={m?.width} />
        <Field name="yarn_count" label="Yarn count" value={m?.yarn_count} />
        <Field name="composition" label="Composition" value={m?.composition} />
        <Field name="colour" label="Colour" value={m?.colour} />
        <Field name="shade" label="Shade" value={m?.shade} />
        <Field name="size" label="Size" value={m?.size} />
        <Field
          name="style_number"
          label="Style number"
          value={m?.style_number}
        />
        <Field
          name="buyer_reference"
          label="Buyer reference"
          value={m?.buyer_reference}
        />
      </div>
      <Field name="description" label="Description" value={m?.description} />
      <Field name="notes" label="Notes" type="textarea" value={m?.notes} />
    </ActionForm>
  );
}
export function Masters({
  s,
  module,
  params,
}: {
  s: Snapshot;
  module: string;
  params: Record<string, string | undefined>;
}) {
  const q = params.q ?? "",
    edit = params.edit,
    newForm = params.new === "1",
    editable = can.master(s.role);
  const labels: Record<string, string> = {
    vendors: "Vendors",
    materials: "Materials",
    processes: "Processes",
    units: "Units of Measurement",
    agreements: "Rate Agreements",
  };
  const singular: Record<string, string> = {
    vendors: "vendor",
    materials: "material",
    processes: "process",
    units: "unit",
    agreements: "rate agreement",
  };
  const heading = labels[module],
    kind = singular[module];
  const v = s.vendors.find((x) => x.id === edit),
    m = s.materials.find((x) => x.id === edit);
  const show = editable && (newForm || !!v || !!m);
  const descriptions: Record<string, string> = {
    vendors: "Manage job workers, contact details and commercial terms.",
    materials:
      "Maintain textile and manufacturing material records with base units.",
    processes:
      "Define manufacturing processes, tolerances and billing methods.",
    units: "Manage base units and documented material-specific conversions.",
    agreements:
      "Configure applicable vendor processing rates and effective dates.",
  };
  const org = s.organization.id;
  let table: React.ReactNode, form: React.ReactNode;
  if (module === "vendors") {
    table = (
      <DataTable
        headers={[
          "Code",
          "Company name",
          "Contact",
          "Location",
          "Default rate",
          "Status",
        ]}
        rows={s.vendors
          .filter((x) => filter(q, [x.code, x.name, x.city]))
          .sort((a, b) => a.code.localeCompare(b.code))
          .map((x) => [
            x.code,
            <TextLink key={x.id} href={"/app/vendors?edit=" + x.id}>
              {x.name}
            </TextLink>,
            x.contact || "—",
            [x.city, x.state].filter(Boolean).join(", ") || "—",
            money(x.default_rate),
            <Status key={x.id} value={x.archived ? "archived" : "active"} />,
          ])}
      />
    );
    form = <VendorForm s={s} v={v} />;
  } else if (module === "materials") {
    table = (
      <DataTable
        headers={[
          "Code",
          "Material",
          "Category",
          "Base unit",
          "Material value",
          "Status",
        ]}
        rows={s.materials
          .filter((x) => filter(q, [x.code, x.name, x.category]))
          .sort((a, b) => a.code.localeCompare(b.code))
          .map((x) => [
            x.code,
            <TextLink key={x.id} href={"/app/materials?edit=" + x.id}>
              {x.name}
            </TextLink>,
            x.category,
            s.units.find((u) => u.id === x.unit_id)?.code,
            money(x.material_value),
            <Status key={x.id} value={x.archived ? "archived" : "active"} />,
          ])}
      />
    );
    form = <MaterialForm s={s} m={m} />;
  } else if (module === "processes") {
    table = (
      <DataTable
        headers={[
          "Process",
          "Loss tolerance",
          "Gain tolerance",
          "Lead time",
          "Billing basis",
          "Inspection",
        ]}
        rows={s.processes
          .filter((x) => filter(q, [x.name]))
          .map((x) => [
            x.name,
            quantity(x.allowed_loss) + "%",
            quantity(x.allowed_gain) + "%",
            x.lead_days + " days",
            title(x.billing_basis),
            x.inspection_required ? "Required" : "Optional",
          ])}
      />
    );
    form = (
      <ActionForm
        organizationId={org}
        requestId={randomUUID()}
        action="process"
        submit="Add process"
        successHref="/app/processes"
      >
        <Field name="name" label="Process name" required />
        <div className="form-grid">
          <Field
            name="allowed_loss"
            label="Allowed loss (%)"
            type="number"
            step="0.000001"
            value="5"
            required
          />
          <Field
            name="allowed_gain"
            label="Allowed gain (%)"
            type="number"
            step="0.000001"
            value="2"
            required
          />
          <Field
            name="lead_days"
            label="Lead time"
            type="number"
            value="7"
            required
          />
          <Field
            name="billing_basis"
            label="Billing basis"
            options={billingOptions}
            value="accepted"
            required
          />
          <Field
            name="inspection_required"
            label="Inspection"
            options={[
              { value: "true", label: "Required" },
              { value: "false", label: "Optional" },
            ]}
            value="true"
          />
        </div>
      </ActionForm>
    );
  } else if (module === "units") {
    table = (
      <DataTable
        headers={["Code", "Unit name"]}
        rows={s.units
          .filter((x) => filter(q, [x.code, x.name]))
          .map((x) => [x.code, x.name])}
      />
    );
    form = (
      <ActionForm
        organizationId={org}
        requestId={randomUUID()}
        action="unit"
        submit="Add unit"
        successHref="/app/units"
      >
        <Field name="code" label="Unit code" required />
        <Field name="name" label="Unit name" required />
      </ActionForm>
    );
  } else {
    table = (
      <DataTable
        headers={[
          "Vendor",
          "Process",
          "Material",
          "Rate",
          "Effective from",
          "Billing basis",
        ]}
        rows={s.rate_agreements
          .filter((x) =>
            filter(q, [
              s.vendors.find((v) => v.id === x.vendor_id)?.name,
              s.materials.find((m) => m.id === x.material_id)?.name,
            ]),
          )
          .map((x) => [
            s.vendors.find((v) => v.id === x.vendor_id)?.name,
            s.processes.find((p) => p.id === x.process_id)?.name,
            s.materials.find((m) => m.id === x.material_id)?.name,
            money(x.rate),
            dateLabel(x.starts_on),
            title(x.billing_basis),
          ])}
      />
    );
    form = (
      <ActionForm
        organizationId={org}
        requestId={randomUUID()}
        action="agreement"
        submit="Create agreement"
        successHref="/app/agreements"
      >
        <div className="form-grid">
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
            options={options(s.processes, (p) => p.name)}
            required
          />
          <Field
            name="material_id"
            label="Material"
            options={options(
              s.materials.filter((m) => !m.archived),
              (m) => m.name,
            )}
            required
          />
          <Field
            name="unit_id"
            label="Billing unit"
            options={options(s.units, (u) => u.code)}
            required
          />
          <Field
            name="starts_on"
            label="Starts on"
            type="date"
            value={today()}
            required
          />
          <Field name="ends_on" label="Ends on" type="date" />
          <Field
            name="rate"
            label="Rate (₹)"
            type="number"
            step="0.000001"
            min="0"
            required
          />
          <Field
            name="billing_basis"
            label="Billing basis"
            options={billingOptions}
            value="accepted"
            required
          />
          <Field
            name="loss_tolerance"
            label="Loss tolerance (%)"
            type="number"
            step="0.000001"
            min="0"
            value="5"
            required
          />
          <Field
            name="additional_charges"
            label="Approved extras (₹)"
            type="number"
            step="0.000001"
            min="0"
            value="0"
          />
        </div>
        <Field name="terms" label="Terms" type="textarea" />
      </ActionForm>
    );
  }
  return (
    <>
      <PageHeading
        title={heading}
        description={descriptions[module]}
        actions={
          <>
            {["vendors", "materials"].includes(module) && (
              <Button asChild variant="outline">
                <a href={"/api/export?format=xlsx&report=" + module}>
                  <Download size={15} /> Export
                </a>
              </Button>
            )}
            {editable && (
              <Button asChild>
                <Link href={"/app/" + module + "?new=1"}>
                  <Plus size={16} /> New {kind}
                </Link>
              </Button>
            )}
          </>
        }
      />
      <MasterSearch module={module} q={q} />
      <div className={show ? "two-column" : "space-y-4"}>
        <Panel title={heading}>{table}</Panel>
        {show && (
          <Panel
            title={v || m ? "Edit " + kind : "New " + kind}
            action={
              <Link href={"/app/" + module} className="text-link">
                Close
              </Link>
            }
          >
            <div className="panel-body">{form}</div>
          </Panel>
        )}
      </div>
      {module === "units" && editable && (
        <Panel
          className="mt-4"
          title="Validated material conversion"
          description="Document a material- or lot-specific conversion into its base unit."
        >
          <div className="panel-body">
            <ActionForm
              organizationId={org}
              requestId={randomUUID()}
              action="conversion"
              submit="Save conversion"
            >
              <div className="form-grid three">
                <Field
                  name="material_id"
                  label="Material"
                  options={options(s.materials, (m) => m.name)}
                  required
                />
                <Field
                  name="from_unit_id"
                  label="Entered unit"
                  options={options(s.units, (u) => u.code)}
                  required
                />
                <Field
                  name="to_unit_id"
                  label="Base unit"
                  options={options(s.units, (u) => u.code)}
                  required
                />
                <Field
                  name="factor"
                  label="Base quantity per entered unit"
                  type="number"
                  min="0.000001"
                  step="0.000001"
                  required
                />
                <Field name="lot" label="Lot (optional)" />
                <Field
                  name="evidence"
                  label="Documented conversion evidence"
                  required
                />
              </div>
            </ActionForm>
          </div>
        </Panel>
      )}
    </>
  );
}
