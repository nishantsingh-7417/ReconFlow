create or replace function public.rf_role(org uuid) returns text
language sql stable security definer set search_path=public,pg_temp as $$
  select role from public.organization_members where organization_id=org and user_id=auth.uid()
$$;
create or replace function public.rf_require(org uuid, roles text[] default null) returns text
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare r text;
begin
  r := public.rf_role(org);
  if r is null or (roles is not null and not (r=any(roles))) then raise exception 'You do not have permission for this organization or action' using errcode='42501'; end if;
  return r;
end $$;
alter table public.profiles enable row level security;
create policy profile_self on public.profiles for select to authenticated using(id=auth.uid());
alter table public.organizations enable row level security;
create policy organization_member on public.organizations for select to authenticated using(public.rf_role(id) is not null);
do $$
declare t text;
begin
  foreach t in array array['organization_members','organization_settings','organization_invitations','units','vendors','materials','material_aliases','unit_conversions','processes','rate_agreements','document_sequences','job_orders','job_order_lines','material_issues','material_issue_lines','material_receipts','material_receipt_lines','receipt_allocations','quality_inspections','material_ledger','reconciliation_results','vendor_invoices','vendor_invoice_lines','discrepancies','discrepancy_comments','documents','import_batches','import_rows','audit_logs','command_requests','notifications'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('create index %I on public.%I(organization_id)',t||'_tenant_idx',t);
    if t in ('organization_invitations','audit_logs','command_requests','document_sequences','import_batches','import_rows') then
      execute format('create policy tenant_read on public.%I for select to authenticated using(public.rf_role(organization_id) in (''owner'',''admin''))',t);
    elsif t in ('vendor_invoices','vendor_invoice_lines') then
      execute format('create policy tenant_read on public.%I for select to authenticated using(public.rf_role(organization_id) in (''owner'',''admin'',''accountant''))',t);
    else
      execute format('create policy tenant_read on public.%I for select to authenticated using(public.rf_role(organization_id) is not null)',t);
    end if;
  end loop;
end $$;
-- Remove any implicit Supabase table grants. Clients access the narrow RPC interface.
revoke all on all tables in schema public from anon, authenticated;
grant select on public.profiles,public.organizations,public.organization_members,public.organization_settings,public.units,public.vendors,public.materials,public.material_aliases,public.unit_conversions,public.processes,public.rate_agreements,public.job_orders,public.job_order_lines,public.material_issues,public.material_issue_lines,public.material_receipts,public.material_receipt_lines,public.receipt_allocations,public.quality_inspections,public.material_ledger,public.reconciliation_results,public.vendor_invoices,public.vendor_invoice_lines,public.discrepancies,public.discrepancy_comments,public.documents,public.notifications to authenticated;
revoke all on function public.rf_role(uuid),public.rf_require(uuid,text[]) from public;
grant execute on function public.rf_role(uuid) to authenticated;
