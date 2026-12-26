-- Reversals retain the original posted document and allocation history.
create table public.material_reversals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  job_line_id uuid not null,
  issue_line_id uuid,
  receipt_line_id uuid,
  reason text not null check(length(trim(reason))>0),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  check(num_nonnulls(issue_line_id,receipt_line_id)=1),
  foreign key(organization_id,job_line_id,issue_line_id) references public.material_issue_lines(organization_id,job_line_id,id),
  foreign key(organization_id,job_line_id,receipt_line_id) references public.material_receipt_lines(organization_id,job_line_id,id),
  unique(organization_id,issue_line_id),
  unique(organization_id,receipt_line_id)
);
alter table public.material_reversals enable row level security;
create policy tenant_read on public.material_reversals for select to authenticated using(public.rf_role(organization_id) is not null);
revoke all on public.material_reversals from anon,authenticated;
grant select on public.material_reversals to authenticated;
create trigger immutable_posted before update or delete on public.material_reversals for each row execute function public.rf_immutable();

create or replace function public.rf_line_balance(org uuid,line uuid) returns jsonb
language sql stable set search_path=public,pg_temp as $$
  with issues as (
    select x.* from material_issue_lines x where x.organization_id=org and x.job_line_id=line
      and not exists(select 1 from material_reversals r where r.organization_id=org and r.issue_line_id=x.id)
  ), receipts as (
    select x.* from material_receipt_lines x where x.organization_id=org and x.job_line_id=line
      and not exists(select 1 from material_reversals r where r.organization_id=org and r.receipt_line_id=x.id)
  ), inspections as (
    select i.* from quality_inspections i join receipts r on r.id=i.receipt_line_id where i.organization_id=org
  )
  select jsonb_build_object(
    'issued',coalesce((select sum(quantity) from issues where movement_type='issue'),0),
    'rework_issued',coalesce((select sum(quantity) from issues where movement_type='rework_issue'),0),
    'received',coalesce((select sum(quantity) from receipts),0),
    'unused',coalesce((select sum(unused) from receipts),0),
    'scrap',coalesce((select sum(scrap) from receipts),0),
    'accepted',coalesce((select sum(accepted) from receipts),0)+coalesce((select sum(accepted) from inspections),0),
    'rejected',coalesce((select sum(rejected) from receipts),0)+coalesce((select sum(rejected) from inspections),0),
    'rework',coalesce((select sum(rework) from receipts),0)+coalesce((select sum(rework) from inspections),0),
    'pending_inspection',coalesce((select sum(pending_inspection) from receipts),0)-coalesce((select sum(accepted+rejected+rework) from inspections),0)
  )
$$;

-- Migrate the original FIFO allocation query to ignore compensated movements.
-- Assert the prior query fragments so a future schema change cannot silently
-- leave the old allocation rule in place.
do $$
declare definition text; modified text;
begin
  select pg_get_functiondef('public.rf_command_core(uuid,uuid,text,jsonb)'::regprocedure) into definition;
  modified:=replace(definition,
    'a.organization_id=org and a.issue_line_id=il.id',
    'a.organization_id=org and a.issue_line_id=il.id and not exists(select 1 from material_reversals rv where rv.organization_id=org and rv.receipt_line_id=a.receipt_line_id)');
  modified:=replace(modified,
    'il.organization_id=org and il.job_line_id=ln.id order by',
    'il.organization_id=org and il.job_line_id=ln.id and not exists(select 1 from material_reversals rv where rv.organization_id=org and rv.issue_line_id=il.id) order by');
  modified:=replace(modified,
    'job_line_id=ln.id and id=(payload->>''receipt_line_id'')::uuid;',
    'job_line_id=ln.id and id=(payload->>''receipt_line_id'')::uuid and not exists(select 1 from material_reversals rv where rv.organization_id=org and rv.receipt_line_id=material_receipt_lines.id);');
  if modified=definition or position('rv.receipt_line_id=a.receipt_line_id' in modified)=0 or position('rv.issue_line_id=il.id' in modified)=0 then
    raise exception 'Expected receipt allocation query was not found';
  end if;
  execute modified;
end $$;

