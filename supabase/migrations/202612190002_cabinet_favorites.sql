alter table public.potions
  add column if not exists is_favorite boolean not null default false;
