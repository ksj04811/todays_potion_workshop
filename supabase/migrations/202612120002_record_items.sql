-- Each journal entry creates one ingredient; a photo is optional.
alter table public.potions alter column photo_path drop not null;
alter table public.potions add column record_items jsonb not null default '[]'::jsonb
  check (jsonb_typeof(record_items) = 'array' and jsonb_array_length(record_items) <= 8);
drop policy potions_insert_own on public.potions;
create policy potions_insert_own on public.potions for insert to authenticated
  with check (owner_id = (select auth.uid()) and
    (photo_path is null or photo_path like ((select auth.uid())::text || '/%')));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('potion-media', 'potion-media', false, 10485760,
  array['audio/mpeg','audio/mp3','audio/mp4','audio/x-m4a','audio/wav','audio/x-wav','audio/webm','audio/ogg','audio/aac','audio/flac','audio/3gpp'])
on conflict (id) do update set public = false, file_size_limit = 10485760,
  allowed_mime_types = array['audio/mpeg','audio/mp3','audio/mp4','audio/x-m4a','audio/wav','audio/x-wav','audio/webm','audio/ogg','audio/aac','audio/flac','audio/3gpp'];
create policy media_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'potion-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy media_select_own on storage.objects for select to authenticated
  using (bucket_id = 'potion-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy media_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'potion-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
