-- Coupons + live driver location. Additive migration: 3 new tables, no change to existing ones.
-- All three are written/read only by the API with the service-role key (RLS enabled, no policies).

create table if not exists public.coupons (
  id            integer generated always as identity primary key,
  code          text not null unique check (code = upper(code) and length(code) between 3 and 30),
  kind          text not null check (kind in ('percent','fixed')),
  value         integer not null check (value > 0),
  max_discount  integer check (max_discount > 0),
  min_subtotal  integer not null default 0 check (min_subtotal >= 0),
  max_uses      integer check (max_uses > 0),
  used_count    integer not null default 0 check (used_count >= 0),
  starts_at     timestamptz,
  expires_at    timestamptz,
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  constraint coupons_percent_max check (kind <> 'percent' or value <= 100)
);

create table if not exists public.coupon_redemptions (
  id          integer generated always as identity primary key,
  coupon_id   integer not null references public.coupons(id) on delete restrict,
  user_id     uuid not null references auth.users(id) on delete cascade,
  order_id    integer not null unique references public.orders(id) on delete cascade,
  discount    integer not null check (discount >= 0),
  created_at  timestamptz not null default now()
);
-- one use per customer per coupon
create unique index if not exists coupon_redemptions_user_coupon on public.coupon_redemptions(coupon_id, user_id);

create table if not exists public.driver_locations (
  order_id    integer primary key references public.orders(id) on delete cascade,
  livreur_id  uuid not null references auth.users(id) on delete cascade,
  lat         double precision not null check (lat between -90 and 90),
  lng         double precision not null check (lng between -180 and 180),
  updated_at  timestamptz not null default now()
);

alter table public.coupons enable row level security;
alter table public.coupon_redemptions enable row level security;
alter table public.driver_locations enable row level security;
