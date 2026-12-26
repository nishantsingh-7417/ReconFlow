create function public.rf_number(org uuid,p text) returns text
language plpgsql set search_path=public,pg_temp as $$
declare y integer := extract(year from now() at time zone 'Asia/Kolkata'); n bigint;
begin
  insert into document_sequences(organization_id,prefix,year,last_value) values(org,p,y,1)
  on conflict(organization_id,prefix,year) do update set last_value=document_sequences.last_value+1 returning last_value into n;
  return p||'-'||y||'-'||lpad(n::text,greatest(5,length(n::text)),'0');
end $$;

create function public.rf_create_org(org_name text) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare org uuid; actor uuid:=auth.uid();
begin
  if actor is null then raise exception 'Login required' using errcode='42501'; end if;
  insert into profiles(id) values(actor) on conflict do nothing;
  insert into organizations(name,created_by) values(trim(org_name),actor) returning id into org;
  insert into organization_members values(org,actor,'owner',now());
  insert into organization_settings(organization_id) values(org);
  insert into units(organization_id,code,name)
  select org,code,name from (values ('kg','Kilogram'),('g','Gram'),('m','Metre'),('pc','Piece'),('dz','Dozen'),('roll','Roll'),('bag','Bag'),('box','Box'),('cone','Cone'),('set','Set')) as u(code,name);
  insert into processes(organization_id,name,allowed_loss,allowed_gain,lead_days) select org,name,5,2,7
  from unnest(array['Knitting','Dyeing','Printing','Embroidery','Washing','Stitching','Finishing','Cutting','Machining','Polishing']) as name;
  insert into audit_logs(organization_id,actor_id,action,entity_type,entity_id) values(org,actor,'create','organization',org);
  return org;
end $$;
create function public.rf_memberships() returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'name',o.name,'role',m.role) order by o.name),'[]'::jsonb)
  from organizations o join organization_members m on m.organization_id=o.id where m.user_id=auth.uid()
$$;
create function public.rf_profile(display text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if auth.uid() is null or length(trim(display))>120 then raise exception 'Invalid profile'; end if;
  insert into profiles(id,display_name) values(auth.uid(),trim(display))
  on conflict(id) do update set display_name=excluded.display_name,updated_at=now();
end $$;
create function public.rf_accept_invite(invite_token uuid) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare inv organization_invitations;
begin
  if auth.uid() is null then raise exception 'Login required'; end if;
  select * into inv from organization_invitations where token=invite_token for update;
  if not found or inv.accepted_at is not null or inv.expires_at<now() or lower(inv.email)<>lower(coalesce(auth.jwt()->>'email','')) then raise exception 'Invalid or expired invitation'; end if;
  insert into organization_members(organization_id,user_id,role) values(inv.organization_id,auth.uid(),inv.role) on conflict do nothing;
  update organization_invitations set accepted_at=now() where id=inv.id;
  insert into audit_logs(organization_id,actor_id,action,entity_type,entity_id) values(inv.organization_id,auth.uid(),'accept','invitation',inv.id);
  return inv.organization_id;
end $$;
create function public.rf_snapshot(org uuid) returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare r text; t text; result jsonb; rows jsonb;
begin
  r:=rf_require(org);
  select jsonb_build_object('organization',to_jsonb(o),'role',r) into result from organizations o where id=org;
  foreach t in array array['vendors','materials','units','processes','rate_agreements','job_orders','job_order_lines','material_issues','material_issue_lines','material_receipts','material_receipt_lines','receipt_allocations','quality_inspections','material_ledger','reconciliation_results','discrepancies','discrepancy_comments','documents','notifications','organization_settings'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)),''[]''::jsonb) from public.%I x where organization_id=$1',t) into rows using org;
    result:=result||jsonb_build_object(t,rows);
  end loop;
  if r in ('owner','admin','accountant') then
    select coalesce(jsonb_agg(to_jsonb(x)),'[]') into rows from vendor_invoices x where organization_id=org;
    result:=result||jsonb_build_object('vendor_invoices',rows);
    select coalesce(jsonb_agg(to_jsonb(x)),'[]') into rows from vendor_invoice_lines x where organization_id=org;
    result:=result||jsonb_build_object('vendor_invoice_lines',rows);
  else result:=result||'{"vendor_invoices":[],"vendor_invoice_lines":[]}'::jsonb; end if;
  if r in ('owner','admin') then
    select coalesce(jsonb_agg(to_jsonb(x)),'[]') into rows from organization_members x where organization_id=org;
    result:=result||jsonb_build_object('organization_members',rows);
    select coalesce(jsonb_agg(to_jsonb(x)),'[]') into rows from organization_invitations x where organization_id=org;
    result:=result||jsonb_build_object('organization_invitations',rows);
    select coalesce(jsonb_agg(to_jsonb(x)),'[]') into rows from (select * from audit_logs where organization_id=org order by created_at desc limit 300) x;
    result:=result||jsonb_build_object('audit_logs',rows);
    select coalesce(jsonb_agg(to_jsonb(x)),'[]') into rows from import_batches x where organization_id=org;
    result:=result||jsonb_build_object('import_batches',rows);
  else result:=result||'{"organization_members":[],"organization_invitations":[],"audit_logs":[],"import_batches":[]}'::jsonb; end if;
  return result;
