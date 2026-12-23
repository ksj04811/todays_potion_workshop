-- RLS policies restrict rows, but the API roles also need table privileges.
grant select, insert, update, delete on table public.potions to authenticated;

-- The reset-workshop Edge Function deletes only the authenticated user's rows.
grant select, delete on table public.potions, public.ai_requests to service_role;
