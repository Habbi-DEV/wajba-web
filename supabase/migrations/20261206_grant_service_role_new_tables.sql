-- Tables created by earlier migrations had no table privileges for the API's service role,
-- so push token registration, coupons and driver location failed with "permission denied".
-- RLS stays enabled with no policies; anon/authenticated still have no access.
grant select, insert, update, delete on public.push_tokens, public.coupons, public.coupon_redemptions, public.driver_locations to service_role;
grant usage, select on all sequences in schema public to service_role;
