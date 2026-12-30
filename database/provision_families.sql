-- Provision-only access. Existing AtHomeDB applications retain their own policies.
create schema if not exists provision_private;
revoke all on schema provision_private from public;
grant usage on schema provision_private to authenticated;

create table public.provision_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  status text not null default 'pending' check (status in ('pending','approved','denied')),
  created_at timestamptz not null default now()
);
create table public.provision_families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  owner_id uuid not null references public.provision_accounts(user_id)
);
create table public.provision_members (
  user_id uuid primary key references public.provision_accounts(user_id) on delete cascade,
  family_id uuid not null references public.provision_families(id) on delete cascade
);
create index on public.provision_members(family_id);
create table public.provision_family_documents (
  family_id uuid primary key references public.provision_families(id) on delete cascade,
  revision integer not null default 1 check (revision > 0),
  data jsonb not null check ((jsonb_typeof(data)='object' and data->'version'='1'::jsonb and jsonb_typeof(data->'items')='array' and jsonb_typeof(data->'sections')='array' and jsonb_typeof(data->'history')='array' and jsonb_typeof(data->'categories')='array' and data->>'store' in ('grocery','hardware')) is true),
  updated_at timestamptz not null default now()
);
create table provision_private.invites (
  code uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.provision_families(id) on delete cascade,
  expires_at timestamptz not null default now()+interval '7 days'
);
create table public.provision_registration_limits (
  bucket timestamptz primary key,
  attempts integer not null
);
alter table public.provision_accounts enable row level security;
alter table public.provision_families enable row level security;
alter table public.provision_members enable row level security;
alter table public.provision_family_documents enable row level security;
alter table public.provision_registration_limits enable row level security;
alter table provision_private.invites enable row level security;
revoke all on public.provision_accounts,public.provision_families,public.provision_members,public.provision_family_documents,public.provision_registration_limits from anon,authenticated;
grant select on public.provision_accounts,public.provision_families,public.provision_members,public.provision_family_documents to authenticated;
grant update (data,revision,updated_at) on public.provision_family_documents to authenticated;
grant select,insert,update,delete on public.provision_registration_limits to service_role;

create function provision_private.approved() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.provision_accounts where user_id=auth.uid() and status='approved')
$$;
create function provision_private.family() returns uuid language sql stable security definer set search_path='' as $$
 select family_id from public.provision_members where user_id=auth.uid() and provision_private.approved()
$$;
create policy account_self on public.provision_accounts for select to authenticated using (user_id=(select auth.uid()));
create policy family_self on public.provision_families for select to authenticated using (id=(select provision_private.family()));
create policy member_self on public.provision_members for select to authenticated using (family_id=(select provision_private.family()));
create policy document_read on public.provision_family_documents for select to authenticated using (family_id=(select provision_private.family()));
create policy document_write on public.provision_family_documents for update to authenticated using (family_id=(select provision_private.family())) with check (family_id=(select provision_private.family()));
-- Preserve existing personal data for migration, and close the legacy client route.
revoke all on public.provision_documents from anon,authenticated;

create function provision_private.request_access() returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 insert into public.provision_accounts(user_id,username)
 select id,coalesce(nullif(split_part(email,'@',1),''),'Account '||left(id::text,8)) from auth.users where id=auth.uid()
 on conflict(user_id) do nothing;
end $$;
create function provision_private.create_family(family_name text, initial_data jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare fid uuid; saved jsonb;
begin
 if not provision_private.approved() then raise exception 'Approval required'; end if;
 perform 1 from public.provision_accounts where user_id=auth.uid() for update;
 if exists(select 1 from public.provision_members where user_id=auth.uid()) then raise exception 'Already in a family'; end if;
 insert into public.provision_families(name,owner_id) values(trim(family_name),auth.uid()) returning id into fid;
 insert into public.provision_members values(auth.uid(),fid);
 select data into saved from public.provision_documents where user_id=auth.uid();
 insert into public.provision_family_documents(family_id,data) values(fid,coalesce(saved,initial_data));
 return fid;
end $$;
create function provision_private.invite() returns uuid language plpgsql security definer set search_path='' as $$
declare fid uuid; result uuid;
begin
 select id into fid from public.provision_families where id=provision_private.family() and owner_id=auth.uid() for update;
 if fid is null then raise exception 'Family administrator required'; end if;
 delete from provision_private.invites where family_id=fid;
 insert into provision_private.invites(family_id) values(fid) returning code into result;
 return result;
end $$;
create function provision_private.join_family(invitation uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare fid uuid;
begin
 if not provision_private.approved() then raise exception 'Approval required'; end if;
 perform 1 from public.provision_accounts where user_id=auth.uid() for update;
 if exists(select 1 from public.provision_members where user_id=auth.uid()) then raise exception 'Already in a family'; end if;
 delete from provision_private.invites where code=invitation and expires_at>now() returning family_id into fid;
 if fid is null then raise exception 'Invalid or expired invitation'; end if;
 insert into public.provision_members values(auth.uid(),fid);
 return fid;
end $$;
create function provision_private.members() returns table(user_id uuid, username text, status text) language sql stable security definer set search_path='' as $$
 select a.user_id,a.username,a.status from public.provision_accounts a join public.provision_members m on a.user_id=m.user_id where m.family_id=provision_private.family() order by a.username
$$;
create function provision_private.remove_member(member_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare fid uuid; owner uuid;
begin
 select id,owner_id into fid,owner from public.provision_families where id=provision_private.family();
 if fid is null or (owner<>auth.uid() and member_id<>auth.uid()) or member_id=owner then raise exception 'Cannot remove this member'; end if;
 delete from public.provision_members where family_id=fid and user_id=member_id;
end $$;

-- Public RPC wrappers use invoker privileges; privileged implementations stay outside the API schema.
create function public.provision_request_access() returns void language sql set search_path='' as $$ select provision_private.request_access() $$;
create function public.provision_create_family(family_name text, initial_data jsonb) returns uuid language sql set search_path='' as $$ select provision_private.create_family(family_name, initial_data) $$;
create function public.provision_invite() returns uuid language sql set search_path='' as $$ select provision_private.invite() $$;
create function public.provision_join_family(invitation uuid) returns uuid language sql set search_path='' as $$ select provision_private.join_family(invitation) $$;
create function public.provision_members_list() returns table(user_id uuid, username text, status text) language sql set search_path='' as $$ select * from provision_private.members() $$;
create function public.provision_remove_member(member_id uuid) returns void language sql set search_path='' as $$ select provision_private.remove_member(member_id) $$;
create function public.provision_registration_slot() returns boolean language plpgsql set search_path='' as $$
declare n integer;
begin
 delete from public.provision_registration_limits where bucket<date_trunc('day',now())-interval '1 day';
 insert into public.provision_registration_limits values(date_trunc('day',now()),1)
 on conflict(bucket) do update set attempts=public.provision_registration_limits.attempts+1 returning attempts into n;
 return n<=100;
end $$;
revoke execute on all functions in schema provision_private from public,anon,authenticated;
grant execute on all functions in schema provision_private to authenticated;
revoke execute on function public.provision_request_access(),public.provision_create_family(text,jsonb),public.provision_invite(),public.provision_join_family(uuid),public.provision_members_list(),public.provision_remove_member(uuid),public.provision_registration_slot() from public,anon,authenticated;
grant execute on function public.provision_request_access(),public.provision_create_family(text,jsonb),public.provision_invite(),public.provision_join_family(uuid),public.provision_members_list(),public.provision_remove_member(uuid) to authenticated;
grant execute on function public.provision_registration_slot() to service_role;
