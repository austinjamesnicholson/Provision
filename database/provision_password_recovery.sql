-- One-time recovery codes. Only their hashes are retained in the database.
create table provision_private.password_recovery (
  user_id uuid primary key references public.provision_accounts(user_id) on delete cascade,
  code_hash bytea not null unique,
  expires_at timestamptz,
  claim_id uuid,
  claimed_at timestamptz
);
alter table provision_private.password_recovery enable row level security;
revoke all on provision_private.password_recovery from public,anon,authenticated;

-- The SQL Editor can issue an emergency code for a verified Provision user.
create function provision_private.issue_password_recovery(target_user uuid, valid_until timestamptz)
returns uuid language plpgsql security definer set search_path='' as $$
declare code uuid := gen_random_uuid();
begin
  if not exists(select 1 from public.provision_accounts where user_id=target_user and status<>'denied') then
    raise exception 'Provision account unavailable';
  end if;
  insert into provision_private.password_recovery(user_id,code_hash,expires_at)
  values(target_user,sha256(convert_to(code::text,'UTF8')),valid_until)
  on conflict(user_id) do update set code_hash=excluded.code_hash,expires_at=excluded.expires_at,claim_id=null,claimed_at=null;
  return code;
end $$;
revoke execute on function provision_private.issue_password_recovery(uuid,timestamptz) from public,anon,authenticated;

create function provision_private.create_password_recovery()
returns uuid language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  return provision_private.issue_password_recovery(auth.uid(),null);
end $$;
revoke execute on function provision_private.create_password_recovery() from public,anon,authenticated;
grant execute on function provision_private.create_password_recovery() to authenticated;
create function public.provision_create_password_recovery()
returns uuid language sql set search_path='' as $$ select provision_private.create_password_recovery() $$;
revoke execute on function public.provision_create_password_recovery() from public,anon,authenticated;
grant execute on function public.provision_create_password_recovery() to authenticated;

-- Service-only calls reserve a code before changing the password. The matching
-- reservation must be finalized or released, preventing concurrent redemption.
create function provision_private.claim_password_recovery(login_email text, recovery_code uuid, reservation uuid)
returns uuid language sql security definer set search_path='' as $$
  update provision_private.password_recovery r
  set claim_id=reservation,claimed_at=now()
  from auth.users u, public.provision_accounts a
  where r.user_id=u.id and a.user_id=u.id and a.status<>'denied'
    and lower(u.email)=lower(login_email)
    and r.code_hash=sha256(convert_to(recovery_code::text,'UTF8'))
    and (r.expires_at is null or r.expires_at>now())
    and r.claim_id is null
  returning r.user_id
$$;
create function provision_private.finish_password_recovery(reservation uuid, succeeded boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  if succeeded then
    delete from provision_private.password_recovery where claim_id=reservation;
  else
    update provision_private.password_recovery set claim_id=null,claimed_at=null where claim_id=reservation;
  end if;
end $$;
revoke execute on function provision_private.claim_password_recovery(text,uuid,uuid),provision_private.finish_password_recovery(uuid,boolean) from public,anon,authenticated;
grant usage on schema provision_private to service_role;
grant execute on function provision_private.claim_password_recovery(text,uuid,uuid),provision_private.finish_password_recovery(uuid,boolean) to service_role;
create function public.provision_claim_password_recovery(login_email text,recovery_code uuid,reservation uuid)
returns uuid language sql set search_path='' as $$ select provision_private.claim_password_recovery(login_email,recovery_code,reservation) $$;
create function public.provision_finish_password_recovery(reservation uuid,succeeded boolean)
returns void language sql set search_path='' as $$ select provision_private.finish_password_recovery(reservation,succeeded) $$;
revoke execute on function public.provision_claim_password_recovery(text,uuid,uuid),public.provision_finish_password_recovery(uuid,boolean) from public,anon,authenticated;
grant execute on function public.provision_claim_password_recovery(text,uuid,uuid),public.provision_finish_password_recovery(uuid,boolean) to service_role;