end $$;

create function public.rf_line_balance(org uuid,line uuid) returns jsonb language sql stable set search_path=public,pg_temp as $$
  select jsonb_build_object(
    'issued',coalesce((select sum(quantity) from material_issue_lines where organization_id=org and job_line_id=line and movement_type='issue'),0),
    'rework_issued',coalesce((select sum(quantity) from material_issue_lines where organization_id=org and job_line_id=line and movement_type='rework_issue'),0),
    'received',coalesce((select sum(quantity) from material_receipt_lines where organization_id=org and job_line_id=line),0),
    'unused',coalesce((select sum(unused) from material_receipt_lines where organization_id=org and job_line_id=line),0),
    'scrap',coalesce((select sum(scrap) from material_receipt_lines where organization_id=org and job_line_id=line),0),
    'accepted',coalesce((select sum(accepted) from material_receipt_lines where organization_id=org and job_line_id=line),0)+coalesce((select sum(i.accepted) from quality_inspections i join material_receipt_lines rl on rl.id=i.receipt_line_id and rl.organization_id=i.organization_id where rl.organization_id=org and rl.job_line_id=line),0),
    'rejected',coalesce((select sum(rejected) from material_receipt_lines where organization_id=org and job_line_id=line),0)+coalesce((select sum(i.rejected) from quality_inspections i join material_receipt_lines rl on rl.id=i.receipt_line_id and rl.organization_id=i.organization_id where rl.organization_id=org and rl.job_line_id=line),0),
    'rework',coalesce((select sum(rework) from material_receipt_lines where organization_id=org and job_line_id=line),0)+coalesce((select sum(i.rework) from quality_inspections i join material_receipt_lines rl on rl.id=i.receipt_line_id and rl.organization_id=i.organization_id where rl.organization_id=org and rl.job_line_id=line),0),
    'pending_inspection',coalesce((select sum(pending_inspection) from material_receipt_lines where organization_id=org and job_line_id=line),0)-coalesce((select sum(i.accepted+i.rejected+i.rework) from quality_inspections i join material_receipt_lines rl on rl.id=i.receipt_line_id and rl.organization_id=i.organization_id where rl.organization_id=org and rl.job_line_id=line),0)
  )
$$;

create function public.rf_discrepancy(org uuid, job uuid, source uuid, kind text, expected_value numeric, actual_value numeric, amount numeric, explanation_text text) returns uuid
language plpgsql set search_path=public,pg_temp as $$
declare entity uuid;
begin
  insert into discrepancies(organization_id,job_order_id,source_id,reference,type,severity,expected,actual,exposure,explanation)
  values(org,job,source,rf_number(org,'EX'),kind,case when amount>10000 then 'high' else 'medium' end,expected_value,actual_value,amount,explanation_text) returning id into entity;
  return entity;
end $$;

