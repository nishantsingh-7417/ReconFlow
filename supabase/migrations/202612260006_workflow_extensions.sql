-- Extend the transactional command entry point without allowing direct access
-- to the original implementation.
alter function public.rf_command(uuid,uuid,text,jsonb) rename to rf_command_core;
-- The old function used its implicit PL/pgSQL parameter label when referring
-- to request_id. Preserve that reference after renaming the function.
do $$
declare definition text;
begin
  select pg_get_functiondef('public.rf_command_core(uuid,uuid,text,jsonb)'::regprocedure) into definition;
  execute replace(definition,'rf_command.request_id','rf_command_core.request_id');
end $$;
revoke all on function public.rf_command_core(uuid,uuid,text,jsonb) from authenticated,anon,public;

create function public.rf_command(org uuid, request_id uuid, action_name text, payload jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare actor uuid:=auth.uid(); v_result jsonb; entity uuid; j job_orders; m materials; a rate_agreements;
        ln job_order_lines; b jsonb; duplicate_invoice vendor_invoices; all_issued boolean; any_issued boolean; any_receipt boolean; any_pending boolean; any_outstanding boolean;
begin
  perform rf_require(org);
  perform 1 from organizations where id=org for update;
  select cr.result into v_result from command_requests cr where cr.organization_id=org and cr.request_id=rf_command.request_id and cr.actor_id=actor and cr.action=action_name;
  if found then return v_result; end if;
  if action_name='invoice' then
    perform rf_require(org,array['owner','admin','accountant']);
    select * into j from job_orders where organization_id=org and id=(payload->>'job_id')::uuid;
    if not found then raise exception 'Job order not found'; end if;
    select * into duplicate_invoice from vendor_invoices where organization_id=org and vendor_id=j.vendor_id
      and lower(trim(number))=lower(trim(payload->>'number'));
    if found then
      insert into command_requests(organization_id,request_id,actor_id,action) values(org,request_id,actor,action_name);
      if not exists(select 1 from discrepancies where organization_id=org and source_id=duplicate_invoice.id and type='Duplicate invoice') then
        perform rf_discrepancy(org,j.id,duplicate_invoice.id,'Duplicate invoice',null,null,0,'An existing vendor invoice has this number. The attempted duplicate was not posted.');
      end if;
      insert into audit_logs(organization_id,actor_id,action,entity_type,entity_id,current)
      values(org,actor,'duplicate_invoice','invoice',duplicate_invoice.id,jsonb_build_object('number',payload->>'number','job_order_id',j.id));
      v_result:=jsonb_build_object('id',duplicate_invoice.id,'warning','Duplicate invoice flagged for review. No additional invoice was posted.');
      update command_requests cr set result=v_result where cr.organization_id=org and cr.request_id=rf_command.request_id;
      return v_result;
    end if;
  end if;
  if action_name not in ('job_line','document','close') then
    v_result:=rf_command_core(org,request_id,action_name,payload);
    if action_name in ('issue','receipt','rework_issue','inspect') then
      select * into j from job_orders where organization_id=org and id=(payload->>'job_id')::uuid;
      all_issued:=true; any_issued:=false; any_receipt:=false; any_pending:=false; any_outstanding:=false;
      for ln in select * from job_order_lines where organization_id=org and job_order_id=j.id loop
        b:=rf_line_balance(org,ln.id);
        all_issued:=all_issued and (b->>'issued')::numeric>=ln.planned_quantity;
        any_issued:=any_issued or (b->>'issued')::numeric>0;
        any_receipt:=any_receipt or (b->>'received')::numeric>0;
        any_pending:=any_pending or (b->>'pending_inspection')::numeric>0;
        any_outstanding:=any_outstanding or (b->>'issued')::numeric+(b->>'rework_issued')::numeric>(b->>'received')::numeric;
      end loop;
      update job_orders set status=case when any_pending then 'awaiting_inspection'
        when action_name='rework_issue' then 'in_process'
        when any_receipt and (any_outstanding or not all_issued) then 'partially_received'
        when any_receipt then 'awaiting_reconciliation'
        when all_issued then 'issued' when any_issued then 'partially_issued' else 'approved' end,updated_at=now() where id=j.id;
    elsif action_name='discrepancy' and payload->>'status' in ('open','reopened','under_review','awaiting_vendor') then
      update job_orders set status='disputed',updated_at=now() where organization_id=org and completed_at is not null
      and id=(select job_order_id from discrepancies where organization_id=org and id=(payload->>'id')::uuid);
    end if;
    return v_result;
  end if;
  insert into command_requests(organization_id,request_id,actor_id,action) values(org,request_id,actor,action_name);
  if action_name='job_line' then
    perform rf_require(org,array['owner','admin','production_manager']);
    select * into j from job_orders where organization_id=org and id=(payload->>'job_id')::uuid and status='draft';
    if not found then raise exception 'Add material lines only while the order is in draft'; end if;
    select * into m from materials where organization_id=org and id=(payload->>'material_id')::uuid and not archived;
    if not found then raise exception 'Select an active material'; end if;
    if nullif(payload->>'agreement_id','') is not null then
      select * into a from rate_agreements where organization_id=org and id=(payload->>'agreement_id')::uuid and vendor_id=j.vendor_id and process_id=j.process_id and material_id=m.id and unit_id=m.unit_id and starts_on<=j.issue_date and (ends_on is null or ends_on>=j.issue_date);
      if not found then raise exception 'Rate agreement is not applicable to this material line'; end if;
    end if;
    if coalesce(a.billing_basis,payload->>'billing_basis')='approved_operation' then raise exception 'Approved operation billing requires a recorded operation quantity'; end if;
    insert into job_order_lines(organization_id,job_order_id,material_id,unit_id,lot,shade,batch,planned_quantity,rate,material_value,billing_basis,allowed_loss,allowed_gain,additional_charges)
    values(org,j.id,m.id,m.unit_id,coalesce(payload->>'lot',''),coalesce(payload->>'shade',''),coalesce(payload->>'batch',''),(payload->>'quantity')::numeric,coalesce(a.rate,(payload->>'rate')::numeric),m.material_value,coalesce(a.billing_basis,payload->>'billing_basis'),coalesce(a.loss_tolerance,(payload->>'allowed_loss')::numeric),(payload->>'allowed_gain')::numeric,coalesce(a.additional_charges,0)) returning id into entity;
  elsif action_name='close' then
    perform rf_require(org,array['owner','admin']);
    select * into j from job_orders where organization_id=org and id=(payload->>'job_id')::uuid and status='reconciled' and completed_at is not null;
    if not found then raise exception 'Only completed and reconciled orders can be closed'; end if;
    if exists(select 1 from discrepancies where organization_id=org and job_order_id=j.id and status not in ('resolved','accepted','dismissed')) then raise exception 'Resolve open discrepancies before closing'; end if;
    if exists(select 1 from vendor_invoices where organization_id=org and job_order_id=j.id and approval_status='pending') then raise exception 'Decide pending invoices before closing'; end if;
    update job_orders set status='closed',updated_at=now() where id=j.id; entity:=j.id;
  else
    perform rf_require(org,array['owner','admin','store_manager','production_manager','accountant','quality_inspector']);
    entity:=(payload->>'id')::uuid;
    if payload->>'storage_path' not like org::text||'/'||entity::text||'.%' or payload->>'storage_path' !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.[a-z0-9]+$' then raise exception 'Invalid organization document path'; end if;
    if payload->>'content_type' not in ('application/pdf','image/jpeg','image/png','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','text/csv') then raise exception 'Unsupported document type'; end if;
    insert into documents(id,organization_id,job_order_id,name,storage_path,content_type,size_bytes,created_by)
    values(entity,org,nullif(payload->>'job_order_id','')::uuid,left(payload->>'name',255),payload->>'storage_path',payload->>'content_type',(payload->>'size_bytes')::bigint,actor);
  end if;
  insert into audit_logs(organization_id,actor_id,action,entity_type,entity_id,current) values(org,actor,action_name,action_name,entity,payload);
  v_result:=jsonb_build_object('id',entity);
  update command_requests cr set result=v_result where cr.organization_id=org and cr.request_id=rf_command.request_id;
  return v_result;
end $$;
revoke all on function public.rf_command(uuid,uuid,text,jsonb) from public,anon;
grant execute on function public.rf_command(uuid,uuid,text,jsonb) to authenticated;
