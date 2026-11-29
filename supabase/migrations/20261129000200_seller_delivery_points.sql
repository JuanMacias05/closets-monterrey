-- Each seller sets her own delivery points (2026-11-29, with the store owner).
--
-- Until now admins kept a list of fixed points (four metro stations) and each seller ticked the
-- ones she reached. Sellers meet where it suits them, so the list is gone: each seller adds her
-- own points, each with the place, its municipality, the days and the hours she is there. The
-- buyer sees all of that when she picks the point.
--
-- Schema decision: a seller's point is a delivery_points row with seller_id set, still linked
-- through seller_delivery_points. That keeps everything that already reads points unchanged:
-- reserve_cart_from_seller / quote_delivery accept a point only if the seller is linked to it
-- and it is active, and reservations.delivery_point_id keeps pointing at it.
--   * The four fixed points (seller_id null) are deactivated and unlinked. Old reservations keep
--     their point and its name: points are now readable by anyone, active or not.
--   * Removing a point deactivates it instead of deleting it, for the same reason.
--   * Sellers no longer write these tables directly; add_my_delivery_point() and
--     remove_my_delivery_point() check every field. 10 active points per seller at most.
--   * Couriers: instead of ticking fixed points, a courier lists the municipalities where she
--     collects (pickup_municipalities). She is offered to a buyer when the seller has an active
--     point in one of them (and she delivers in the buyer's municipality, as before). It starts
--     as the municipalities where she delivers; she can change it on her route page.
--   * Days use the couriers' convention: 0 = domingo ... 6 = sábado.

-- ---------------------------------------------------------------------------------------
-- Points belong to a seller
-- ---------------------------------------------------------------------------------------

-- Two sellers can meet at the same place ("Galerías Monterrey").
alter table public.delivery_points drop constraint if exists delivery_points_name_key;

alter table public.delivery_points
  add column seller_id uuid references public.profiles (id) on delete cascade,
  add column municipality text check (municipality is null or private.is_known_municipality(municipality)),
  add column days smallint[] check (days is null or (cardinality(days) between 1 and 7 and days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[])),
  add column starts_at time,
  add column ends_at time,
  -- A seller's point always says where and when; the old fixed points had none of it.
  add constraint delivery_points_seller_point_complete check (
    seller_id is null
    or (municipality is not null and days is not null and starts_at is not null and ends_at is not null and starts_at < ends_at)
  );

create index delivery_points_seller_active on public.delivery_points (seller_id) where active;

update public.delivery_points set active = false where seller_id is null;
delete from public.seller_delivery_points sdp
using public.delivery_points dp
where dp.id = sdp.point_id and dp.seller_id is null;

drop policy "Anyone reads active points, admins all" on public.delivery_points;
create policy "Anyone reads delivery points"
on public.delivery_points for select to anon, authenticated
using (true);

drop policy "Sellers manage their own points" on public.seller_delivery_points;
revoke insert, update on public.delivery_points from authenticated;
revoke insert, delete on public.seller_delivery_points from authenticated;

create function public.add_my_delivery_point(place text, municipality text, days smallint[], starts_at time, ends_at time)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  new_point uuid;
begin
  if caller is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.profiles where id = caller) then raise exception 'not_a_seller'; end if;
  if place is null or length(trim(place)) not between 2 and 80 then raise exception 'invalid_place'; end if;
  if municipality is null or not private.is_known_municipality(municipality) then raise exception 'invalid_municipality'; end if;
  if days is null or cardinality(days) = 0 or not (days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]) then raise exception 'invalid_days'; end if;
  if starts_at is null or ends_at is null or starts_at >= ends_at then raise exception 'invalid_hours'; end if;
  if (
    select count(*) from public.seller_delivery_points sdp
    join public.delivery_points dp on dp.id = sdp.point_id and dp.active
    where sdp.seller_id = caller
  ) >= 10 then raise exception 'too_many_points'; end if;

  insert into public.delivery_points (name, seller_id, municipality, days, starts_at, ends_at)
  values (
    trim(place), caller, municipality,
    (select array_agg(distinct d order by d) from unnest(days) as d),
    starts_at, ends_at
  )
  returning id into new_point;
  insert into public.seller_delivery_points (seller_id, point_id) values (caller, new_point);
  return new_point;
end;
$$;