create function public.rf_command(org uuid, request_id uuid, action_name text, payload jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare
  actor uuid:=auth.uid(); r text; entity uuid; source uuid; j job_orders; ln job_order_lines; mat materials; pr processes; v vendors; ag rate_agreements; rl material_receipt_lines;
  prev jsonb; v_result jsonb; b jsonb; item record; ex discrepancies; inv vendor_invoices;
  qty numeric; normal_qty numeric; accepted numeric; rejected numeric; rework numeric; pending numeric; unused numeric; scrap numeric;
  issued numeric; received numeric; outstanding numeric; actual_loss numeric; allowed_loss numeric; excess numeric; gain numeric; exposure numeric;
  rate numeric; eligible numeric; previous_qty numeric; previous_extra numeric; billed numeric; expected numeric; extra numeric; tax numeric; flags text[]; basis text;
  d date; remaining numeric; allocation numeric; u uuid; factor numeric; imported jsonb;
begin
  r:=rf_require(org);
  if request_id is null then raise exception 'Request identifier required'; end if;
  -- Serializes concurrent mutations within one organization and makes retries atomic.
  perform 1 from organizations where id=org for update;
  select cr.result into v_result from command_requests cr where cr.organization_id=org and cr.request_id=rf_command.request_id and cr.actor_id=actor and cr.action=action_name;
  if found then return v_result; end if;
  insert into command_requests(organization_id,request_id,actor_id,action) values(org,request_id,actor,action_name);

  if action_name in ('vendor','material','process','unit','agreement','conversion','alias','import') then
    perform rf_require(org,array['owner','admin']);
  elsif action_name in ('job','complete','cancel') then
    perform rf_require(org,array['owner','admin','production_manager']);
  elsif action_name='approve' then
    perform rf_require(org,array['owner','admin']);
  elsif action_name in ('issue','receipt','rework_issue') then
    perform rf_require(org,array['owner','admin','store_manager']);
  elsif action_name='inspect' then
    perform rf_require(org,array['owner','admin','quality_inspector']);
  elsif action_name='invoice' then
    perform rf_require(org,array['owner','admin','accountant']);
  elsif action_name='invoice_approval' then
    perform rf_require(org,array['owner','admin']);
  elsif action_name in ('discrepancy','comment') then
    perform rf_require(org,array['owner','admin','production_manager','accountant','quality_inspector']);
  elsif action_name in ('invite','settings','member_role') then
    perform rf_require(org,array['owner']);
  else raise exception 'Unknown operation'; end if;

  if action_name='vendor' then
    entity:=nullif(payload->>'id','')::uuid;
    if entity is not null then select to_jsonb(x) into prev from vendors x where id=entity and organization_id=org; if not found then raise exception 'Vendor not found'; end if; end if;
    insert into vendors(id,organization_id,code,name,contact,phone,email,gstin,address,city,state,pin,payment_terms,default_rate,lead_days,loss_tolerance,notes,archived,created_by)
    values(coalesce(entity,gen_random_uuid()),org,upper(trim(payload->>'code')),trim(payload->>'name'),coalesce(payload->>'contact',''),coalesce(payload->>'phone',''),coalesce(payload->>'email',''),coalesce(payload->>'gstin',''),coalesce(payload->>'address',''),coalesce(payload->>'city',''),coalesce(payload->>'state',''),coalesce(payload->>'pin',''),coalesce(payload->>'payment_terms',''),coalesce(nullif(payload->>'default_rate','')::numeric,0),coalesce(nullif(payload->>'lead_days','')::integer,7),coalesce(nullif(payload->>'loss_tolerance','')::numeric,0),coalesce(payload->>'notes',''),coalesce((payload->>'archived')::boolean,false),actor)
    on conflict(id) do update set code=excluded.code,name=excluded.name,contact=excluded.contact,phone=excluded.phone,email=excluded.email,gstin=excluded.gstin,address=excluded.address,city=excluded.city,state=excluded.state,pin=excluded.pin,payment_terms=excluded.payment_terms,default_rate=excluded.default_rate,lead_days=excluded.lead_days,loss_tolerance=excluded.loss_tolerance,notes=excluded.notes,archived=excluded.archived,updated_at=now() returning id into entity;
  elsif action_name='material' then
    entity:=nullif(payload->>'id','')::uuid;
    if entity is not null then select to_jsonb(x) into prev from materials x where id=entity and organization_id=org; if not found then raise exception 'Material not found'; end if;
      if (prev->>'unit_id')::uuid<>(payload->>'unit_id')::uuid and exists(select 1 from job_order_lines where organization_id=org and material_id=entity) then raise exception 'Cannot change the base unit of a material with job history'; end if;
    end if;
    insert into materials(id,organization_id,code,name,category,unit_id,material_value,description,gsm,width,yarn_count,composition,colour,shade,size,style_number,buyer_reference,notes,archived,created_by)
    values(coalesce(entity,gen_random_uuid()),org,upper(trim(payload->>'code')),trim(payload->>'name'),payload->>'category',(payload->>'unit_id')::uuid,(payload->>'material_value')::numeric,coalesce(payload->>'description',''),coalesce(payload->>'gsm',''),coalesce(payload->>'width',''),coalesce(payload->>'yarn_count',''),coalesce(payload->>'composition',''),coalesce(payload->>'colour',''),coalesce(payload->>'shade',''),coalesce(payload->>'size',''),coalesce(payload->>'style_number',''),coalesce(payload->>'buyer_reference',''),coalesce(payload->>'notes',''),coalesce((payload->>'archived')::boolean,false),actor)
    on conflict(id) do update set code=excluded.code,name=excluded.name,category=excluded.category,unit_id=excluded.unit_id,material_value=excluded.material_value,description=excluded.description,gsm=excluded.gsm,width=excluded.width,yarn_count=excluded.yarn_count,composition=excluded.composition,colour=excluded.colour,shade=excluded.shade,size=excluded.size,style_number=excluded.style_number,buyer_reference=excluded.buyer_reference,notes=excluded.notes,archived=excluded.archived,updated_at=now() returning id into entity;
  elsif action_name='unit' then
    insert into units(organization_id,code,name) values(org,lower(trim(payload->>'code')),trim(payload->>'name')) returning id into entity;
  elsif action_name='process' then
    insert into processes(organization_id,name,allowed_loss,allowed_gain,lead_days,billing_basis,inspection_required)
    values(org,trim(payload->>'name'),(payload->>'allowed_loss')::numeric,(payload->>'allowed_gain')::numeric,(payload->>'lead_days')::integer,payload->>'billing_basis',coalesce((payload->>'inspection_required')::boolean,true)) returning id into entity;
  elsif action_name='conversion' then
    insert into unit_conversions(organization_id,material_id,from_unit_id,to_unit_id,factor,lot,evidence)
    values(org,(payload->>'material_id')::uuid,(payload->>'from_unit_id')::uuid,(payload->>'to_unit_id')::uuid,(payload->>'factor')::numeric,coalesce(payload->>'lot',''),payload->>'evidence') returning id into entity;
  elsif action_name='alias' then
    insert into material_aliases(organization_id,material_id,alias) values(org,(payload->>'material_id')::uuid,lower(trim(payload->>'alias'))) returning id into entity;
  elsif action_name='agreement' then
    insert into rate_agreements(organization_id,vendor_id,process_id,material_id,unit_id,starts_on,ends_on,rate,billing_basis,loss_tolerance,additional_charges,terms)
    values(org,(payload->>'vendor_id')::uuid,(payload->>'process_id')::uuid,(payload->>'material_id')::uuid,(payload->>'unit_id')::uuid,(payload->>'starts_on')::date,nullif(payload->>'ends_on','')::date,(payload->>'rate')::numeric,payload->>'billing_basis',(payload->>'loss_tolerance')::numeric,coalesce(nullif(payload->>'additional_charges','')::numeric,0),coalesce(payload->>'terms','')) returning id into entity;
  elsif action_name='job' then
    select * into v from vendors where organization_id=org and id=(payload->>'vendor_id')::uuid and not archived; if not found then raise exception 'Select an active vendor'; end if;
    select * into pr from processes where organization_id=org and id=(payload->>'process_id')::uuid and not archived; if not found then raise exception 'Select an active process'; end if;
    select * into mat from materials where organization_id=org and id=(payload->>'material_id')::uuid and not archived; if not found then raise exception 'Select an active material'; end if;
    d:=(payload->>'issue_date')::date;
    if nullif(payload->>'agreement_id','') is not null then
      select * into ag from rate_agreements where organization_id=org and id=(payload->>'agreement_id')::uuid and vendor_id=v.id and process_id=pr.id and material_id=mat.id and unit_id=mat.unit_id and starts_on<=d and (ends_on is null or ends_on>=d);
      if not found then raise exception 'Rate agreement does not apply to this material, vendor, process or date'; end if;
    end if;
    basis:=coalesce(ag.billing_basis,payload->>'billing_basis','accepted');
    if basis='approved_operation' then raise exception 'Approved operation billing requires a recorded operation quantity'; end if;
    insert into job_orders(organization_id,number,vendor_id,process_id,agreement_id,buyer_reference,style_number,priority,issue_date,due_date,notes,created_by)
    values(org,rf_number(org,'JW'),v.id,pr.id,ag.id,coalesce(payload->>'buyer_reference',''),coalesce(payload->>'style_number',''),coalesce(payload->>'priority','normal'),d,(payload->>'due_date')::date,coalesce(payload->>'notes',''),actor) returning id into entity;
    insert into job_order_lines(organization_id,job_order_id,material_id,unit_id,lot,shade,batch,planned_quantity,rate,material_value,billing_basis,allowed_loss,allowed_gain,additional_charges)
    values(org,entity,mat.id,mat.unit_id,coalesce(payload->>'lot',''),coalesce(payload->>'shade',''),coalesce(payload->>'batch',''),(payload->>'quantity')::numeric,coalesce(ag.rate,(payload->>'rate')::numeric),mat.material_value,basis,coalesce(ag.loss_tolerance,(payload->>'allowed_loss')::numeric),coalesce((payload->>'allowed_gain')::numeric,pr.allowed_gain),coalesce(ag.additional_charges,0));
  elsif action_name in ('approve','cancel','complete','issue','rework_issue','receipt','inspect','invoice') then
    select * into j from job_orders where organization_id=org and id=(payload->>'job_id')::uuid for update; if not found then raise exception 'Job order not found'; end if;
    select to_jsonb(j) into prev;
    if action_name='approve' then
      if j.status<>'draft' then raise exception 'Only draft orders can be approved'; end if;
      update job_orders set status='approved',updated_at=now() where id=j.id; entity:=j.id;
    elsif action_name='cancel' then
      if j.status not in ('draft','approved') or exists(select 1 from material_issues where organization_id=org and job_order_id=j.id) then raise exception 'Only unissued orders can be cancelled'; end if;
      update job_orders set status='cancelled',updated_at=now() where id=j.id; entity:=j.id;
    elsif action_name='complete' then
      if j.status in ('draft','approved','cancelled','closed') or j.completed_at is not null then raise exception 'Job cannot be completed in its present state'; end if;
      if length(trim(coalesce(payload->>'confirmation','')))=0 then raise exception 'Completion confirmation is required'; end if;
      for ln in select * from job_order_lines where organization_id=org and job_order_id=j.id loop
        b:=rf_line_balance(org,ln.id); issued:=(b->>'issued')::numeric; received:=(b->>'received')::numeric;
        unused:=(b->>'unused')::numeric; scrap:=(b->>'scrap')::numeric;
        if issued=0 or (b->>'pending_inspection')::numeric>0 then raise exception 'Issue material and resolve pending inspection before completion'; end if;
        outstanding:=issued+(b->>'rework_issued')::numeric-received;
        actual_loss:=greatest(0,outstanding); gain:=greatest(0,-outstanding);
        allowed_loss:=greatest(0,issued-unused)*ln.allowed_loss/100;
        excess:=greatest(0,actual_loss-allowed_loss); exposure:=round(excess*ln.material_value,2);
        insert into reconciliation_results(organization_id,job_line_id,issued,received,unused,scrap,actual_loss,allowed_loss,excess_loss,gain,exposure)
        values(org,ln.id,issued,received,unused,scrap,actual_loss,allowed_loss,excess,gain,exposure) returning id into source;
        if excess>0 then perform rf_discrepancy(org,j.id,source,'Excess process loss',allowed_loss,actual_loss,exposure,'Confirmed physical shortage exceeds the agreed tolerance. Review the movement history.'); end if;
        if gain>issued*ln.allowed_gain/100 then perform rf_discrepancy(org,j.id,source,'Material gain',issued*ln.allowed_gain/100,gain,0,'Physical gain exceeds the agreed tolerance.'); end if;
        if actual_loss>0 then insert into material_ledger(organization_id,job_line_id,source_id,movement_type,quantity,posted_on,created_by) values(org,ln.id,source,'approved_loss',-actual_loss,(now() at time zone 'Asia/Kolkata')::date,actor); end if;
      end loop;
      update job_orders set completed_at=now(),status=case when exists(select 1 from discrepancies where organization_id=org and job_order_id=j.id and status='open') then 'disputed' else 'reconciled' end,updated_at=now() where id=j.id; entity:=j.id;
    else
      select * into ln from job_order_lines where organization_id=org and job_order_id=j.id and id=(payload->>'line_id')::uuid;
      if not found then raise exception 'Job material line not found'; end if;
      b:=rf_line_balance(org,ln.id); issued:=(b->>'issued')::numeric; received:=(b->>'received')::numeric;
      outstanding:=issued+(b->>'rework_issued')::numeric-received;
      if j.status in ('draft','cancelled','closed') or (j.completed_at is not null and action_name<>'invoice') then raise exception 'Job does not accept this transaction'; end if;
      if action_name in ('issue','rework_issue','receipt') then
        d:=(payload->>'posted_on')::date;
        if d<j.issue_date or d>(now() at time zone 'Asia/Kolkata')::date then raise exception 'Posting date is outside the allowed range'; end if;
        qty:=(payload->>'quantity')::numeric; u:=coalesce(nullif(payload->>'unit_id','')::uuid,ln.unit_id);
        if qty is null or qty<=0 then raise exception 'Quantity must be positive'; end if;
        factor:=1;
        if u<>ln.unit_id then
          select c.factor into factor from unit_conversions c where c.organization_id=org and c.material_id=ln.material_id and c.from_unit_id=u and c.to_unit_id=ln.unit_id and c.lot in (ln.lot,'') order by (c.lot=ln.lot) desc limit 1;
          if not found then raise exception 'Missing validated material unit conversion'; end if;
        end if;
        normal_qty:=round(qty*factor,6);
        if normal_qty<=0 then raise exception 'Normalized quantity must be positive'; end if;
      end if;
      if action_name in ('issue','rework_issue') then
        if action_name='issue' and issued+normal_qty>ln.planned_quantity then raise exception 'Issue exceeds the planned quantity'; end if;
        if action_name='rework_issue' and normal_qty>(b->>'rework')::numeric-(b->>'rework_issued')::numeric then raise exception 'Rework issue exceeds classified rework material'; end if;
        insert into material_issues(organization_id,job_order_id,number,posted_on,vehicle,transporter,remarks,created_by)
        values(org,j.id,rf_number(org,'CH'),d,coalesce(payload->>'vehicle',''),coalesce(payload->>'transporter',''),coalesce(payload->>'remarks',''),actor) returning id into entity;
        insert into material_issue_lines(organization_id,job_order_id,issue_id,job_line_id,entered_quantity,entered_unit_id,quantity,movement_type)
        values(org,j.id,entity,ln.id,qty,u,normal_qty,action_name) returning id into source;
        insert into material_ledger(organization_id,job_line_id,source_id,movement_type,quantity,posted_on,created_by) values(org,ln.id,source,action_name,normal_qty,d,actor);
        update job_orders set status=case when action_name='rework_issue' then 'in_process' when issued+normal_qty<ln.planned_quantity then 'partially_issued' else 'issued' end,updated_at=now() where id=j.id;
      elsif action_name='receipt' then
        if issued=0 then raise exception 'Post an issue before receiving material'; end if;
        if normal_qty>greatest(0,outstanding)+issued*ln.allowed_gain/100-greatest(0,-outstanding) then raise exception 'Receipt exceeds outstanding material and allowed gain'; end if;
        if exists(select 1 from material_issues where organization_id=org and job_order_id=j.id and posted_on>d) then raise exception 'Receipt date precedes a posted issue'; end if;
        accepted:=coalesce(nullif(payload->>'accepted','')::numeric,0); rejected:=coalesce(nullif(payload->>'rejected','')::numeric,0);
        rework:=coalesce(nullif(payload->>'rework','')::numeric,0); pending:=coalesce(nullif(payload->>'pending_inspection','')::numeric,0);
        unused:=coalesce(nullif(payload->>'unused','')::numeric,0); scrap:=coalesce(nullif(payload->>'scrap','')::numeric,0);
        if accepted+rejected+rework+pending+unused+scrap<>normal_qty then raise exception 'Receipt classification must equal normalized physical quantity'; end if;
        insert into material_receipts(organization_id,job_order_id,number,posted_on,remarks,created_by) values(org,j.id,rf_number(org,'GR'),d,coalesce(payload->>'remarks',''),actor) returning id into entity;
        insert into material_receipt_lines(organization_id,job_order_id,receipt_id,job_line_id,entered_quantity,entered_unit_id,quantity,accepted,rejected,rework,pending_inspection,unused,scrap)
        values(org,j.id,entity,ln.id,qty,u,normal_qty,accepted,rejected,rework,pending,unused,scrap) returning id into source;
        remaining:=normal_qty;
        for item in select il.id,il.quantity-coalesce((select sum(a.quantity) from receipt_allocations a where a.organization_id=org and a.issue_line_id=il.id),0) available from material_issue_lines il join material_issues ih on ih.id=il.issue_id and ih.organization_id=org where il.organization_id=org and il.job_line_id=ln.id order by ih.posted_on,ih.created_at,il.id loop
          allocation:=least(remaining,item.available);
          if allocation>0 then insert into receipt_allocations(organization_id,job_line_id,receipt_line_id,issue_line_id,quantity) values(org,ln.id,source,item.id,allocation); remaining:=remaining-allocation; end if;
          exit when remaining=0;
        end loop;
        if normal_qty-unused-scrap>0 then insert into material_ledger(organization_id,job_line_id,source_id,movement_type,quantity,posted_on,created_by) values(org,ln.id,source,'receipt',-(normal_qty-unused-scrap),d,actor); end if;
        if unused>0 then insert into material_ledger(organization_id,job_line_id,source_id,movement_type,quantity,posted_on,created_by) values(org,ln.id,source,'unused_return',-unused,d,actor); end if;
        if scrap>0 then insert into material_ledger(organization_id,job_line_id,source_id,movement_type,quantity,posted_on,created_by) values(org,ln.id,source,'scrap_return',-scrap,d,actor); end if;
        if rejected>0 then perform rf_discrepancy(org,j.id,source,'Quality rejection',0,rejected,0,'Received material failed quality classification.'); end if;
        update job_orders set status=case when pending>0 then 'awaiting_inspection' when outstanding>normal_qty then 'partially_received' else 'awaiting_reconciliation' end,updated_at=now() where id=j.id;
      elsif action_name='inspect' then
        select * into rl from material_receipt_lines where organization_id=org and job_line_id=ln.id and id=(payload->>'receipt_line_id')::uuid;
        if not found then raise exception 'Receipt line not found'; end if;
        accepted:=(payload->>'accepted')::numeric; rejected:=(payload->>'rejected')::numeric; rework:=(payload->>'rework')::numeric;
        qty:=accepted+rejected+rework;
        select rl.pending_inspection-coalesce(sum(i.accepted+i.rejected+i.rework),0) into pending from quality_inspections i where organization_id=org and receipt_line_id=rl.id;
        if qty<=0 or qty>pending then raise exception 'Inspection exceeds unclassified quantity'; end if;
        insert into quality_inspections(organization_id,receipt_line_id,accepted,rejected,rework,notes,created_by) values(org,rl.id,accepted,rejected,rework,coalesce(payload->>'notes',''),actor) returning id into entity;
        if rejected>0 then perform rf_discrepancy(org,j.id,entity,'Quality rejection',0,rejected,0,'Inspection classified received material as rejected.'); end if;
        b:=rf_line_balance(org,ln.id);
        update job_orders set status=case when (b->>'pending_inspection')::numeric>0 then 'awaiting_inspection' when outstanding>0 then 'partially_received' else 'awaiting_reconciliation' end,updated_at=now() where id=j.id;
      elsif action_name='invoice' then
        if exists(select 1 from vendor_invoices where organization_id=org and vendor_id=j.vendor_id and lower(trim(number))=lower(trim(payload->>'number'))) then
          raise exception 'Duplicate invoice number for this vendor';
        end if;
        qty:=(payload->>'quantity')::numeric; rate:=(payload->>'rate')::numeric; extra:=coalesce(nullif(payload->>'additional_charges','')::numeric,0); tax:=coalesce(nullif(payload->>'tax','')::numeric,0);
        eligible:=case ln.billing_basis when 'issued' then issued when 'received' then received-(b->>'unused')::numeric-(b->>'scrap')::numeric when 'accepted' then (b->>'accepted')::numeric when 'fixed' then case when j.completed_at is not null then 1 else 0 end else 0 end;
        select coalesce(sum(il.quantity),0),coalesce(sum(il.additional_charges),0) into previous_qty,previous_extra from vendor_invoice_lines il join vendor_invoices ih on ih.id=il.invoice_id and ih.organization_id=org where il.organization_id=org and il.job_line_id=ln.id and ih.approval_status<>'rejected';
        expected:=round(least(qty,greatest(0,eligible-previous_qty))*ln.rate+least(extra,greatest(0,ln.additional_charges-previous_extra)),2);
        billed:=round(qty*rate+extra,2); exposure:=greatest(0,billed-expected); flags:=array[]::text[];
        if qty>greatest(0,eligible-previous_qty) then flags:=array_append(flags,'Quantity exceeds remaining eligibility'); end if;
        if rate<>ln.rate then flags:=array_append(flags,'Rate mismatch'); end if;
        if extra>greatest(0,ln.additional_charges-previous_extra) then flags:=array_append(flags,'Unauthorized additional charges'); end if;
        if received=0 and ln.billing_basis in ('received','accepted') then flags:=array_append(flags,'Missing receipt'); end if;
        insert into vendor_invoices(organization_id,vendor_id,job_order_id,number,invoice_date,created_by)
        values(org,j.vendor_id,j.id,trim(payload->>'number'),(payload->>'invoice_date')::date,actor) returning id into entity;
        insert into vendor_invoice_lines(organization_id,job_order_id,invoice_id,job_line_id,quantity,billed_rate,additional_charges,tax,pretax,expected,exposure,flags)
        values(org,j.id,entity,ln.id,qty,rate,extra,tax,billed,expected,exposure,flags) returning id into source;
        if exposure>0 or cardinality(flags)>0 then perform rf_discrepancy(org,j.id,source,'Invoice mismatch',expected,billed,exposure,coalesce(nullif(array_to_string(flags,'; '),''),'Billed pre-tax amount exceeds eligible charges')); end if;
      end if;
    end if;
  elsif action_name='invoice_approval' then
    select * into inv from vendor_invoices where organization_id=org and id=(payload->>'id')::uuid;
    if not found or inv.approval_status<>'pending' then raise exception 'Only pending invoices can be decided'; end if;
    if payload->>'status' not in ('approved','rejected') then raise exception 'Invalid invoice decision'; end if;
    if payload->>'status'='approved' and exists(select 1 from vendor_invoice_lines l join discrepancies x on x.source_id=l.id and x.organization_id=org where l.invoice_id=inv.id and x.status not in ('resolved','dismissed','accepted')) then raise exception 'Review invoice discrepancies before approval'; end if;
    prev:=to_jsonb(inv); entity:=inv.id; update vendor_invoices set approval_status=payload->>'status' where id=entity;
  elsif action_name in ('discrepancy','comment') then
    select * into ex from discrepancies where organization_id=org and id=(payload->>'id')::uuid; if not found then raise exception 'Discrepancy not found'; end if;
    prev:=to_jsonb(ex); entity:=ex.id;
    if action_name='comment' then insert into discrepancy_comments(organization_id,discrepancy_id,body,created_by) values(org,ex.id,trim(payload->>'body'),actor) returning id into entity;
    else
      if length(trim(coalesce(payload->>'notes','')))=0 then raise exception 'Resolution or review notes are required'; end if;
      update discrepancies set status=payload->>'status',resolution_notes=payload->>'notes',resolved_at=case when payload->>'status' in ('resolved','dismissed','accepted') then now() else null end where id=ex.id;
      if not exists(select 1 from discrepancies where organization_id=org and job_order_id=ex.job_order_id and status not in ('resolved','dismissed','accepted')) then
        update job_orders set status='reconciled',updated_at=now() where id=ex.job_order_id and completed_at is not null and status='disputed';
      end if;
    end if;
  elsif action_name='invite' then
    insert into organization_invitations(organization_id,email,role,created_by) values(org,lower(trim(payload->>'email')),payload->>'role',actor) returning id into entity;
  elsif action_name='member_role' then
    entity:=(payload->>'user_id')::uuid;
    if entity=actor or payload->>'role'='owner' then raise exception 'Cannot change owner role'; end if;
    select to_jsonb(x) into prev from organization_members x where organization_id=org and user_id=entity and role<>'owner'; if not found then raise exception 'Member not found'; end if;
    update organization_members set role=payload->>'role' where organization_id=org and user_id=entity;
  elsif action_name='settings' then
    update organizations set name=trim(payload->>'name') where id=org; entity:=org;
  elsif action_name='import' then
    if payload->>'kind' not in ('vendor','material') then raise exception 'Unsupported import type'; end if;
    if jsonb_array_length(payload->'rows')>500 or jsonb_array_length(payload->'rows')=0 then raise exception 'Import between 1 and 500 rows'; end if;
    insert into import_batches(organization_id,file_name,digest,kind,created_by) values(org,payload->>'file_name',payload->>'digest',payload->>'kind',actor) returning id into entity;
    for item in select value from jsonb_array_elements(payload->'rows') loop
      imported:=rf_command(org,gen_random_uuid(),payload->>'kind',item.value->'data');
      insert into import_rows(organization_id,batch_id,row_number,source,entity_id) values(org,entity,(item.value->>'row_number')::integer,item.value->'source',(imported->>'id')::uuid);
    end loop;
  end if;
  -- Never store invitation tokens or authentication credentials in audit history.
  insert into audit_logs(organization_id,actor_id,action,entity_type,entity_id,previous,current)
  values(org,actor,action_name,case when action_name in ('approve','cancel','complete') then 'job' else action_name end,entity,prev,case when action_name in ('invite','import') then jsonb_build_object('id',entity) else payload end);
  v_result:=jsonb_build_object('id',entity);
  update command_requests cr set result=v_result where cr.organization_id=org and cr.request_id=rf_command.request_id;
  return v_result;
end $$;

revoke all on function public.rf_number(uuid,text),public.rf_line_balance(uuid,uuid),public.rf_discrepancy(uuid,uuid,uuid,text,numeric,numeric,numeric,text) from public;
revoke all on function public.rf_create_org(text),public.rf_memberships(),public.rf_profile(text),public.rf_accept_invite(uuid),public.rf_snapshot(uuid),public.rf_command(uuid,uuid,text,jsonb) from public;
grant execute on function public.rf_create_org(text),public.rf_memberships(),public.rf_profile(text),public.rf_accept_invite(uuid),public.rf_snapshot(uuid),public.rf_command(uuid,uuid,text,jsonb) to authenticated;
