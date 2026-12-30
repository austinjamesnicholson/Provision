create table public.provision_documents (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision integer not null default 1 check (revision > 0),
  data jsonb not null check ((jsonb_typeof(data) = 'object' and data->'version' = '1'::jsonb and jsonb_typeof(data->'items') = 'array' and jsonb_typeof(data->'sections') = 'array' and jsonb_typeof(data->'history') = 'array' and jsonb_typeof(data->'categories') = 'array' and data->>'store' in ('grocery','hardware')) is true),
  updated_at timestamptz not null default now()
);
alter table public.provision_documents enable row level security;
revoke all on public.provision_documents from anon, authenticated;
grant select, insert, update on public.provision_documents to authenticated;
create policy provision_read_own on public.provision_documents for select to authenticated using ((select auth.uid()) = user_id);
create policy provision_insert_own on public.provision_documents for insert to authenticated with check ((select auth.uid()) = user_id);
create policy provision_update_own on public.provision_documents for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

