-- Private organization-prefixed storage on hosted Supabase.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('reconflow-documents','reconflow-documents',false,10485760,array['application/pdf','image/jpeg','image/png','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','text/csv'])
on conflict(id) do nothing;
create policy rf_document_read on storage.objects for select to authenticated using(
  bucket_id='reconflow-documents' and (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and public.rf_role(((storage.foldername(name))[1])::uuid) is not null
);
create policy rf_document_upload on storage.objects for insert to authenticated with check(
  bucket_id='reconflow-documents' and (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and public.rf_role(((storage.foldername(name))[1])::uuid) in ('owner','admin','store_manager','production_manager','accountant','quality_inspector')
);
