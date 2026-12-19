alter table public.potions drop constraint if exists potions_emotion_check;
alter table public.potions drop constraint if exists potions_story_check;
alter table public.potions drop constraint if exists potions_record_items_check;
alter table public.potions add constraint potions_record_items_check check (jsonb_typeof(record_items) = 'array');

update storage.buckets set file_size_limit = null, allowed_mime_types = null
where id in ('potion-photos', 'potion-media');
