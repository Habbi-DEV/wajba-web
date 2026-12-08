-- Local-only check for 20261208_harden_orders_and_privileges.sql. Needs plain PostgreSQL 16 + supabase_stubs.sql + supabase/schema.sql + the migration.
-- Never run against production: it inserts fixture users and deletes ALL rows of public.orders.
\set ON_ERROR_STOP off
-- fixtures (as postgres, bypasses RLS)
insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-0000000000c1','c@x'),('00000000-0000-0000-0000-0000000000a1','l@x'),
 ('00000000-0000-0000-0000-0000000000b1','p@x'),('00000000-0000-0000-0000-0000000000c2','c2@x') on conflict do nothing;
insert into public.profiles(id,email,full_name,role,status,plan,language) values
 ('00000000-0000-0000-0000-0000000000c1','c@x','Cust','customer','active','free','fr'),
 ('00000000-0000-0000-0000-0000000000c2','c2@x','Cust2','customer','active','free','fr'),
 ('00000000-0000-0000-0000-0000000000a1','l@x','Liv','livreur','active','free','fr'),
 ('00000000-0000-0000-0000-0000000000b1','p@x','Pend','livreur','pending','free','fr')
 on conflict (id) do update set role=excluded.role, status=excluded.status;
insert into public.restaurants(id,name,status,active,owner_id) values (1,'R1','approved',true,'00000000-0000-0000-0000-0000000000a1') on conflict do nothing;
insert into public.restaurant_permissions(restaurant_id,user_id,role) values (1,'00000000-0000-0000-0000-0000000000a1','owner') on conflict do nothing;
insert into public.restaurant_permissions(restaurant_id,user_id,role) values (1,'00000000-0000-0000-0000-0000000000b1','owner') on conflict do nothing;
delete from public.orders;
insert into public.orders(id,code,customer_id,restaurant_id,status,subtotal,total,coupon_discount,status_history,payment_method)
 values (1,'T1','00000000-0000-0000-0000-0000000000c1',1,'pending',1000,1000,0,'[{"status":"pending","at":"t0"}]','cod'),
        (2,'T2','00000000-0000-0000-0000-0000000000c1',1,'pending',1000,1000,0,'[{"status":"pending","at":"t0"}]','cod'),
        (3,'T3','00000000-0000-0000-0000-0000000000c1',1,'accepted',1000,1000,0,'[]','cod');

create or replace function pg_temp.attempt(label text, uid text, stmt text, expect_ok boolean) returns void language plpgsql as $f$
declare ok boolean := true; msg text := '';
begin
  perform set_config('request.jwt.claim.sub', uid, true);
  perform set_config('request.jwt.claims', '{"role":"authenticated"}', true);
  execute 'set local role authenticated';
  begin execute stmt; exception when others then ok := false; msg := sqlerrm; end;
  execute 'reset role';
  raise notice '% | %  (%)', case when ok = expect_ok then 'PASS' else 'FAIL' end, label, case when ok then 'allowed' else 'refused: '||msg end;
end $f$;

\set C1 '''00000000-0000-0000-0000-0000000000c1'''
\set C2 '''00000000-0000-0000-0000-0000000000c2'''
\set L  '''00000000-0000-0000-0000-0000000000a1'''
\set P  '''00000000-0000-0000-0000-0000000000b1'''
select pg_temp.attempt('customer cancels own pending order', :C1, 'update public.orders set status=''cancelled'' where id=1', true);
select pg_temp.attempt('customer forges coupon_discount', :C1, 'update public.orders set coupon_discount=900 where id=2', false);
select pg_temp.attempt('customer forges total', :C1, 'update public.orders set total=1 where id=2', false);
select pg_temp.attempt('customer forges payment_method', :C1, 'update public.orders set payment_method=''card'' where id=2', false);
select pg_temp.attempt('customer rewrites status_history only', :C1, 'update public.orders set status_history=''[]'' where id=2', true);
select pg_temp.attempt('customer sets reject_reason only', :C1, 'update public.orders set reject_reason=''hack'' where id=2', true);
select pg_temp.attempt('customer moves pending->accepted', :C1, 'update public.orders set status=''accepted'' where id=2', false);
select pg_temp.attempt('other customer cannot touch order', :C2, 'update public.orders set status=''cancelled'' where id=2', true);
select pg_temp.attempt('active livreur accepts pending', :L, 'update public.orders set status=''accepted'' where id=2', true);
select pg_temp.attempt('active livreur skips accepted->ready... (3: accepted->delivered)', :L, 'update public.orders set status=''delivered'' where id=3', false);
select pg_temp.attempt('active livreur accepted->preparing', :L, 'update public.orders set status=''preparing'' where id=3', true);
select pg_temp.attempt('pending livreur cannot move order', :P, 'update public.orders set status=''ready'' where id=3', true);
select pg_temp.attempt('authenticated cannot TRUNCATE orders', :L, 'truncate public.orders', false);
-- what actually changed?
select id, status, reject_reason, jsonb_array_length(status_history) as hist_len, coupon_discount, total, payment_method from public.orders order by id;
select 'can_manage(pending livreur)=' || (select count(*) from public.restaurant_permissions rp join public.profiles p on p.id=rp.user_id where rp.user_id='00000000-0000-0000-0000-0000000000b1' and p.status='active') as pend_active_perm_rows;
select 'anon exec is_active_livreur=' || has_function_privilege('anon','public.is_active_livreur()','execute') || ' can_view_order=' || has_function_privilege('anon','public.can_view_order(integer)','execute') || ' is_admin=' || has_function_privilege('anon','public.is_admin()','execute') || ' | auth is_active_livreur=' || has_function_privilege('authenticated','public.is_active_livreur()','execute');
select 'authenticated truncate priv=' || has_table_privilege('authenticated','public.orders','truncate');
