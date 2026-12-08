-- =============================================================================
-- 20261208 — Harden orders, privileges and the Livreur status model
-- STATUS: PREPARED, NOT APPLIED. Review, then apply manually (SQL editor / apply_migration).
-- Idempotent: safe to run twice.
--
-- 1. guard_order_update(): server-managed columns that a direct client could still change
--    (the old trigger did not cover them):
--      coupon_discount  -> now immutable for non-privileged callers
--      status_history   -> forced to "old history + one entry for the new status" (or unchanged)
--      reject_reason    -> only a manager of the restaurant may set it, and only when rejecting
--      updated_at       -> forced to now() (cannot be back-dated)
--    Everything that already worked keeps working: customer cancel (pending -> cancelled),
--    manager flow (pending -> accepted -> ... -> delivered, pending -> rejected). The API uses the
--    service role (is_privileged), which bypasses the guard exactly as before.
-- 2. can_manage_restaurant(): requires profiles.status = 'active' (was: anything but 'suspended'),
--    aligning the database with api/livreur.js, where every mutation needs an active account.
--    Production check on 2026-12-08: 0 permission rows belong to a non-active profile and 0 livreur
--    profiles are non-active, so no existing data changes behaviour.
-- 3. Table privileges: authenticated no longer holds TRUNCATE / REFERENCES / TRIGGER (RLS does not
--    apply to TRUNCATE; Supabase grants it by default). DML privileges are untouched.
-- 4. EXECUTE on SECURITY DEFINER helpers: removed from anon ONLY where every policy that calls the
--    function targets role authenticated (is_active_livreur, can_view_order). is_admin,
--    can_manage_restaurant and restaurant_is_public are evaluated inside policies that also apply
--    to anon (public discovery), so they KEEP anon EXECUTE. authenticated keeps EXECUTE on all.
--
-- ROLLBACK: re-create the old function bodies from supabase/schema.sql (sections 4/6.6 of the
-- previous revision) and
--   grant truncate, references, trigger on all tables in schema public to authenticated;
--   grant execute on function public.is_active_livreur(), public.can_view_order(integer) to anon;
-- =============================================================================

-- 1 ---------------------------------------------------------------------------
create or replace function public.guard_order_update()
returns trigger language plpgsql
set search_path = public
as $$
declare
  flow text[] := array['pending','accepted','preparing','ready','picked_up','on_the_way','delivered'];
  i int;
  manager boolean;
  moved boolean;
begin
  if public.is_privileged() or public.is_admin() then
    return new;
  end if;

  if (new.code, new.customer_id, new.restaurant_id, new.livreur_id, new.customer_name, new.phone,
      new.wilaya_id, new.commune, new.address, new.lat, new.lng, new.notes,
      new.subtotal, new.delivery_fee, new.delivery_discount, new.coupon_discount, new.commission,
      new.commission_rate, new.livreur_earnings, new.total, new.savings, new.payment_method, new.created_at)
     is distinct from
     (old.code, old.customer_id, old.restaurant_id, old.livreur_id, old.customer_name, old.phone,
      old.wilaya_id, old.commune, old.address, old.lat, old.lng, old.notes,
      old.subtotal, old.delivery_fee, old.delivery_discount, old.coupon_discount, old.commission,
      old.commission_rate, old.livreur_earnings, old.total, old.savings, old.payment_method, old.created_at) then
    raise exception 'Order details and amounts cannot be modified';
  end if;

  manager := public.can_manage_restaurant(old.restaurant_id);
  moved := new.status is distinct from old.status;

  if moved then
    if old.customer_id = auth.uid() and old.status = 'pending' and new.status = 'cancelled' then
      null; -- customer cancellation: allowed
    elsif manager and old.status = 'pending' and new.status = 'rejected' then
      null;
    elsif manager then
      i := array_position(flow, old.status::text);
      if i is null or i >= array_length(flow, 1) or flow[i + 1] <> new.status::text then
        raise exception 'Invalid order status transition % -> %', old.status, new.status;
      end if;
    else
      raise exception 'Invalid order status transition % -> %', old.status, new.status;
    end if;
    -- history and timestamp are written by the database, not trusted from the client
    new.status_history := coalesce(old.status_history, '[]'::jsonb)
                          || jsonb_build_array(jsonb_build_object('status', new.status, 'at', now()));
    new.updated_at := now();
    if not (manager and new.status = 'rejected') then
      new.reject_reason := old.reject_reason;
    end if;
  else
    -- no transition: these columns cannot change at all
    new.status_history := old.status_history;
    new.reject_reason  := old.reject_reason;
    new.updated_at     := old.updated_at;
  end if;
  return new;
end $$;

-- 2 ---------------------------------------------------------------------------
create or replace function public.can_manage_restaurant(rid integer)
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.restaurant_permissions rp
    join public.profiles p on p.id = rp.user_id
    where rp.restaurant_id = rid
      and rp.user_id = auth.uid()
      and p.role = 'livreur'
      and p.status = 'active'
  );
$$;

-- 3 ---------------------------------------------------------------------------
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate, references, trigger on tables from anon, authenticated;

-- 4 ---------------------------------------------------------------------------
revoke execute on function public.is_active_livreur()   from anon;
revoke execute on function public.can_view_order(integer) from anon;
