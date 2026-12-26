import type { Role } from "@/domain/permissions/roles";
export type Numeric = number | string;
export interface Membership {
  id: string;
  name: string;
  role: Role;
}
export interface Vendor {
  id: string;
  code: string;
  name: string;
  contact: string;
  phone: string;
  email: string;
  gstin: string;
  address: string;
  city: string;
  state: string;
  pin: string;
  payment_terms: string;
  default_rate: Numeric;
  loss_tolerance: Numeric;
  lead_days: Numeric;
  notes: string;
  archived: boolean;
}
export interface Material {
  id: string;
  code: string;
  name: string;
  category: string;
  unit_id: string;
  material_value: Numeric;
  description: string;
  gsm: string;
  width: string;
  yarn_count: string;
  composition: string;
  colour: string;
  shade: string;
  size: string;
  style_number: string;
  buyer_reference: string;
  notes: string;
  archived: boolean;
}
export interface Unit {
  id: string;
  code: string;
  name: string;
}
export interface Process {
  id: string;
  name: string;
  allowed_loss: Numeric;
  allowed_gain: Numeric;
  lead_days: Numeric;
  billing_basis: string;
  inspection_required: boolean;
  archived: boolean;
}
export interface Agreement {
  id: string;
  vendor_id: string;
  material_id: string;
  process_id: string;
  unit_id: string;
  rate: Numeric;
  starts_on: string;
  ends_on: string | null;
  billing_basis: string;
  loss_tolerance: Numeric;
  additional_charges: Numeric;
}
export interface Job {
  id: string;
  external_reference?: string | null;
  number: string;
  vendor_id: string;
  process_id: string;
  agreement_id: string | null;
  issue_date: string;
  due_date: string;
  status: string;
  completed_at: string | null;
  created_at: string;
  buyer_reference: string;
  style_number: string;
  priority: string;
  notes: string;
}
export interface JobLine {
  id: string;
  job_order_id: string;
  material_id: string;
  unit_id: string;
  planned_quantity: Numeric;
  rate: Numeric;
  material_value: Numeric;
  allowed_loss: Numeric;
  allowed_gain: Numeric;
  billing_basis: string;
  lot: string;
  batch: string;
  shade: string;
  additional_charges: Numeric;
}
export interface Issue {
  id: string;
  job_order_id: string;
  number: string;
  posted_on: string;
  vehicle: string;
  transporter: string;
  remarks: string;
}
export interface IssueLine {
  id: string;
  job_line_id: string;
  issue_id: string;
  quantity: Numeric;
  entered_quantity: Numeric;
  entered_unit_id: string;
  movement_type: string;
}
export interface Receipt {
  id: string;
  job_order_id: string;
  number: string;
  posted_on: string;
  remarks: string;
}
export interface ReceiptLine {
  id: string;
  job_line_id: string;
  receipt_id: string;
  quantity: Numeric;
  accepted: Numeric;
  rejected: Numeric;
  rework: Numeric;
  pending_inspection: Numeric;
  unused: Numeric;
  scrap: Numeric;
}
export interface Inspection {
  id: string;
  receipt_line_id: string;
  accepted: Numeric;
  rejected: Numeric;
  rework: Numeric;
  notes: string;
}
export interface Allocation {
  id: string;
  receipt_line_id: string;
  issue_line_id: string;
  quantity: Numeric;
}
export interface MaterialReversal {
  id: string;
  job_line_id: string;
  issue_line_id: string | null;
  receipt_line_id: string | null;
  reason: string;
  created_at: string;
}
export interface Ledger {
  id: string;
  job_line_id: string;
  movement_type: string;
  quantity: Numeric;
  source_id: string;
  posted_on: string;
  created_at: string;
}
export interface Reconciliation {
  id: string;
  job_line_id: string;
  issued: Numeric;
  received: Numeric;
  unused: Numeric;
  scrap: Numeric;
  actual_loss: Numeric;
  allowed_loss: Numeric;
  excess_loss: Numeric;
  gain: Numeric;
  exposure: Numeric;
}
export interface Invoice {
  id: string;
  job_order_id: string;
  vendor_id: string;
  number: string;
  invoice_date: string;
  payment_status: string;
  approval_status: string;
}
export interface InvoiceLine {
  id: string;
  invoice_id: string;
  job_line_id: string;
  quantity: Numeric;
  billed_rate: Numeric;
  pretax: Numeric;
  tax: Numeric;
  expected: Numeric;
  exposure: Numeric;
  flags: string[];
}
export interface Discrepancy {
  id: string;
  job_order_id: string;
  source_id: string;
  reference: string;
  type: string;
  severity: string;
  expected: Numeric | null;
  actual: Numeric | null;
  exposure: Numeric;
  explanation: string;
  status: string;
  resolution_notes: string;
  created_at: string;
}
export interface Comment {
  id: string;
  discrepancy_id: string;
  body: string;
  created_at: string;
}
export interface Audit {
  id: string;
  actor_id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  created_at: string;
}
export interface Invite {
  id: string;
  email: string;
  role: Role;
  token: string;
  expires_at: string;
  accepted_at: string | null;
}
export interface Member {
  user_id: string;
  role: Role;
  created_at: string;
}
export interface DocumentRecord {
  id: string;
  job_order_id: string | null;
  name: string;
  storage_path: string;
  content_type: string;
  size_bytes: Numeric;
  created_at: string;
}
export interface ImportBatch {
  id: string;
  file_name: string;
  kind: string;
  created_at: string;
}
export interface Snapshot {
  organization: { id: string; name: string };
  role: Role;
  vendors: Vendor[];
  materials: Material[];
  units: Unit[];
  processes: Process[];
  rate_agreements: Agreement[];
  job_orders: Job[];
  job_order_lines: JobLine[];
  material_issues: Issue[];
  material_issue_lines: IssueLine[];
  material_receipts: Receipt[];
  material_receipt_lines: ReceiptLine[];
  receipt_allocations: Allocation[];
  quality_inspections: Inspection[];
  material_aliases?: { material_id: string; alias: string }[];
  material_ledger: Ledger[];
  material_reversals: MaterialReversal[];
  reconciliation_results: Reconciliation[];
  vendor_invoices: Invoice[];
  vendor_invoice_lines: InvoiceLine[];
  discrepancies: Discrepancy[];
  discrepancy_comments: Comment[];
  audit_logs: Audit[];
  organization_members: Member[];
  organization_invitations: Invite[];
  import_batches: ImportBatch[];
  documents: DocumentRecord[];
}
