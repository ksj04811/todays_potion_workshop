create table if not exists public.potions (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  record_date date not null,
  record_time time not null,
  emotion text not null check (emotion in ('잔잔함', '기쁨', '설렘', '나른함', '무거움')),
  story text not null default '' check (char_length(story) <= 1000),
  palette jsonb not null check (jsonb_typeof(palette) = 'array' and jsonb_array_length(palette) between 1 and 3),
  ingredients jsonb not null check (jsonb_typeof(ingredients) = 'object'),
  appearance jsonb not null check (jsonb_typeof(appearance) = 'object'),
  title text not null check (char_length(title) between 1 and 40),
  effect text not null check (char_length(effect) between 1 and 160),
  ai_source text not null check (ai_source in ('gemini', 'fallback')),
  photo_path text not null unique
);

create index if not exists potions_owner_created_idx on public.potions(owner_id, created_at desc);
alter table public.potions enable row level security;

create policy "potions_select_own" on public.potions for select to authenticated
using (owner_id = (select auth.uid()));
create policy "potions_insert_own" on public.potions for insert to authenticated
with check (owner_id = (select auth.uid()) and photo_path like ((select auth.uid())::text || '/%'));
create policy "potions_update_own" on public.potions for update to authenticated
using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "potions_delete_own" on public.potions for delete to authenticated
using (owner_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('potion-photos', 'potion-photos', false, 1000000, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 1000000, allowed_mime_types = array['image/jpeg'];

create policy "photos_insert_own" on storage.objects for insert to authenticated
with check (bucket_id = 'potion-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "photos_select_own" on storage.objects for select to authenticated
using (bucket_id = 'potion-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "photos_delete_own" on storage.objects for delete to authenticated
using (bucket_id = 'potion-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create table if not exists public.ai_requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists ai_requests_owner_created_idx on public.ai_requests(owner_id, created_at desc);
alter table public.ai_requests enable row level security;
revoke all on public.ai_requests from anon, authenticated;

create or replace function public.claim_ai_request() returns boolean
language plpgsql security definer set search_path = public as $$
declare current_owner uuid := auth.uid();
begin
  if current_owner is null then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(current_owner::text, 0));
  if (select count(*) from public.ai_requests where owner_id = current_owner and created_at > now() - interval '24 hours') >= 10 then
    return false;
  end if;
  insert into public.ai_requests(owner_id) values (current_owner);
  return true;
end;
$$;
revoke all on function public.claim_ai_request() from public;
grant execute on function public.claim_ai_request() to authenticated;
