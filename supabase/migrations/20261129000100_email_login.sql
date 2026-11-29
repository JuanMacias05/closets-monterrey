-- Log in with an email code instead of an SMS code (2026-11-29).
--
-- SMS needs a paid provider (Twilio's trial only reaches verified numbers), so sign-up and
-- login now send a 6-digit code by email. The phone stays: sellers, couriers and buyers still
-- coordinate by WhatsApp. It is no longer the login, though, so it arrives in the sign-up's
-- user metadata (`phone_e164`) instead of auth.users.phone, and nobody has verified it.
--
-- What changes:
--   * private.contact_phone_e164(): the auth phone when the account logs in by SMS (accounts
--     made before this, or if SMS login is turned back on), otherwise the phone she typed.
--     auth_phone_e164() and the sign-up trigger now read through it.
--   * seller_private_settings.phone_e164 is no longer unique. It was unique because Auth
--     guaranteed it; a typed phone can repeat (a typo, two stores of one family), and a
--     unique clash would make the sign-up itself fail.
--   * find_user_by_email(): "Agregar persona" looks the account up by email now.

create function private.contact_phone_e164(auth_phone text, metadata jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when auth_phone is not null and auth_phone <> '' then
      case when left(auth_phone, 1) = '+' then auth_phone else '+' || auth_phone end
    -- Same format the tables check; anything else is dropped rather than failing the sign-up.
    when (metadata ->> 'phone_e164') ~ '^\+[1-9][0-9]{7,14}$' then metadata ->> 'phone_e164'
    else null
  end;
$$;

revoke execute on function private.contact_phone_e164(text, jsonb) from public, anon, authenticated;

-- Same signature as 20261127000100, so create_seller_row() and create_courier_row() keep working.
create or replace function private.auth_phone_e164(target uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select private.contact_phone_e164(u.phone, u.raw_user_meta_data)
  from auth.users u where u.id = target;
$$;

alter table public.seller_private_settings drop constraint if exists seller_private_settings_phone_e164_key;

-- Same as 20261127000100, with the phone read through contact_phone_e164().
create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  generated_slug text := 'closet-' || right(replace(new.id::text, '-', ''), 8);
  v_phone_e164 text := private.contact_phone_e164(new.phone, new.raw_user_meta_data);
begin
  if new.raw_user_meta_data ->> 'account_type' = 'added_by_admin' then
    return new;
  end if;

  if new.raw_user_meta_data ->> 'account_type' = 'buyer' then
    insert into public.buyer_profiles (id, full_name, facebook_url, phone_e164)
    values (
      new.id,
      trim(new.raw_user_meta_data ->> 'full_name'),
      trim(new.raw_user_meta_data ->> 'facebook_url'),
      v_phone_e164
    )
    on conflict (id) do nothing;
    return new;
  end if;

  if new.raw_user_meta_data ->> 'account_type' = 'courier' then
    insert into public.couriers (id, full_name)
    values (new.id, trim(new.raw_user_meta_data ->> 'full_name'))
    on conflict (id) do nothing;
    insert into public.courier_private (courier_id, phone_e164)
    values (new.id, v_phone_e164)
    on conflict (courier_id) do nothing;
    return new;
  end if;

  insert into public.profiles (id, store_name, slug)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'store_name'), ''), 'Mi closet'),
    generated_slug
  )
  on conflict (id) do nothing;

  insert into public.seller_private_settings (seller_id, phone_e164, whatsapp_e164)
  values (new.id, v_phone_e164, v_phone_e164)
  on conflict (seller_id) do update
    set phone_e164 = excluded.phone_e164,
        whatsapp_e164 = coalesce(public.seller_private_settings.whatsapp_e164, excluded.whatsapp_e164);

  return new;
end;
$$;

-- The app server finds an existing account by email before creating one. Secret key only, like
-- find_user_by_phone(): anyone else could probe which emails have an account.
create function public.find_user_by_email(email_address text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from auth.users where lower(email) = lower(trim(email_address)) limit 1;
$$;

revoke all on function public.find_user_by_email(text) from public, anon, authenticated;
grant execute on function public.find_user_by_email(text) to service_role;
