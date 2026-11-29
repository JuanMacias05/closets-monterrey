begin;
select plan(16);

-- Sellers' own delivery points (20261129000200). Seeded: Sofía (seller 2, no points), Renata
-- (seller 1, two points in Monterrey) and Lupita (courier 6, collects in Monterrey). Added here:
-- a courier who collects only in San Pedro.
insert into auth.users (id, aud, role, phone, raw_user_meta_data) values
  ('93000000-0000-4000-8000-0000000000c1', 'authenticated', 'authenticated', '528100000292', '{"account_type":"courier","full_name":"Recolectora San Pedro"}');
update public.couriers set status = 'approved', municipalities = array['Monterrey'], pickup_municipalities = array['San Pedro Garza García'], fee_mxn = 3000
where id = '93000000-0000-4000-8000-0000000000c1';

select is((select count(*)::integer from public.delivery_points where seller_id is null and active), 0, 'The admins'' fixed points are no longer offered.');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}', true);

select throws_ok($$ select public.add_my_delivery_point('X', 'Monterrey', array[1]::smallint[], '10:00', '12:00') $$, 'P0001', 'invalid_place', 'The place needs at least 2 characters.');
select throws_ok($$ select public.add_my_delivery_point('Plaza', 'Saltillo', array[1]::smallint[], '10:00', '12:00') $$, 'P0001', 'invalid_municipality', 'The municipality must be one of the metro area.');
select throws_ok($$ select public.add_my_delivery_point('Plaza', 'Monterrey', array[]::smallint[], '10:00', '12:00') $$, 'P0001', 'invalid_days', 'At least one day.');
select throws_ok($$ select public.add_my_delivery_point('Plaza', 'Monterrey', array[7]::smallint[], '10:00', '12:00') $$, 'P0001', 'invalid_days', 'Days are 0 (domingo) to 6.');
select throws_ok($$ select public.add_my_delivery_point('Plaza', 'Monterrey', array[1]::smallint[], '12:00', '10:00') $$, 'P0001', 'invalid_hours', 'It starts before it ends.');
select throws_ok(
  $$ insert into public.delivery_points (name, seller_id, municipality, days, starts_at, ends_at) values ('Directo', '10000000-0000-4000-8000-000000000002', 'Monterrey', array[1]::smallint[], '10:00', '12:00') $$,
  '42501', null, 'Sellers cannot write points directly, only through the checked function.'
);

create temporary table new_point on commit drop as
select public.add_my_delivery_point('  Galerías Valle Oriente  ', 'San Pedro Garza García', array[6, 2, 2]::smallint[], '10:00', '13:30') as id;
grant select on new_point to authenticated;

select is(
  (select row(name, municipality, days, starts_at, ends_at, active)::text from public.delivery_points where id = (select id from new_point)),
  row('Galerías Valle Oriente', 'San Pedro Garza García', array[2, 6]::smallint[], time '10:00', time '13:30', true)::text,
  'Her point is saved trimmed, with each day once and in order.'
);
select is((select count(*)::integer from public.seller_delivery_points where seller_id = '10000000-0000-4000-8000-000000000002'), 1, 'It is linked to her store.');

-- What reserve_cart_from_seller accepts (quote_delivery, checked as the database owner): her
-- point, and the courier who collects in San Pedro; not Lupita, who collects only in Monterrey.
reset role;
select lives_ok(
  format($$ select private.quote_delivery('10000000-0000-4000-8000-000000000002', 'pickup_point', %L, null, null, null, null) $$, (select id from new_point)),
  'Her own point is a valid pickup point.'
);
select is(
  (select fee from private.quote_delivery('10000000-0000-4000-8000-000000000002', 'courier', null, 'Calle Hidalgo 123, Centro', '93000000-0000-4000-8000-0000000000c1', 'Monterrey', 'on_delivery')),
  3000,
  'A courier who collects in the municipality of one of her points is offered.'
);
select throws_ok(
  $$ select private.quote_delivery('10000000-0000-4000-8000-000000000002', 'courier', null, 'Calle Hidalgo 123, Centro', '10000000-0000-4000-8000-000000000006', 'Monterrey', 'on_delivery') $$,
  'P0001', 'invalid_delivery', 'A courier who collects only elsewhere is not.'
);
select throws_ok(
  $$ select private.quote_delivery('10000000-0000-4000-8000-000000000001', 'pickup_point', '60000000-0000-4000-8000-000000000002', null, null, null, null) $$,
  'P0001', 'invalid_delivery', 'An old fixed point is no longer accepted.'
);

-- Another seller cannot remove it; she can, and it stays for reservations already made there.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select throws_ok(format($$ select public.remove_my_delivery_point(%L) $$, (select id from new_point)), 'P0001', 'not_found', 'Only its seller removes a point.');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select lives_ok(format($$ select public.remove_my_delivery_point(%L) $$, (select id from new_point)), 'She removes her point.');
select is(
  (select row(active, (select count(*) from public.seller_delivery_points where point_id = dp.id))::text from public.delivery_points dp where dp.id = (select id from new_point)),
  row(false, 0)::text,
  'Removing deactivates and unlinks it instead of deleting it.'
);

select * from finish();
rollback;
