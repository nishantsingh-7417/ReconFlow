-- Compensate an upload whose database registration failed. Registered
-- documents remain immutable and may only be retrieved by their organization.
create policy rf_unregistered_cleanup on storage.objects for delete to authenticated using(
  bucket_id='reconflow-documents'
  and (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and public.rf_role(((storage.foldername(name))[1])::uuid) in ('owner','admin','store_manager','production_manager','accountant','quality_inspector')
  and not exists(select 1 from public.documents d where d.storage_path=storage.objects.name)
);
