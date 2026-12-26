-- Preserve PostgreSQL numeric precision across JSON transport and take a second
-- line of defense against direct changes to posted records.
create function public.rf_numeric_strings(row_data jsonb) returns jsonb
language sql immutable set search_path=public,pg_temp as $$
  select coalesce(jsonb_object_agg(key,case when jsonb_typeof(value)='number' then to_jsonb(value#>>'{}') else value end),'{}'::jsonb)
  from jsonb_each(row_data)
$$;
revoke all on function public.rf_numeric_strings(jsonb) from public;

create or replace function public.rf_snapshot(org uuid) returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare r text; t text; result jsonb; rows jsonb;
begin
  r:=rf_require(org);
  select jsonb_build_object('organization',to_jsonb(o),'role',r) into result from organizations o where id=org;
  foreach t in array array['vendors','materials','units','unit_conversions','material_aliases','processes','rate_agreements','job_orders','job_order_lines','material_issues','material_issue_lines','material_receipts','material_receipt_lines','receipt_allocations','quality_inspections','material_ledger','reconciliation_results','discrepancies','discrepancy_comments','documents','notifications','organization_settings'] loop
    execute format('select coalesce(jsonb_agg(public.rf_numeric_strings(to_jsonb(x))),''[]''::jsonb) from public.%I x where organization_id=$1',t) into rows using org;
    result:=result||jsonb_build_object(t,rows);
  end loop;
  if r in ('owner','admin','accountant') then
    select coalesce(jsonb_agg(public.rf_numeric_strings(to_jsonb(x))),'[]') into rows from vendor_invoices x where organization_id=org;
    result:=result||jsonb_build_object('vendor_invoices',rows);
    select coalesce(jsonb_agg(public.rf_numeric_strings(to_jsonb(x))),'[]') into rows from vendor_invoice_lines x where organization_id=org;
    result:=result||jsonb_build_object('vendor_invoice_lines',rows);
  else result:=result||'{"vendor_invoices":[],"vendor_invoice_lines":[]}'::jsonb; end if;
  if r in ('owner','admin') then
    select coalesce(jsonb_agg(public.rf_numeric_strings(to_jsonb(x))),'[]') into rows from organization_members x where organization_id=org;
    result:=result||jsonb_build_object('organization_members',rows);
    select coalesce(jsonb_agg(public.rf_numeric_strings(to_jsonb(x))),'[]') into rows from organization_invitations x where organization_id=org;
    result:=result||jsonb_build_object('organization_invitations',rows);
    select coalesce(jsonb_agg(public.rf_numeric_strings(to_jsonb(x))),'[]') into rows from (select * from audit_logs where organization_id=org order by created_at desc limit 300) x;
    result:=result||jsonb_build_object('audit_logs',rows);
    select coalesce(jsonb_agg(public.rf_numeric_strings(to_jsonb(x))),'[]') into rows from import_batches x where organization_id=org;
    result:=result||jsonb_build_object('import_batches',rows);
  else result:=result||'{"organization_members":[],"organization_invitations":[],"audit_logs":[],"import_batches":[]}'::jsonb; end if;
  return result;
end $$;

create function public.rf_immutable() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  raise exception 'Posted records are immutable; use an authorized compensating transaction';
end $$;
create function public.rf_finite_numeric() returns trigger language plpgsql set search_path=public,pg_temp as $$
declare item record;
begin
  for item in select key,value from jsonb_each(to_jsonb(new)) loop
    if jsonb_typeof(item.value)='string' and item.value#>>'{}' in ('NaN','Infinity','-Infinity')
       and exists(select 1 from information_schema.columns where table_schema=TG_TABLE_SCHEMA and table_name=TG_TABLE_NAME and column_name=item.key and data_type='numeric')
    then raise exception 'Non-finite numeric values are invalid'; end if;
  end loop;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['material_issues','material_issue_lines','material_receipts','material_receipt_lines','receipt_allocations','quality_inspections','material_ledger','reconciliation_results','vendor_invoice_lines','audit_logs','import_rows'] loop
    execute format('create trigger immutable_posted before update or delete on public.%I for each row execute function public.rf_immutable()',t);
  end loop;
  foreach t in array array['vendors','materials','unit_conversions','processes','rate_agreements','job_order_lines','material_issue_lines','material_receipt_lines','receipt_allocations','quality_inspections','material_ledger','reconciliation_results','vendor_invoice_lines','discrepancies'] loop
    execute format('create trigger finite_numeric before insert or update on public.%I for each row execute function public.rf_finite_numeric()',t);
  end loop;
end $$;
alter table public.vendors add constraint vendor_required_text check(length(trim(code))>0 and length(trim(name))>0);
alter table public.materials add constraint material_required_text check(length(trim(code))>0 and length(trim(name))>0);
alter table public.processes add constraint process_required_text check(length(trim(name))>0);
alter table public.units add constraint unit_required_text check(length(trim(code))>0 and length(trim(name))>0);
alter table public.vendor_invoices add constraint invoice_number_nonblank check(length(trim(number))>0);
revoke all on function public.rf_immutable(),public.rf_finite_numeric() from public;
