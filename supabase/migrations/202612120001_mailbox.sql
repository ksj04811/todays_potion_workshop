-- Private mailbox codes, orders, and explicitly selected potion details.
create table public.mailbox_profiles (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 24),
  code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))
);
alter table public.mailbox_profiles enable row level security;
revoke all on public.mailbox_profiles from anon, authenticated;

create table public.mail_orders (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  sender_name text not null,
  recipient_name text not null,
  request_text text not null check (char_length(request_text) between 1 and 500),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'delivered')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);
create index mail_orders_sender_idx on public.mail_orders(sender_id, created_at desc);
create index mail_orders_recipient_idx on public.mail_orders(recipient_id, created_at desc);
alter table public.mail_orders enable row level security;
revoke all on public.mail_orders from anon, authenticated;
grant select on public.mail_orders to authenticated;
create policy mail_orders_read_participant on public.mail_orders for select to authenticated
  using (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()));

create table public.mail_deliveries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.mail_orders(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  message text not null default '' check (char_length(message) <= 500),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  photo_path text,
  created_at timestamptz not null default now()
);
create index mail_deliveries_recipient_idx on public.mail_deliveries(recipient_id, created_at desc);
alter table public.mail_deliveries enable row level security;
revoke all on public.mail_deliveries from anon, authenticated;
grant select on public.mail_deliveries to authenticated;
create policy mail_deliveries_read_participant on public.mail_deliveries for select to authenticated
  using (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()));

-- A recipient can download only photos explicitly included in a delivered potion.
create policy photos_select_mail_recipient on storage.objects for select to authenticated
  using (bucket_id = 'potion-photos' and exists (
    select 1 from public.mail_deliveries d
    where d.photo_path = name and d.recipient_id = (select auth.uid())
  ));

-- Deleting the source potion immediately revokes recipients' photo access.
create or replace function public.revoke_delivered_photo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.mail_deliveries set photo_path = null where photo_path = old.photo_path;
  return old;
end;
$$;
create trigger potions_revoke_delivered_photo before delete on public.potions
for each row execute function public.revoke_delivered_photo();
revoke all on function public.revoke_delivered_photo() from public;

create or replace function public.ensure_mailbox(p_name text) returns text
language plpgsql security definer set search_path = public as $$
declare v_owner uuid := auth.uid(); v_code text;
begin
  if v_owner is null or char_length(trim(coalesce(p_name, ''))) not between 1 and 24 then
    raise exception '로그인과 공방 이름이 필요합니다.';
  end if;
  insert into public.mailbox_profiles(owner_id, display_name)
    values (v_owner, trim(p_name))
    on conflict (owner_id) do update set display_name = excluded.display_name;
  select code into v_code from public.mailbox_profiles where owner_id = v_owner;
  return v_code;
end;
$$;

create or replace function public.create_mail_order(p_code text, p_request text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_owner uuid := auth.uid(); v_sender public.mailbox_profiles%rowtype; v_recipient public.mailbox_profiles%rowtype; v_id uuid;
begin
  if v_owner is null then raise exception '로그인이 필요합니다.'; end if;
  if char_length(trim(coalesce(p_request, ''))) not between 1 and 500 then raise exception '주문 내용을 1~500자로 적어주세요.'; end if;
  select * into v_sender from public.mailbox_profiles where owner_id = v_owner;
  select * into v_recipient from public.mailbox_profiles where code = upper(trim(coalesce(p_code, '')));
  if v_sender.owner_id is null then raise exception '먼저 내 우편함을 열어주세요.'; end if;
  if v_recipient.owner_id is null then raise exception '받는 사람의 코드를 찾을 수 없습니다.'; end if;
  if v_recipient.owner_id = v_owner then raise exception '자신에게는 주문할 수 없습니다.'; end if;
  if (select count(*) from public.mail_orders where sender_id = v_owner and created_at > now() - interval '24 hours') >= 20 then
    raise exception '하루에 보낼 수 있는 주문은 20개입니다.';
  end if;
  insert into public.mail_orders(sender_id, recipient_id, sender_name, recipient_name, request_text)
    values (v_owner, v_recipient.owner_id, v_sender.display_name, v_recipient.display_name, trim(p_request)) returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.respond_mail_order(p_order_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.mail_orders set status = case when p_accept then 'accepted' else 'declined' end, updated_at = now()
    where id = p_order_id and recipient_id = auth.uid() and status = 'pending';
  if not found then raise exception '답할 수 없는 주문입니다.'; end if;
end;
$$;

create or replace function public.deliver_mail_order(p_order_id uuid, p_potion_id uuid, p_message text, p_share jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_order public.mail_orders%rowtype; v_potion public.potions%rowtype; v_snapshot jsonb := '{}'::jsonb; v_photo text; v_id uuid;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다.'; end if;
  select * into v_order from public.mail_orders where id = p_order_id for update;
  if v_order.id is null or v_order.recipient_id <> auth.uid() or v_order.status <> 'accepted' then
    raise exception '포션을 보낼 수 없는 주문입니다.';
  end if;
  if char_length(coalesce(p_message, '')) > 500 then raise exception '전할 말이 너무 깁니다.'; end if;
  if jsonb_typeof(p_share) <> 'object' or not (p_share ?| array['title','effect','photo','story','date','emotion','ingredients']) then
    raise exception '보여줄 내용을 하나 이상 골라주세요.';
  end if;
  select * into v_potion from public.potions where id = p_potion_id and owner_id = auth.uid();
  if v_potion.id is null then raise exception '보관한 포션을 찾을 수 없습니다.'; end if;
  if p_share->>'title' = 'true' then v_snapshot := v_snapshot || jsonb_build_object('title', v_potion.title); end if;
  if p_share->>'effect' = 'true' then v_snapshot := v_snapshot || jsonb_build_object('effect', v_potion.effect); end if;
  if p_share->>'story' = 'true' then v_snapshot := v_snapshot || jsonb_build_object('story', v_potion.story); end if;
  if p_share->>'date' = 'true' then v_snapshot := v_snapshot || jsonb_build_object('date', v_potion.record_date, 'time', v_potion.record_time); end if;
  if p_share->>'emotion' = 'true' then v_snapshot := v_snapshot || jsonb_build_object('emotion', v_potion.emotion); end if;
  if p_share->>'ingredients' = 'true' then v_snapshot := v_snapshot || jsonb_build_object('ingredients', v_potion.ingredients); end if;
  if p_share->>'photo' = 'true' then v_photo := v_potion.photo_path; end if;
  if v_snapshot = '{}'::jsonb and v_photo is null then raise exception '보여줄 내용을 하나 이상 골라주세요.'; end if;
  insert into public.mail_deliveries(order_id, sender_id, recipient_id, message, snapshot, photo_path)
    values (v_order.id, auth.uid(), v_order.sender_id, coalesce(p_message, ''), v_snapshot, v_photo) returning id into v_id;
  update public.mail_orders set status = 'delivered', updated_at = now() where id = v_order.id;
  return v_id;
end;
$$;

revoke all on function public.ensure_mailbox(text) from public;
revoke all on function public.create_mail_order(text,text) from public;
revoke all on function public.respond_mail_order(uuid,boolean) from public;
revoke all on function public.deliver_mail_order(uuid,uuid,text,jsonb) from public;
grant execute on function public.ensure_mailbox(text) to authenticated;
grant execute on function public.create_mail_order(text,text) to authenticated;
grant execute on function public.respond_mail_order(uuid,boolean) to authenticated;
grant execute on function public.deliver_mail_order(uuid,uuid,text,jsonb) to authenticated;