create function public.remove_my_delivery_point(point uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
begin
  if caller is null then raise exception 'not_authenticated'; end if;
  update public.delivery_points set active = false where id = point and seller_id = caller and active;
  if not found then raise exception 'not_found'; end if;
  delete from public.seller_delivery_points where seller_id = caller and point_id = point;
end;
$$;

revoke all on function public.add_my_delivery_point(text, text, smallint[], time, time) from public, anon;
revoke all on function public.remove_my_delivery_point(uuid) from public, anon;
grant execute on function public.add_my_delivery_point(text, text, smallint[], time, time) to authenticated;
grant execute on function public.remove_my_delivery_point(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------
-- Couriers collect by municipality
-- ---------------------------------------------------------------------------------------

alter table public.couriers
  add column pickup_municipalities text[] not null default '{}'
    check (private.are_known_municipalities(pickup_municipalities));

update public.couriers set pickup_municipalities = municipalities;

-- Its points were the fixed ones, now gone; pickup_municipalities replaces it.
drop table public.courier_pickup_points;

-- Same as 20261124000100 except who may collect (pickup_municipalities).
create or replace function private.quote_delivery(
  target_seller uuid,
  method public.delivery_method,
  point uuid,
  address text,
  courier uuid,
  municipality text,
  fee_payment public.courier_fee_payment,
  out fee integer,
  out fee_estimate integer,
  out origin text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  seller record;
  offers_points boolean;
begin
  fee := 0;

  -- Home delivery counts as offered only with an origin to price it from.
  select p.home_delivery_origin, (p.home_delivery_enabled and p.home_delivery_origin is not null) as offers_home
  into seller
  from public.profiles p
  where p.id = target_seller;
  if not found then raise exception 'seller_unavailable'; end if;

  offers_points := exists (
    select 1 from public.seller_delivery_points sdp
    join public.delivery_points dp on dp.id = sdp.point_id and dp.active
    where sdp.seller_id = target_seller
  );

  if method = 'pickup_point' then
    if point is null or not exists (
      select 1 from public.seller_delivery_points sdp
      join public.delivery_points dp on dp.id = sdp.point_id and dp.active
      where sdp.seller_id = target_seller and sdp.point_id = point
    ) then raise exception 'invalid_delivery'; end if;
  elsif method = 'home_delivery' then
    if not seller.offers_home or municipality is null
       or address is null or length(trim(address)) < 10 then
      raise exception 'invalid_delivery';
    end if;
    select r.fee_mxn into fee
    from public.delivery_zone_rates r
    where r.origin_municipality = seller.home_delivery_origin
      and r.destination_municipality = municipality;
    if not found then raise exception 'no_delivery_rate'; end if;
    fee_estimate := fee;
    origin := seller.home_delivery_origin;
  elsif method = 'courier' then
    if courier is null or municipality is null or fee_payment is null
       or address is null or length(trim(address)) < 10 then
      raise exception 'invalid_delivery';
    end if;
    select c.fee_mxn into fee from public.couriers c
    where c.id = courier and c.status = 'approved' and municipality = any (c.municipalities)
      -- She collects in a municipality where the seller has an active point.
      and exists (
        select 1 from public.seller_delivery_points sp
        join public.delivery_points dp on dp.id = sp.point_id and dp.active
        where sp.seller_id = target_seller and dp.municipality = any (c.pickup_municipalities)
      );
    if not found then raise exception 'invalid_delivery'; end if;
  elsif method = 'arranged' then
    if offers_points or seller.offers_home then raise exception 'invalid_delivery'; end if;
  end if;
end;
$$;

-- Same as 20261124000100 except the points listed (the seller's, where this courier collects).
create or replace function public.courier_request_inbox()
returns table (
  request_id uuid,
  status public.courier_request_status,
  requested_at timestamptz,
  expires_at timestamptz,
  resolved_at timestamptz,
  rejection_reason text,
  fee_mxn integer,
  fee_payment public.courier_fee_payment,
  store_name text,
  pickup_points text[],
  buyer_municipality text,
  garments text[]
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    q.id, q.status, q.requested_at, q.expires_at, q.resolved_at, q.rejection_reason, q.fee_mxn, q.fee_payment,
    p.store_name,
    -- The seller's points in the municipalities where this courier collects.
    array(
      select dp.name || ' (' || dp.municipality || ')'
      from public.seller_delivery_points sp
      join public.delivery_points dp on dp.id = sp.point_id and dp.active
      join public.couriers c on c.id = q.courier_id
      where sp.seller_id = r.seller_id and dp.municipality = any (c.pickup_municipalities)
      order by dp.municipality, dp.name
    ),
    case when q.status = 'requested' then r.buyer_municipality end,
    case when q.status = 'requested' then array(
      select pr.name
      from public.reservation_items ri
      join public.products pr on pr.id = ri.product_id
      where ri.reservation_id = r.id
      order by pr.name
    ) end
  from public.courier_requests q
  join public.reservations r on r.id = q.reservation_id
  join public.profiles p on p.id = r.seller_id
  where q.courier_id = (select auth.uid())
    and (q.status = 'requested' or q.requested_at > now() - interval '14 days')
  order by (q.status = 'requested') desc, q.requested_at desc;
$$;
