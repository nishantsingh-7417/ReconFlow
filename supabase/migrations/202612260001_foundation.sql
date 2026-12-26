-- Tenant-scoped schema. All writes to operational tables occur in the RPCs.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '', updated_at timestamptz not null default now()
);
create table public.organizations (
  id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name)) between 2 and 120),
  created_by uuid not null references auth.users(id), created_at timestamptz not null default now()
);
create table public.organization_members (
  organization_id uuid references public.organizations(id), user_id uuid references auth.users(id),
  role text not null check(role in ('owner','admin','store_manager','production_manager','accountant','quality_inspector','viewer')),
  created_at timestamptz not null default now(), primary key(organization_id,user_id)
);
create table public.organization_settings (
  organization_id uuid primary key references public.organizations(id),
  currency text not null default 'INR', timezone text not null default 'Asia/Kolkata', date_format text not null default 'DD MMM YYYY'
);
create table public.organization_invitations (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id),
  email text not null, role text not null check(role in ('admin','store_manager','production_manager','accountant','quality_inspector','viewer')),
  token uuid not null unique default gen_random_uuid(), expires_at timestamptz not null default now()+interval '7 days',
  accepted_at timestamptz, created_by uuid not null references auth.users(id), created_at timestamptz not null default now()
);
create table public.units (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id),
  code text not null, name text not null, unique(organization_id,code), unique(organization_id,id)
);
create table public.vendors (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id),
  code text not null, name text not null, contact text not null default '', phone text not null default '', email text not null default '',
  gstin text not null default '', address text not null default '', city text not null default '', state text not null default '', pin text not null default '',
  payment_terms text not null default '', default_rate numeric(18,6) not null default 0 check(default_rate>=0),
  lead_days integer not null default 7 check(lead_days>=0), loss_tolerance numeric(9,6) not null default 0 check(loss_tolerance between 0 and 100),
  notes text not null default '', archived boolean not null default false,
  created_by uuid not null references auth.users(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(organization_id,code), unique(organization_id,id)
);
create table public.materials (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id),
  code text not null, name text not null, category text not null, description text not null default '',
  unit_id uuid not null, material_value numeric(18,6) not null check(material_value>=0),
  gsm text not null default '', width text not null default '', yarn_count text not null default '', composition text not null default '',
  colour text not null default '', shade text not null default '', size text not null default '', style_number text not null default '', buyer_reference text not null default '',
  notes text not null default '', archived boolean not null default false, created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(organization_id,code), unique(organization_id,id), foreign key(organization_id,unit_id) references public.units(organization_id,id)
);
create table public.material_aliases (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, material_id uuid not null, alias text not null,
  foreign key(organization_id,material_id) references public.materials(organization_id,id), unique(organization_id,alias)
);
create table public.unit_conversions (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, material_id uuid not null, from_unit_id uuid not null,
  to_unit_id uuid not null, factor numeric(18,9) not null check(factor>0), lot text not null default '', evidence text not null check(length(evidence)>0),
  foreign key(organization_id,material_id) references public.materials(organization_id,id),
  foreign key(organization_id,from_unit_id) references public.units(organization_id,id), foreign key(organization_id,to_unit_id) references public.units(organization_id,id),
  unique(organization_id,material_id,from_unit_id,to_unit_id,lot)
);
create table public.processes (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id),
  name text not null, input_type text not null default '', output_type text not null default '', measurement_basis text not null default 'same_unit',
  allowed_loss numeric(9,6) not null default 0 check(allowed_loss between 0 and 100), allowed_gain numeric(9,6) not null default 0 check(allowed_gain between 0 and 100),
  lead_days integer not null default 7 check(lead_days>=0), billing_basis text not null default 'accepted' check(billing_basis in ('issued','received','accepted','fixed','approved_operation')),
  inspection_required boolean not null default true, archived boolean not null default false,
  unique(organization_id,name), unique(organization_id,id)
);
create table public.rate_agreements (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id),
  vendor_id uuid not null, process_id uuid not null, material_id uuid not null, unit_id uuid not null,
  starts_on date not null, ends_on date, rate numeric(18,6) not null check(rate>=0), currency text not null default 'INR',
  billing_basis text not null check(billing_basis in ('issued','received','accepted','fixed','approved_operation')),
  loss_tolerance numeric(9,6) not null check(loss_tolerance between 0 and 100), additional_charges numeric(18,6) not null default 0 check(additional_charges>=0),
  terms text not null default '', check(ends_on is null or ends_on>=starts_on),
  unique(organization_id,id), foreign key(organization_id,vendor_id) references public.vendors(organization_id,id),
  foreign key(organization_id,process_id) references public.processes(organization_id,id), foreign key(organization_id,material_id) references public.materials(organization_id,id),
  foreign key(organization_id,unit_id) references public.units(organization_id,id)
);
create table public.document_sequences (
  organization_id uuid not null references public.organizations(id), prefix text not null, year integer not null, last_value bigint not null,
  primary key(organization_id,prefix,year)
);
create table public.job_orders (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id),
  number text not null, vendor_id uuid not null, process_id uuid not null, agreement_id uuid,
  buyer_reference text not null default '', style_number text not null default '', priority text not null default 'normal' check(priority in ('low','normal','high','urgent')),
  issue_date date not null, due_date date not null check(due_date>=issue_date),
  status text not null default 'draft' check(status in ('draft','approved','partially_issued','issued','in_process','partially_received','awaiting_inspection','awaiting_reconciliation','disputed','reconciled','closed','cancelled')),
  notes text not null default '', completed_at timestamptz, created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(organization_id,number), unique(organization_id,id),
  foreign key(organization_id,vendor_id) references public.vendors(organization_id,id),
  foreign key(organization_id,process_id) references public.processes(organization_id,id),
  foreign key(organization_id,agreement_id) references public.rate_agreements(organization_id,id)
);
create table public.job_order_lines (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, job_order_id uuid not null,
  material_id uuid not null, unit_id uuid not null, lot text not null default '', shade text not null default '', batch text not null default '',
  planned_quantity numeric(18,6) not null check(planned_quantity>0), rate numeric(18,6) not null check(rate>=0), material_value numeric(18,6) not null check(material_value>=0),
  billing_basis text not null check(billing_basis in ('issued','received','accepted','fixed','approved_operation')),
  allowed_loss numeric(9,6) not null check(allowed_loss between 0 and 100), allowed_gain numeric(9,6) not null check(allowed_gain between 0 and 100),
  additional_charges numeric(18,6) not null default 0 check(additional_charges>=0),
  foreign key(organization_id,job_order_id) references public.job_orders(organization_id,id),
  foreign key(organization_id,material_id) references public.materials(organization_id,id),
  foreign key(organization_id,unit_id) references public.units(organization_id,id),
  unique(organization_id,id), unique(organization_id,job_order_id,id)
);
create table public.material_issues (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, job_order_id uuid not null, number text not null,
  posted_on date not null, vehicle text not null default '', transporter text not null default '', remarks text not null default '',
  created_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
  foreign key(organization_id,job_order_id) references public.job_orders(organization_id,id),
  unique(organization_id,number), unique(organization_id,id), unique(organization_id,job_order_id,id)
);
create table public.material_issue_lines (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, job_order_id uuid not null, issue_id uuid not null, job_line_id uuid not null,
  entered_quantity numeric(18,6) not null check(entered_quantity>0), entered_unit_id uuid not null, quantity numeric(18,6) not null check(quantity>0),
  movement_type text not null default 'issue' check(movement_type in ('issue','rework_issue')),
  foreign key(organization_id,job_order_id,issue_id) references public.material_issues(organization_id,job_order_id,id),
  foreign key(organization_id,job_order_id,job_line_id) references public.job_order_lines(organization_id,job_order_id,id),
  foreign key(organization_id,entered_unit_id) references public.units(organization_id,id), unique(organization_id,id), unique(organization_id,job_line_id,id)
);
create table public.material_receipts (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, job_order_id uuid not null, number text not null,
  posted_on date not null, remarks text not null default '', created_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
  foreign key(organization_id,job_order_id) references public.job_orders(organization_id,id),
  unique(organization_id,number), unique(organization_id,id), unique(organization_id,job_order_id,id)
);
create table public.material_receipt_lines (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, job_order_id uuid not null, receipt_id uuid not null, job_line_id uuid not null,
  entered_quantity numeric(18,6) not null check(entered_quantity>0), entered_unit_id uuid not null, quantity numeric(18,6) not null check(quantity>0),
  accepted numeric(18,6) not null default 0 check(accepted>=0), rejected numeric(18,6) not null default 0 check(rejected>=0),
  rework numeric(18,6) not null default 0 check(rework>=0), pending_inspection numeric(18,6) not null default 0 check(pending_inspection>=0),
  unused numeric(18,6) not null default 0 check(unused>=0), scrap numeric(18,6) not null default 0 check(scrap>=0),
  gross_weight numeric(18,6), tare_weight numeric(18,6),
  check(accepted+rejected+rework+pending_inspection+unused+scrap=quantity),
  check(gross_weight is null or (gross_weight>=0 and tare_weight>=0 and gross_weight>=tare_weight)),
  foreign key(organization_id,job_order_id,receipt_id) references public.material_receipts(organization_id,job_order_id,id),
  foreign key(organization_id,job_order_id,job_line_id) references public.job_order_lines(organization_id,job_order_id,id),
  foreign key(organization_id,entered_unit_id) references public.units(organization_id,id), unique(organization_id,id), unique(organization_id,job_line_id,id)
);
create table public.receipt_allocations (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, job_line_id uuid not null, receipt_line_id uuid not null, issue_line_id uuid not null,
  quantity numeric(18,6) not null check(quantity>0),
  foreign key(organization_id,job_line_id,receipt_line_id) references public.material_receipt_lines(organization_id,job_line_id,id),
  foreign key(organization_id,job_line_id,issue_line_id) references public.material_issue_lines(organization_id,job_line_id,id),
  unique(organization_id,receipt_line_id,issue_line_id)
);
create table public.quality_inspections (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, receipt_line_id uuid not null,
  accepted numeric(18,6) not null check(accepted>=0), rejected numeric(18,6) not null check(rejected>=0), rework numeric(18,6) not null check(rework>=0),
  notes text not null default '', created_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
  foreign key(organization_id,receipt_line_id) references public.material_receipt_lines(organization_id,id)
);
create table public.material_ledger (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, job_line_id uuid not null, source_id uuid not null,
  movement_type text not null check(movement_type in ('issue','receipt','unused_return','scrap_return','rework_issue','rework_receipt','adjustment','reversal','approved_loss')),
  quantity numeric(18,6) not null check(quantity<>0), posted_on date not null, created_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
  foreign key(organization_id,job_line_id) references public.job_order_lines(organization_id,id),
  unique(organization_id,source_id,movement_type)
);
create table public.reconciliation_results (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, job_line_id uuid not null,
  issued numeric(18,6) not null, received numeric(18,6) not null, unused numeric(18,6) not null, scrap numeric(18,6) not null,
  actual_loss numeric(18,6) not null, allowed_loss numeric(24,12) not null, excess_loss numeric(24,12) not null,
  gain numeric(18,6) not null, exposure numeric(30,2) not null, created_at timestamptz not null default now(),
  foreign key(organization_id,job_line_id) references public.job_order_lines(organization_id,id), unique(organization_id,job_line_id)
);
create table public.vendor_invoices (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, vendor_id uuid not null, job_order_id uuid not null, number text not null,
  invoice_date date not null, approval_status text not null default 'pending' check(approval_status in ('pending','approved','rejected')),
  payment_status text not null default 'unpaid' check(payment_status in ('unpaid','paid','partial')),
  created_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
  foreign key(organization_id,vendor_id) references public.vendors(organization_id,id),
  foreign key(organization_id,job_order_id) references public.job_orders(organization_id,id), unique(organization_id,id), unique(organization_id,job_order_id,id)
);
create unique index invoice_vendor_number on public.vendor_invoices(organization_id,vendor_id,lower(trim(number)));
create table public.vendor_invoice_lines (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, job_order_id uuid not null, invoice_id uuid not null, job_line_id uuid not null,
  quantity numeric(18,6) not null check(quantity>0), billed_rate numeric(18,6) not null check(billed_rate>=0),
  additional_charges numeric(18,6) not null default 0 check(additional_charges>=0), tax numeric(18,2) not null default 0 check(tax>=0),
  pretax numeric(30,2) not null check(pretax>=0), expected numeric(30,2) not null check(expected>=0),
  exposure numeric(30,2) not null check(exposure>=0), flags text[] not null default '{}',
  foreign key(organization_id,job_order_id,invoice_id) references public.vendor_invoices(organization_id,job_order_id,id),
  foreign key(organization_id,job_order_id,job_line_id) references public.job_order_lines(organization_id,job_order_id,id)
);
create table public.discrepancies (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, job_order_id uuid not null, source_id uuid not null,
  reference text not null, type text not null, severity text not null check(severity in ('low','medium','high','critical')),
  expected numeric(30,6), actual numeric(30,6), exposure numeric(30,2) not null default 0 check(exposure>=0), explanation text not null,
  status text not null default 'open' check(status in ('open','under_review','awaiting_vendor','accepted','resolved','dismissed','reopened')),
  resolution_notes text not null default '', assigned_to uuid, due_date date, created_at timestamptz not null default now(), resolved_at timestamptz,
  foreign key(organization_id,job_order_id) references public.job_orders(organization_id,id), unique(organization_id,id), unique(organization_id,reference)
);
create table public.discrepancy_comments (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, discrepancy_id uuid not null,
  body text not null check(length(trim(body))>0), created_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
  foreign key(organization_id,discrepancy_id) references public.discrepancies(organization_id,id)
);
create table public.documents (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id), job_order_id uuid,
  name text not null, storage_path text not null unique, content_type text not null, size_bytes bigint not null check(size_bytes>0 and size_bytes<=10485760),
  created_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
  foreign key(organization_id,job_order_id) references public.job_orders(organization_id,id)
);
create table public.import_batches (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id),
  file_name text not null, digest text not null, kind text not null, created_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
  unique(organization_id,kind,digest), unique(organization_id,id)
);
create table public.import_rows (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, batch_id uuid not null, row_number integer not null check(row_number>0), source jsonb not null,
  entity_id uuid, foreign key(organization_id,batch_id) references public.import_batches(organization_id,id), unique(organization_id,batch_id,row_number)
);
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id),
  actor_id uuid not null references auth.users(id), action text not null, entity_type text not null, entity_id uuid, previous jsonb, current jsonb,
  created_at timestamptz not null default now()
);
create table public.command_requests (
  organization_id uuid not null references public.organizations(id), request_id uuid not null, actor_id uuid not null references auth.users(id),
  action text not null, result jsonb, primary key(organization_id,request_id)
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id),
  title text not null, body text not null, created_at timestamptz not null default now()
);
