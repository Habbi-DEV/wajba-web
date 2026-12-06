-- A coupon lowers the order total, so the total-consistency check must account for it.
alter table public.orders add column if not exists coupon_discount integer not null default 0 check (coupon_discount >= 0);
alter table public.orders drop constraint if exists orders_total_consistent;
alter table public.orders add constraint orders_total_consistent check (total = subtotal - coupon_discount + delivery_fee);
