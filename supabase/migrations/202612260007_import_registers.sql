alter table public.job_orders add column external_reference text;
create unique index job_import_reference on public.job_orders(organization_id,lower(trim(external_reference))) where external_reference is not null;
alter table public.import_rows add column register_kind text;
alter table public.import_rows add column external_reference text;
create unique index unique_import_document on public.import_rows(organization_id,register_kind,lower(trim(external_reference))) where external_reference is not null;
create function public.rf_import_batch(org uuid, kind text, file_name text, digest text, rows jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare batch uuid; item record; entity uuid; action_name text; reference text; actor uuid:=auth.uid();
begin
  perform rf_require(org,array['owner','admin']);
  perform 1 from organizations where id=org for update;
  if kind not in ('vendor','material','agreement','job','issue','receipt','invoice') then raise exception 'Unsupported register type'; end if;
  if jsonb_typeof(rows)<>'array' or jsonb_array_length(rows) not between 1 and 500 then raise exception 'Import between 1 and 500 rows'; end if;
  if digest !~ '^[a-f0-9]{64}$' then raise exception 'Invalid import digest'; end if;
  if exists(select 1 from import_batches b where b.organization_id=org and b.kind=rf_import_batch.kind and b.digest=rf_import_batch.digest) then raise exception 'This file and sheet were already imported'; end if;
  insert into import_batches(organization_id,file_name,digest,kind,created_by) values(org,left(file_name,255),digest,kind,actor) returning id into batch;
  for item in select value from jsonb_array_elements(rows) loop
    reference:=nullif(trim(item.value->>'external_reference'),'');
    if kind in ('job','issue','receipt','invoice') and reference is null then raise exception 'A unique source document reference is required for transaction imports'; end if;
    action_name:=kind;
    begin
      entity:=(rf_command(org,gen_random_uuid(),action_name,item.value->'data')->>'id')::uuid;
      if kind='job' then update job_orders set external_reference=reference where organization_id=org and id=entity; end if;
      insert into import_rows(organization_id,batch_id,row_number,source,entity_id,register_kind,external_reference)
      values(org,batch,(item.value->>'row_number')::integer,item.value->'source',entity,kind,reference);
    exception when others then raise exception 'Row %: %',item.value->>'row_number',sqlerrm; end;
  end loop;
  insert into audit_logs(organization_id,actor_id,action,entity_type,entity_id,current) values(org,actor,'import','import_batch',batch,jsonb_build_object('kind',kind,'row_count',jsonb_array_length(rows)));
  return jsonb_build_object('id',batch,'count',jsonb_array_length(rows));
end $$;
revoke all on function public.rf_import_batch(uuid,text,text,text,jsonb) from public,anon;
grant execute on function public.rf_import_batch(uuid,text,text,text,jsonb) to authenticated;