create function public.rf_reverse_material(org uuid,request_id uuid,kind text,source_line uuid,reason text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare actor uuid:=auth.uid(); ln job_order_lines; j job_orders; il material_issue_lines; rl material_receipt_lines;
  reversal uuid; prior jsonb; amount numeric; b jsonb; item job_order_lines; all_issued boolean:=true; any_issued boolean:=false; any_received boolean:=false; any_pending boolean:=false; any_outstanding boolean:=false;
begin
  perform rf_require(org,array['owner','admin']);
  perform 1 from organizations where id=org for update;
  select cr.result into prior from command_requests cr where cr.organization_id=org and cr.request_id=rf_reverse_material.request_id and cr.actor_id=actor and cr.action='reversal';
  if found then return prior; end if;
  if length(trim(reason)) not between 3 and 3000 then raise exception 'A reversal reason is required'; end if;
  if kind='issue' then
    select * into il from material_issue_lines where organization_id=org and id=source_line;
    if not found then raise exception 'Issue line not found'; end if;
    if exists(select 1 from receipt_allocations a where a.organization_id=org and a.issue_line_id=il.id and not exists(select 1 from material_reversals r where r.organization_id=org and r.receipt_line_id=a.receipt_line_id)) then
      raise exception 'Reverse allocated receipts before reversing this issue';
    end if;
    select * into ln from job_order_lines where organization_id=org and id=il.job_line_id;
    amount:=-il.quantity;
  elsif kind='receipt' then
    select * into rl from material_receipt_lines where organization_id=org and id=source_line;
    if not found then raise exception 'Receipt line not found'; end if;
    if exists(select 1 from quality_inspections where organization_id=org and receipt_line_id=rl.id) then raise exception 'Inspection history requires a manual review before reversal'; end if;
    if exists(select 1 from material_issue_lines x where x.organization_id=org and x.job_line_id=rl.job_line_id and x.movement_type='rework_issue'
      and not exists(select 1 from material_reversals r where r.organization_id=org and r.issue_line_id=x.id)) then raise exception 'Reverse dependent rework issues first'; end if;
    select * into ln from job_order_lines where organization_id=org and id=rl.job_line_id;
    amount:=rl.quantity;
  else raise exception 'Unsupported movement reversal'; end if;
  select * into j from job_orders where organization_id=org and id=ln.job_order_id;
  if j.completed_at is not null or j.status in ('cancelled','closed') then raise exception 'Completed or closed jobs require manual review before any correction'; end if;
  if exists(select 1 from vendor_invoice_lines l join vendor_invoices i on i.organization_id=l.organization_id and i.id=l.invoice_id where l.organization_id=org and l.job_line_id=ln.id and i.approval_status<>'rejected') then raise exception 'Review dependent vendor invoices before reversing material'; end if;
  insert into command_requests(organization_id,request_id,actor_id,action) values(org,request_id,actor,'reversal');
  insert into material_reversals(organization_id,job_line_id,issue_line_id,receipt_line_id,reason,created_by)
  values(org,ln.id,il.id,rl.id,trim(reason),actor) returning id into reversal;
  insert into material_ledger(organization_id,job_line_id,source_id,movement_type,quantity,posted_on,created_by)
  values(org,ln.id,reversal,'reversal',amount,(now() at time zone 'Asia/Kolkata')::date,actor);
  for item in select * from job_order_lines where organization_id=org and job_order_id=j.id loop
    b:=rf_line_balance(org,item.id);
    all_issued:=all_issued and (b->>'issued')::numeric>=item.planned_quantity;
    any_issued:=any_issued or (b->>'issued')::numeric>0;
    any_received:=any_received or (b->>'received')::numeric>0;
    any_pending:=any_pending or (b->>'pending_inspection')::numeric>0;
    any_outstanding:=any_outstanding or (b->>'issued')::numeric+(b->>'rework_issued')::numeric>(b->>'received')::numeric;
  end loop;
  update job_orders set status=case when any_pending then 'awaiting_inspection' when any_received and (any_outstanding or not all_issued) then 'partially_received'
    when any_received then 'awaiting_reconciliation' when all_issued then 'issued' when any_issued then 'partially_issued' else 'approved' end,updated_at=now() where id=j.id;
  if kind='receipt' then
    update discrepancies set status='dismissed',resolution_notes='Receipt reversed: '||trim(reason),resolved_at=now()
    where organization_id=org and source_id=source_line and type='Quality rejection' and status not in ('resolved','dismissed','accepted');
  end if;
  insert into audit_logs(organization_id,actor_id,action,entity_type,entity_id,current) values(org,actor,'reversal','material_movement',reversal,jsonb_build_object('source_line',source_line,'kind',kind,'reason',reason));
  prior:=jsonb_build_object('id',reversal);
  update command_requests cr set result=prior where cr.organization_id=org and cr.request_id=rf_reverse_material.request_id;
  return prior;
end $$;
revoke all on function public.rf_reverse_material(uuid,uuid,text,uuid,text) from public,anon;
grant execute on function public.rf_reverse_material(uuid,uuid,text,uuid,text) to authenticated;

do $$
declare definition text; modified text;
begin
  select pg_get_functiondef('public.rf_snapshot(uuid)'::regprocedure) into definition;
  modified:=replace(definition,'''material_ledger'',''reconciliation_results''','''material_ledger'',''material_reversals'',''reconciliation_results''');
  if modified=definition then raise exception 'Expected snapshot table list was not found'; end if;
  execute modified;
end $$;
