-- A buyer can fix her own WhatsApp (2026-11-29, UI review).
--
-- buyer_profiles.phone_e164 used to mirror the login phone, so the guard refused any edit. Since
-- 20261129000100 most accounts log in by email and that phone is just the WhatsApp she typed at
-- sign-up: a typo there leaves the seller and the courier with no way to reach her. Accounts that
-- still log in by SMS keep the old rule, so their number keeps matching their login.

create or replace function private.guard_buyer_profile_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null and not private.is_admin() then
    if new.trust_override is distinct from old.trust_override then
      raise exception 'Only an admin can change a buyer trust light';
    end if;
    if new.phone_e164 is distinct from old.phone_e164
       and exists (select 1 from auth.users u where u.id = new.id and coalesce(u.phone, '') <> '') then
      raise exception 'The buyer phone mirrors the login phone and cannot be edited';
    end if;
  end if;
  return new;
end;
$$;
