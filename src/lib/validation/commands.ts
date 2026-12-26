import { z } from "zod";
const text = z.string().trim().min(1).max(200);
const optional = z.string().trim().max(3000).optional();
const uuid = z.uuid();
const decimal = z
  .string()
  .regex(
    /^\d{1,12}(\.\d{1,6})?$/,
    "Enter a nonnegative number with up to 6 decimal places",
  );
const positive = decimal.refine(
  (v) => Number(v) > 0,
  "Enter a positive quantity",
);
const percent = decimal.refine(
  (v) => Number(v) <= 100,
  "Percentage must be 0–100",
);
const date = z.iso.date();
const billing = z.enum([
  "issued",
  "received",
  "accepted",
  "fixed",
  "approved_operation",
]);
const role = z.enum([
  "admin",
  "store_manager",
  "production_manager",
  "accountant",
  "quality_inspector",
  "viewer",
]);
const movement = {
  job_id: uuid,
  line_id: uuid,
  quantity: positive,
  posted_on: date,
  unit_id: uuid.optional(),
  remarks: optional,
};
const schemas = {
  reversal: z.object({
    kind: z.enum(["issue", "receipt"]),
    source_line: uuid,
    reason: z.string().trim().min(3).max(3000),
  }),
  vendor: z.object({
    id: uuid.optional(),
    code: text,
    name: text,
    contact: optional,
    phone: optional,
    email: z.string().email().or(z.literal("")).optional(),
    gstin: optional,
    address: optional,
    city: optional,
    state: optional,
    pin: optional,
    payment_terms: optional,
    default_rate: decimal.optional(),
    lead_days: decimal.optional(),
    loss_tolerance: percent.optional(),
    notes: optional,
    archived: z.string().optional(),
  }),
  material: z.object({
    id: uuid.optional(),
    code: text,
    name: text,
    category: text,
    unit_id: uuid,
    material_value: decimal,
    description: optional,
    gsm: optional,
    width: optional,
    yarn_count: optional,
    composition: optional,
    colour: optional,
    shade: optional,
    size: optional,
    style_number: optional,
    buyer_reference: optional,
    notes: optional,
    archived: z.string().optional(),
  }),
  process: z.object({
    name: text,
    allowed_loss: percent,
    allowed_gain: percent,
    lead_days: decimal,
    billing_basis: billing,
    inspection_required: z.string().optional(),
  }),
  unit: z.object({ code: text, name: text }),
  agreement: z.object({
    vendor_id: uuid,
    material_id: uuid,
    process_id: uuid,
    unit_id: uuid,
    starts_on: date,
    ends_on: date.optional(),
    rate: decimal,
    billing_basis: billing,
    loss_tolerance: percent,
    additional_charges: decimal.optional(),
    terms: optional,
  }),
  conversion: z.object({
    material_id: uuid,
    from_unit_id: uuid,
    to_unit_id: uuid,
    factor: positive,
    lot: optional,
    evidence: text,
  }),
  alias: z.object({ material_id: uuid, alias: text }),
  job: z.object({
    vendor_id: uuid,
    material_id: uuid,
    process_id: uuid,
    agreement_id: uuid.optional(),
    buyer_reference: optional,
    style_number: optional,
    priority: z.enum(["low", "normal", "high", "urgent"]),
    issue_date: date,
    due_date: date,
    notes: optional,
    lot: optional,
    shade: optional,
    batch: optional,
    quantity: positive,
    rate: decimal,
    allowed_loss: percent,
    allowed_gain: percent,
    billing_basis: billing,
  }),
  job_line: z.object({
    job_id: uuid,
    material_id: uuid,
    agreement_id: uuid.optional(),
    quantity: positive,
    rate: decimal,
    allowed_loss: percent,
    allowed_gain: percent,
    billing_basis: billing,
    lot: optional,
    shade: optional,
    batch: optional,
  }),
  close: z.object({ job_id: uuid }),
  approve: z.object({ job_id: uuid }),
  cancel: z.object({ job_id: uuid }),
  complete: z.object({ job_id: uuid, confirmation: text }),
  issue: z.object({ ...movement, vehicle: optional, transporter: optional }),
  rework_issue: z.object(movement),
  receipt: z.object({
    ...movement,
    accepted: decimal,
    rejected: decimal,
    rework: decimal,
    pending_inspection: decimal,
    unused: decimal,
    scrap: decimal,
  }),
  inspect: z.object({
    job_id: uuid,
    line_id: uuid,
    receipt_line_id: uuid,
    accepted: decimal,
    rejected: decimal,
    rework: decimal,
    notes: optional,
  }),
  invoice: z.object({
    job_id: uuid,
    line_id: uuid,
    number: text,
    invoice_date: date,
    quantity: positive,
    rate: decimal,
    additional_charges: decimal,
    tax: decimal,
  }),
  invoice_approval: z.object({
    id: uuid,
    status: z.enum(["approved", "rejected"]),
  }),
  discrepancy: z.object({
    id: uuid,
    status: z.enum([
      "open",
      "under_review",
      "awaiting_vendor",
      "accepted",
      "resolved",
      "dismissed",
      "reopened",
    ]),
    notes: text,
  }),
  comment: z.object({ id: uuid, body: text }),
  invite: z.object({ email: z.email(), role }),
  member_role: z.object({ user_id: uuid, role }),
  settings: z.object({ name: text }),
};
export function validateCommand(
  action: string,
  payload: Record<string, string>,
) {
  const schema = schemas[action as keyof typeof schemas];
  if (!schema) throw new Error("Unsupported operation");
  const result = schema.safeParse(payload);
  if (!result.success)
    throw new Error(
      result.error.issues
        .map((issue) => issue.path.join(".") + ": " + issue.message)
        .join("; "),
    );
  return result.data;
}
