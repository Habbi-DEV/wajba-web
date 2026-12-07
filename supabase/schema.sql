-- =============================================================================
-- WAJBA — Supabase database schema
-- -----------------------------------------------------------------------------
-- Initializes a NEW Supabase project for the WAJBA marketplace.
-- Source of truth: api/*.js (service-role queries), src/lib/types.ts,
-- src/contexts/*, src/pages/* (Realtime subscriptions), api/upload.js (Storage).
--
-- Architecture notes (from the existing code):
--   * All application reads/writes go through Vercel API routes using the
--     SERVICE ROLE client (api/db-client.js). The service role bypasses RLS, so
--     business rules (price recomputation, status flow, commissions) live in the
--     API. The RLS policies below protect any DIRECT access made with the public
--     anon key (browser, future Expo app) and are defence in depth.
--   * The browser uses the anon key only for Auth and Realtime subscriptions on
--     `notifications` (user_id) and `orders` (id / livreur_id). Realtime honours
--     RLS, so those SELECT policies are required for live updates.
--   * Roles: profiles.role ∈ {customer, livreur, admin}. "Livreur" = restaurant
--     manager; ownership is tracked in restaurant_permissions.
--
-- Idempotent where practical (IF NOT EXISTS / DROP ... IF EXISTS / ON CONFLICT).
-- Run in the Supabase SQL editor as the `postgres` role.
-- =============================================================================


-- =============================================================================
-- 1. EXTENSIONS
-- =============================================================================
create extension if not exists pgcrypto with schema extensions;   -- gen_random_uuid()


-- =============================================================================
-- 2. ENUM TYPES (values copied verbatim from the code)
-- =============================================================================
do $$ begin
  create type public.user_role as enum ('customer', 'livreur', 'admin');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.account_status as enum ('active', 'pending', 'suspended');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.account_plan as enum ('free', 'premium', 'pro');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.restaurant_status as enum ('pending', 'approved', 'rejected');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.moderation_status as enum ('pending', 'approved', 'rejected');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.order_status as enum
    ('pending', 'accepted', 'preparing', 'ready', 'picked_up', 'on_the_way', 'delivered', 'rejected', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.subscription_status as enum ('pending', 'active', 'cancelled', 'expired');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.commission_status as enum ('due', 'paid');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.complaint_status as enum ('open', 'resolved');
exception when duplicate_object then null; end $$;


-- =============================================================================
-- 3. TABLES (parents first)
-- =============================================================================

-- 3.1 Reference data -----------------------------------------------------------
create table if not exists public.wilayas (
  id       integer primary key check (id between 1 and 58),
  name_fr  text    not null,
  name_ar  text    not null,
  lat      double precision not null check (lat between -90 and 90),
  lng      double precision not null check (lng between -180 and 180)
);

create table if not exists public.communes (
  id        serial  primary key,
  wilaya_id integer not null references public.wilayas(id) on delete cascade,
  name      text    not null,
  unique (wilaya_id, name)
);

create table if not exists public.categories (
  id      serial  primary key,
  slug    text    not null unique check (slug ~ '^[a-z0-9-]+$'),
  name_en text    not null,
  name_fr text    not null,
  name_ar text    not null,
  icon    text,
  sort    integer not null default 0 check (sort between 0 and 999),
  active  boolean not null default true
);

create table if not exists public.banners (
  id        serial  primary key,
  title     text    not null,
  subtitle  text,
  image_url text    not null,
  link      text    not null default '/search' check (link like '/%'),   -- internal paths only (api/admin.js)
  sort      integer not null default 0 check (sort between 0 and 999),
  active    boolean not null default true
);

-- Singleton row id = 1 (api/_lib.js getSettings)
create table if not exists public.platform_settings (
  id                            integer primary key default 1 check (id = 1),
  commission_pct                numeric not null default 10   check (commission_pct between 0 and 50),
  pro_commission_pct            numeric not null default 6    check (pro_commission_pct between 0 and 50),
  subscription_price            integer not null default 2500 check (subscription_price between 0 and 100000),
  featured_fee                  integer not null default 1000 check (featured_fee between 0 and 100000),
  sponsored_fee                 integer not null default 5000 check (sponsored_fee between 0 and 100000),
  premium_price                 integer not null default 490  check (premium_price between 0 and 100000),
  premium_delivery_discount_pct integer not null default 50   check (premium_delivery_discount_pct between 0 and 100),
  max_pending_orders            integer not null default 3    check (max_pending_orders between 1 and 20),
  auto_approve_offers           boolean not null default true,
  maintenance                   boolean not null default false,
  support_phone                 text,
  support_email                 text,
  updated_at                    timestamptz not null default now()
);

-- 3.2 Users --------------------------------------------------------------------
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text,
  full_name  text,
  phone      text check (phone is null or phone ~ '^0[567][0-9]{8}$'),   -- normPhone/validPhone in api/_lib.js
  role       public.user_role      not null default 'customer',
  status     public.account_status not null default 'active',
  plan       public.account_plan   not null default 'free',
  language   text default 'fr' check (language in ('en', 'fr', 'ar')),
  avatar_url text,                                                       -- reserved, not read by current code
  created_at timestamptz not null default now()
);

-- 3.3 Restaurants --------------------------------------------------------------
create table if not exists public.restaurants (
  id                 serial primary key,
  owner_id           uuid references public.profiles(id) on delete set null,
  name               text not null,
  description        text,
  logo_url           text,
  cover_url          text,
  phone              text,
  wilaya_id          integer references public.wilayas(id) on delete restrict,
  commune            text,
  address            text,
  lat                double precision check (lat is null or lat between 18 and 38),   -- Algeria bounds (api/livreur.js)
  lng                double precision check (lng is null or lng between -9 and 12),
  delivery_radius_km integer not null default 10 check (delivery_radius_km between 1 and 100),
  rc_number          text,
  opening_hours      text,
  status             public.restaurant_status not null default 'pending',
  active             boolean not null default true,
  sponsored          boolean not null default false,
  rating             numeric not null default 0 check (rating between 0 and 5),
  rating_count       integer not null default 0 check (rating_count >= 0),
  admin_note         text,
  created_at         timestamptz not null default now()
);

create table if not exists public.restaurant_permissions (
  id            serial primary key,
  restaurant_id integer not null references public.restaurants(id) on delete cascade,
  user_id       uuid    not null references public.profiles(id)    on delete cascade,
  role          text    not null default 'owner',
  created_at    timestamptz not null default now(),
  unique (restaurant_id, user_id)
);

create table if not exists public.delivery_zones (
  id            serial  primary key,
  restaurant_id integer not null references public.restaurants(id) on delete cascade,
  wilaya_id     integer not null references public.wilayas(id)     on delete cascade,
  extra_fee     integer not null default 0 check (extra_fee between 0 and 5000),
  unique (restaurant_id, wilaya_id)
);

create table if not exists public.products (
  id            serial  primary key,
  restaurant_id integer not null references public.restaurants(id) on delete cascade,
  name          text    not null,
  description   text,
  price         integer not null check (price between 10 and 100000),
  category_id   integer references public.categories(id) on delete set null,
  available     boolean not null default true
);

-- 3.4 Offers -------------------------------------------------------------------
create table if not exists public.offers (
  id               serial  primary key,
  restaurant_id    integer not null references public.restaurants(id) on delete cascade,
  category_id      integer references public.categories(id) on delete set null,
  product_id       integer references public.products(id)   on delete set null,
  title            text    not null,
  description      text,
  image_url        text,
  original_price   integer not null check (original_price between 0 and 100000),
  offer_price      integer not null check (offer_price between 0 and 100000),
  discount_pct     integer not null default 0 check (discount_pct between 0 and 100),   -- recomputed by trigger
  delivery_fee     integer not null default 0  check (delivery_fee between 0 and 5000),
  prep_minutes     integer not null default 20 check (prep_minutes between 1 and 240),
  max_qty          integer not null default 5  check (max_qty between 1 and 50),
  stock            integer not null default 0  check (stock >= 0),                      -- protects optimistic stock reservation
  starts_at        timestamptz,
  ends_at          timestamptz,
  active           boolean not null default true,
  moderation       public.moderation_status not null default 'approved',
  featured         boolean not null default false,
  featured_request boolean not null default false,
  extras           jsonb   not null default '[]'::jsonb check (jsonb_typeof(extras) = 'array'),
  views            integer not null default 0 check (views >= 0),
  orders_count     integer not null default 0 check (orders_count >= 0),
  created_at       timestamptz not null default now(),
  constraint offers_price_le_original check (offer_price <= original_price),
  constraint offers_dates_order       check (starts_at is null or ends_at is null or ends_at > starts_at)
);

create table if not exists public.offer_images (
  id       serial  primary key,
  offer_id integer not null references public.offers(id) on delete cascade,
  url      text    not null,
  sort     integer not null default 0
);

-- 3.5 Orders -------------------------------------------------------------------
create table if not exists public.orders (
  id                serial primary key,
  code              text   not null unique,
  customer_id       uuid    references public.profiles(id)    on delete set null,
  restaurant_id     integer references public.restaurants(id) on delete set null,
  livreur_id        uuid    references public.profiles(id)    on delete set null,
  status            public.order_status not null default 'pending',
  customer_name     text,
  phone             text,
  wilaya_id         integer references public.wilayas(id) on delete restrict,
  commune           text,
  address           text,
  lat               double precision,
  lng               double precision,
  notes             text,
  subtotal          integer not null check (subtotal >= 0),
  delivery_fee      integer not null default 0 check (delivery_fee >= 0),
  delivery_discount integer not null default 0 check (delivery_discount >= 0),
  commission        integer not null default 0 check (commission >= 0),
  commission_rate   numeric not null default 0 check (commission_rate between 0 and 100),
  livreur_earnings  integer not null default 0,
  total             integer not null check (total >= 0),
  savings           integer not null default 0 check (savings >= 0),
  payment_method    text    not null default 'cod' check (payment_method in ('cod')),
  reject_reason     text,
  status_history    jsonb   not null default '[]'::jsonb check (jsonb_typeof(status_history) = 'array'),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  coupon_discount   integer not null default 0 check (coupon_discount >= 0),
  constraint orders_total_consistent check (total = subtotal - coupon_discount + delivery_fee)
);

create table if not exists public.order_items (
  id             serial  primary key,
  order_id       integer not null references public.orders(id) on delete cascade,
  offer_id       integer references public.offers(id) on delete set null,
  title          text    not null,
  image_url      text,
  unit_price     integer not null check (unit_price >= 0),
  original_price integer,
  quantity       integer not null check (quantity between 1 and 50),
  extras         jsonb   not null default '[]'::jsonb check (jsonb_typeof(extras) = 'array'),
  line_total     integer not null check (line_total >= 0),
  constraint order_items_line_total check (line_total = unit_price * quantity)
);

-- 3.6 Customer data ------------------------------------------------------------
create table if not exists public.addresses (
  id        serial primary key,
  user_id   uuid   not null references public.profiles(id) on delete cascade,
  label     text,
  wilaya_id integer references public.wilayas(id) on delete restrict,
  commune   text,
  address   text,
  lat       double precision,
  lng       double precision
);

create table if not exists public.favorites (
  id         serial  primary key,
  user_id    uuid    not null references public.profiles(id) on delete cascade,
  offer_id   integer not null references public.offers(id)   on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, offer_id)
);

create table if not exists public.notifications (
  id         serial primary key,
  user_id    uuid   not null references public.profiles(id) on delete cascade,
  title      text   not null,
  body       text,
  link       text,
  read       boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.reviews (
  id            serial  primary key,
  user_id       uuid    references public.profiles(id)    on delete set null,
  restaurant_id integer not null references public.restaurants(id) on delete cascade,
  order_id      integer unique references public.orders(id) on delete set null,   -- one review per order
  rating        integer not null check (rating between 1 and 5),
  comment       text,
  created_at    timestamptz not null default now()
);

create table if not exists public.complaints (
  id         serial primary key,
  user_id    uuid    references public.profiles(id) on delete cascade,
  order_id   integer references public.orders(id)   on delete set null,
  subject    text    not null,
  message    text    not null,
  status     public.complaint_status not null default 'open',
  response   text,
  created_at timestamptz not null default now()
);

-- 3.7 Monetization -------------------------------------------------------------
create table if not exists public.commissions (
  id            serial primary key,
  order_id      integer unique references public.orders(id) on delete set null,   -- one commission per delivered order
  livreur_id    uuid    references public.profiles(id)    on delete set null,
  restaurant_id integer references public.restaurants(id) on delete set null,
  amount        integer not null check (amount >= 0),
  rate          numeric check (rate is null or rate between 0 and 100),
  status        public.commission_status not null default 'due',
  paid_at       timestamptz,
  created_at    timestamptz not null default now()
);

create table if not exists public.subscriptions (
  id         serial primary key,
  user_id    uuid   not null references public.profiles(id) on delete cascade,
  plan       text   not null check (plan in ('pro')),
  price      integer not null check (price >= 0),
  status     public.subscription_status not null default 'pending',
  starts_at  timestamptz,
  ends_at    timestamptz,
  created_at timestamptz not null default now()
);



-- ---- Added after the initial import (live DB): coupons, live driver tracking, push tokens ----
-- Accessed only by the API with the service-role key: RLS enabled, deliberately NO policies.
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


create table if not exists public.push_tokens (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  token      text not null unique,
  platform   text not null default 'unknown' check (platform in ('ios','android','web','unknown')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on public.push_tokens(user_id);
alter table public.coupons            enable row level security;
alter table public.coupon_redemptions enable row level security;
alter table public.driver_locations   enable row level security;
alter table public.push_tokens        enable row level security;

-- Upgrade path for databases created from the earlier version of this file.
alter table public.orders add column if not exists coupon_discount integer not null default 0 check (coupon_discount >= 0);
alter table public.orders drop constraint if exists orders_total_consistent;
alter table public.orders add constraint orders_total_consistent check (total = subtotal - coupon_discount + delivery_fee);

-- =============================================================================
-- 4. INDEXES (match the filters / orderings used in api/*.js)
-- =============================================================================
create index if not exists communes_wilaya_idx             on public.communes (wilaya_id);
create index if not exists categories_sort_idx             on public.categories (sort) where active;
create index if not exists banners_sort_idx                on public.banners (sort) where active;
create index if not exists profiles_role_idx               on public.profiles (role, created_at desc);
create index if not exists restaurants_owner_idx           on public.restaurants (owner_id);
create index if not exists restaurants_listing_idx         on public.restaurants (status, active);
create index if not exists restaurants_wilaya_idx          on public.restaurants (wilaya_id);
create index if not exists restaurant_permissions_user_idx on public.restaurant_permissions (user_id);
create index if not exists delivery_zones_wilaya_idx       on public.delivery_zones (wilaya_id);
create index if not exists products_restaurant_idx         on public.products (restaurant_id);
create index if not exists products_category_idx           on public.products (category_id);
create index if not exists offers_restaurant_idx           on public.offers (restaurant_id);
create index if not exists offers_category_idx             on public.offers (category_id);
create index if not exists offers_product_idx              on public.offers (product_id);
create index if not exists offers_live_idx                 on public.offers (moderation, active);
create index if not exists offers_created_idx              on public.offers (created_at desc);
create index if not exists offer_images_offer_idx          on public.offer_images (offer_id, sort);
create index if not exists orders_customer_idx             on public.orders (customer_id, created_at desc);
create index if not exists orders_customer_status_idx      on public.orders (customer_id, status);
create index if not exists orders_restaurant_idx           on public.orders (restaurant_id, created_at desc);
create index if not exists orders_livreur_idx              on public.orders (livreur_id);
create index if not exists orders_status_idx               on public.orders (status, created_at desc);
create index if not exists orders_wilaya_idx               on public.orders (wilaya_id);
create index if not exists order_items_order_idx           on public.order_items (order_id);
create index if not exists order_items_offer_idx           on public.order_items (offer_id);
create index if not exists addresses_user_idx              on public.addresses (user_id);
create index if not exists addresses_wilaya_idx            on public.addresses (wilaya_id);
create index if not exists favorites_offer_idx             on public.favorites (offer_id);
create index if not exists notifications_user_idx          on public.notifications (user_id, created_at desc);
create index if not exists reviews_restaurant_idx          on public.reviews (restaurant_id, created_at desc);
create index if not exists reviews_user_idx                on public.reviews (user_id);
create index if not exists complaints_user_idx             on public.complaints (user_id, created_at desc);
create index if not exists complaints_order_idx            on public.complaints (order_id);
create index if not exists commissions_livreur_idx         on public.commissions (livreur_id);
create index if not exists commissions_restaurant_idx      on public.commissions (restaurant_id);
create index if not exists commissions_created_idx         on public.commissions (created_at desc);
create index if not exists subscriptions_user_idx          on public.subscriptions (user_id, status);


-- =============================================================================
-- 5. HELPER FUNCTIONS (SECURITY DEFINER, used by RLS — avoid policy recursion)
-- =============================================================================

-- True when the current request is trusted backend code (service role / owner).
create or replace function public.is_privileged()
returns boolean language sql stable
set search_path = public
as $$
  select coalesce(auth.jwt() ->> 'role', '') = 'service_role'
      or current_user in ('postgres', 'service_role', 'supabase_admin');
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and status = 'active'
  );
$$;

-- Active livreur (requireActive() in api/livreur.js)
create or replace function public.is_active_livreur()
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'livreur' and status = 'active'
  );
$$;

-- Livreur is authorized to manage restaurant (restaurant_permissions, api/livreur.js assertRestaurant)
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
      and p.status <> 'suspended'
  );
$$;

-- Restaurant is publicly visible (approved + listed)
create or replace function public.restaurant_is_public(rid integer)
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.restaurants where id = rid and status = 'approved' and active);
$$;

-- Caller is a party (customer or managing livreur) of an order
create or replace function public.can_view_order(oid integer)
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.orders o
    where o.id = oid
      and (o.customer_id = auth.uid()
           or o.livreur_id = auth.uid()
           or public.can_manage_restaurant(o.restaurant_id))
  );
$$;

revoke all on function public.is_admin()                    from public;
revoke all on function public.is_active_livreur()           from public;
revoke all on function public.can_manage_restaurant(integer) from public;
revoke all on function public.restaurant_is_public(integer)  from public;
revoke all on function public.can_view_order(integer)        from public;
grant execute on function public.is_privileged()              to anon, authenticated, service_role;
grant execute on function public.is_admin()                   to anon, authenticated, service_role;
grant execute on function public.is_active_livreur()          to anon, authenticated, service_role;
grant execute on function public.can_manage_restaurant(integer) to anon, authenticated, service_role;
grant execute on function public.restaurant_is_public(integer)  to anon, authenticated, service_role;
grant execute on function public.can_view_order(integer)        to anon, authenticated, service_role;


-- =============================================================================
-- 6. TRIGGERS
-- =============================================================================

-- 6.1 updated_at -----------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists orders_set_updated_at on public.orders;
create trigger orders_set_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

drop trigger if exists platform_settings_set_updated_at on public.platform_settings;
create trigger platform_settings_set_updated_at before update on public.platform_settings
  for each row execute function public.set_updated_at();

-- 6.2 Profile creation on sign-up --------------------------------------------------
-- Mirrors getAuth() in api/_lib.js: role from user_metadata ('livreur' → status
-- 'pending', otherwise customer/active). 'admin' can NEVER be self-assigned.
-- The API keeps its own fallback insert; it already handles the duplicate case.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer
set search_path = public
as $$
declare
  meta   jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_role public.user_role := case when meta ->> 'role' = 'livreur' then 'livreur'::public.user_role
                                  else 'customer'::public.user_role end;
  v_phone text := regexp_replace(
                    regexp_replace(coalesce(meta ->> 'phone', ''), '[\s.()-]', '', 'g'),
                    '^(\+213|00213)', '0');
begin
  insert into public.profiles (id, email, full_name, phone, role, status, plan, language)
  values (
    new.id,
    new.email,
    left(regexp_replace(coalesce(meta ->> 'full_name', meta ->> 'name', split_part(coalesce(new.email, 'user'), '@', 1)), '[<>]', '', 'g'), 80),
    case when v_phone ~ '^0[567][0-9]{8}$' then v_phone else null end,
    v_role,
    case when v_role = 'livreur' then 'pending'::public.account_status else 'active'::public.account_status end,
    'free',
    'fr'
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- 6.3 Protect privileged profile fields --------------------------------------------
-- Users may edit full_name / phone / language (PUT /api/me?r=profile) but never
-- their own role, status, plan or email. Admins / service role may.
create or replace function public.guard_profile_update()
returns trigger language plpgsql
set search_path = public
as $$
begin
  if public.is_privileged() or public.is_admin() then
    return new;
  end if;
  if new.role is distinct from old.role
     or new.status is distinct from old.status
     or new.plan is distinct from old.plan
     or new.email is distinct from old.email
     or new.id is distinct from old.id
     or new.created_at is distinct from old.created_at then
    raise exception 'Not allowed to change role, status, plan or email';
  end if;
  return new;
end $$;

drop trigger if exists profiles_guard_update on public.profiles;
create trigger profiles_guard_update before update on public.profiles
  for each row execute function public.guard_profile_update();

-- 6.4 Server-side discount computation (same formula as discountPct() in api/_lib.js)
create or replace function public.compute_offer_discount()
returns trigger language plpgsql as $$
begin
  new.discount_pct := case when new.original_price > 0
    then greatest(0, round(((new.original_price - new.offer_price) * 100.0) / new.original_price))::integer
    else 0 end;
  return new;
end $$;

drop trigger if exists offers_compute_discount on public.offers;
create trigger offers_compute_discount before insert or update of original_price, offer_price on public.offers
  for each row execute function public.compute_offer_discount();

-- 6.5 Livreurs cannot self-approve / self-feature restaurants and offers ----------
create or replace function public.guard_restaurant_write()
returns trigger language plpgsql
set search_path = public
as $$
begin
  if public.is_privileged() or public.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'pending';
    new.sponsored := false;
    new.rating := 0;
    new.rating_count := 0;
    new.admin_note := null;
    new.owner_id := auth.uid();
  else
    new.sponsored    := old.sponsored;
    new.rating       := old.rating;
    new.rating_count := old.rating_count;
    new.admin_note   := old.admin_note;
    new.owner_id     := old.owner_id;
    -- Status can only fall back to 'pending' (re-review), never be self-approved.
    if new.status is distinct from old.status and new.status <> 'pending' then
      new.status := old.status;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists restaurants_guard_write on public.restaurants;
create trigger restaurants_guard_write before insert or update on public.restaurants
  for each row execute function public.guard_restaurant_write();

create or replace function public.guard_offer_write()
returns trigger language plpgsql
set search_path = public
as $$
declare
  auto_ok boolean;
begin
  if public.is_privileged() or public.is_admin() then
    return new;
  end if;
  select auto_approve_offers into auto_ok from public.platform_settings where id = 1;
  if tg_op = 'INSERT' then
    new.moderation   := case when coalesce(auto_ok, false) then 'approved'::public.moderation_status
                             else 'pending'::public.moderation_status end;
    new.featured     := false;
    new.views        := 0;
    new.orders_count := 0;
  else
    new.featured     := old.featured;
    new.views        := old.views;
    new.orders_count := old.orders_count;
    if new.moderation is distinct from old.moderation and new.moderation <> 'pending' then
      new.moderation := old.moderation;
    end if;
    if new.restaurant_id is distinct from old.restaurant_id
       and not public.can_manage_restaurant(new.restaurant_id) then
      raise exception 'Not authorized for target restaurant';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists offers_guard_write on public.offers;
create trigger offers_guard_write before insert or update on public.offers
  for each row execute function public.guard_offer_write();

-- 6.6 Order integrity for non-privileged updates ---------------------------------
-- Mirrors api/livreur.js (strict FLOW, pending → rejected) and api/me.js
-- (customer: pending → cancelled). Money fields are immutable outside the API.
create or replace function public.guard_order_update()
returns trigger language plpgsql
set search_path = public
as $$
declare
  flow text[] := array['pending','accepted','preparing','ready','picked_up','on_the_way','delivered'];
  i int;
begin
  if public.is_privileged() or public.is_admin() then
    return new;
  end if;

  if (new.code, new.customer_id, new.restaurant_id, new.livreur_id, new.customer_name, new.phone,
      new.wilaya_id, new.commune, new.address, new.lat, new.lng, new.notes,
      new.subtotal, new.delivery_fee, new.delivery_discount, new.commission, new.commission_rate,
      new.livreur_earnings, new.total, new.savings, new.payment_method, new.created_at)
     is distinct from
     (old.code, old.customer_id, old.restaurant_id, old.livreur_id, old.customer_name, old.phone,
      old.wilaya_id, old.commune, old.address, old.lat, old.lng, old.notes,
      old.subtotal, old.delivery_fee, old.delivery_discount, old.commission, old.commission_rate,
      old.livreur_earnings, old.total, old.savings, old.payment_method, old.created_at) then
    raise exception 'Order details and amounts cannot be modified';
  end if;

  if new.status is distinct from old.status then
    if old.customer_id = auth.uid() and old.status = 'pending' and new.status = 'cancelled' then
      return new;
    end if;
    if public.can_manage_restaurant(old.restaurant_id) then
      if old.status = 'pending' and new.status = 'rejected' then
        return new;
      end if;
      i := array_position(flow, old.status::text);
      if i is not null and i < array_length(flow, 1) and flow[i + 1] = new.status::text then
        return new;
      end if;
    end if;
    raise exception 'Invalid order status transition % -> %', old.status, new.status;
  end if;
  return new;
end $$;

drop trigger if exists orders_guard_update on public.orders;
create trigger orders_guard_update before update on public.orders
  for each row execute function public.guard_order_update();


-- =============================================================================
-- 7. ROW LEVEL SECURITY
-- =============================================================================
-- Service role (API routes) bypasses RLS. Policies below govern anon-key access.
-- No policy = no access. Writes of financially sensitive rows (orders creation,
-- order_items, commissions, subscriptions activation, notifications) are
-- reserved to the server, which recomputes prices from the database.

alter table public.wilayas                enable row level security;
alter table public.communes               enable row level security;
alter table public.categories             enable row level security;
alter table public.banners                enable row level security;
alter table public.platform_settings      enable row level security;
alter table public.profiles               enable row level security;
alter table public.restaurants            enable row level security;
alter table public.restaurant_permissions enable row level security;
alter table public.delivery_zones         enable row level security;
alter table public.products               enable row level security;
alter table public.offers                 enable row level security;
alter table public.offer_images           enable row level security;
alter table public.orders                 enable row level security;
alter table public.order_items            enable row level security;
alter table public.addresses              enable row level security;
alter table public.favorites              enable row level security;
alter table public.notifications          enable row level security;
alter table public.reviews                enable row level security;
alter table public.complaints             enable row level security;
alter table public.commissions            enable row level security;
alter table public.subscriptions          enable row level security;

-- Remove any pre-existing policies on application tables (clean, deterministic state)
do $$
declare r record;
begin
  for r in
    select schemaname, tablename, policyname from pg_policies
    where schemaname = 'public' and tablename in (
      'wilayas','communes','categories','banners','platform_settings','profiles','restaurants',
      'restaurant_permissions','delivery_zones','products','offers','offer_images','orders',
      'order_items','addresses','favorites','notifications','reviews','complaints','commissions','subscriptions')
  loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

-- 7.1 Reference data: public read, admin write -----------------------------------
create policy wilayas_public_read  on public.wilayas  for select to anon, authenticated using (true);
create policy wilayas_admin_write  on public.wilayas  for all    to authenticated using (public.is_admin()) with check (public.is_admin());

create policy communes_public_read on public.communes for select to anon, authenticated using (true);
create policy communes_admin_write on public.communes for all    to authenticated using (public.is_admin()) with check (public.is_admin());

create policy categories_public_read on public.categories for select to anon, authenticated using (active or public.is_admin());
create policy categories_admin_write on public.categories for all    to authenticated using (public.is_admin()) with check (public.is_admin());

create policy banners_public_read on public.banners for select to anon, authenticated using (active or public.is_admin());
create policy banners_admin_write on public.banners for all    to authenticated using (public.is_admin()) with check (public.is_admin());

-- Settings contain only public business rules (exposed by /api/public?r=meta).
create policy settings_public_read  on public.platform_settings for select to anon, authenticated using (true);
create policy settings_admin_update on public.platform_settings for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- 7.2 Profiles --------------------------------------------------------------------
create policy profiles_self_read    on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());
create policy profiles_self_insert  on public.profiles for insert to authenticated
  with check (id = auth.uid() and role in ('customer', 'livreur') and plan = 'free'
              and status = case when role = 'livreur' then 'pending'::public.account_status else 'active'::public.account_status end);
create policy profiles_self_update  on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());   -- privileged columns guarded by trigger 6.3
create policy profiles_admin_delete on public.profiles for delete to authenticated using (public.is_admin());

-- 7.3 Restaurants -----------------------------------------------------------------
create policy restaurants_public_read on public.restaurants for select to anon, authenticated
  using ((status = 'approved' and active) or public.can_manage_restaurant(id) or public.is_admin());
create policy restaurants_livreur_insert on public.restaurants for insert to authenticated
  with check (public.is_active_livreur() and owner_id = auth.uid() and status = 'pending');
create policy restaurants_owner_update on public.restaurants for update to authenticated
  using (public.can_manage_restaurant(id) or public.is_admin())
  with check (public.can_manage_restaurant(id) or public.is_admin());
create policy restaurants_owner_delete on public.restaurants for delete to authenticated
  using (public.can_manage_restaurant(id) or public.is_admin());

create policy permissions_read on public.restaurant_permissions for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
-- A livreur may only grant itself 'owner' on a restaurant it just created (api/livreur.js POST).
create policy permissions_owner_insert on public.restaurant_permissions for insert to authenticated
  with check (
    public.is_admin()
    or (user_id = auth.uid() and role = 'owner' and public.is_active_livreur()
        and exists (select 1 from public.restaurants r where r.id = restaurant_id and r.owner_id = auth.uid()))
  );
create policy permissions_admin_modify on public.restaurant_permissions for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy permissions_admin_delete on public.restaurant_permissions for delete to authenticated using (public.is_admin());

create policy zones_public_read on public.delivery_zones for select to anon, authenticated
  using (public.restaurant_is_public(restaurant_id) or public.can_manage_restaurant(restaurant_id) or public.is_admin());
create policy zones_owner_write on public.delivery_zones for all to authenticated
  using (public.can_manage_restaurant(restaurant_id) or public.is_admin())
  with check (public.can_manage_restaurant(restaurant_id) or public.is_admin());

create policy products_public_read on public.products for select to anon, authenticated
  using ((available and public.restaurant_is_public(restaurant_id)) or public.can_manage_restaurant(restaurant_id) or public.is_admin());
create policy products_owner_insert on public.products for insert to authenticated
  with check ((public.is_active_livreur() and public.can_manage_restaurant(restaurant_id)) or public.is_admin());
create policy products_owner_update on public.products for update to authenticated
  using (public.can_manage_restaurant(restaurant_id) or public.is_admin())
  with check ((public.is_active_livreur() and public.can_manage_restaurant(restaurant_id)) or public.is_admin());
create policy products_owner_delete on public.products for delete to authenticated
  using (public.can_manage_restaurant(restaurant_id) or public.is_admin());

-- 7.4 Offers ----------------------------------------------------------------------
create policy offers_public_read on public.offers for select to anon, authenticated
  using ((moderation = 'approved' and public.restaurant_is_public(restaurant_id))
         or public.can_manage_restaurant(restaurant_id) or public.is_admin());
create policy offers_owner_insert on public.offers for insert to authenticated
  with check ((public.is_active_livreur() and public.can_manage_restaurant(restaurant_id)) or public.is_admin());
create policy offers_owner_update on public.offers for update to authenticated
  using (public.can_manage_restaurant(restaurant_id) or public.is_admin())
  with check (public.can_manage_restaurant(restaurant_id) or public.is_admin());   -- moderation/featured guarded by trigger 6.5
create policy offers_owner_delete on public.offers for delete to authenticated
  using (public.can_manage_restaurant(restaurant_id) or public.is_admin());

create policy offer_images_read on public.offer_images for select to anon, authenticated
  using (exists (select 1 from public.offers o where o.id = offer_id
                 and ((o.moderation = 'approved' and public.restaurant_is_public(o.restaurant_id))
                      or public.can_manage_restaurant(o.restaurant_id) or public.is_admin())));
create policy offer_images_owner_write on public.offer_images for all to authenticated
  using (exists (select 1 from public.offers o where o.id = offer_id and (public.can_manage_restaurant(o.restaurant_id) or public.is_admin())))
  with check (exists (select 1 from public.offers o where o.id = offer_id and (public.can_manage_restaurant(o.restaurant_id) or public.is_admin())));

-- 7.5 Orders (creation is server-only: POST /api/me?r=orders recomputes prices) --
create policy orders_party_read on public.orders for select to authenticated
  using (customer_id = auth.uid() or livreur_id = auth.uid()
         or public.can_manage_restaurant(restaurant_id) or public.is_admin());
create policy orders_party_update on public.orders for update to authenticated
  using (customer_id = auth.uid() or public.can_manage_restaurant(restaurant_id) or public.is_admin())
  with check (customer_id = auth.uid() or public.can_manage_restaurant(restaurant_id) or public.is_admin());   -- transitions guarded by trigger 6.6
create policy orders_admin_delete on public.orders for delete to authenticated using (public.is_admin());

create policy order_items_party_read on public.order_items for select to authenticated
  using (public.can_view_order(order_id) or public.is_admin());
create policy order_items_admin_write on public.order_items for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 7.6 Customer private data -------------------------------------------------------
create policy addresses_own on public.addresses for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy addresses_admin_read on public.addresses for select to authenticated using (public.is_admin());

create policy favorites_own on public.favorites for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Notifications are created by the server; users read and mark their own as read.
create policy notifications_own_read   on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_own_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_own_delete on public.notifications for delete to authenticated using (user_id = auth.uid());
create policy notifications_admin_all  on public.notifications for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Reviews: public read; one per own delivered order (api/me.js r=review).
create policy reviews_public_read on public.reviews for select to anon, authenticated using (true);
create policy reviews_own_insert on public.reviews for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.orders o
                where o.id = order_id and o.customer_id = auth.uid()
                  and o.status = 'delivered' and o.restaurant_id = reviews.restaurant_id)
  );
create policy reviews_admin_modify on public.reviews for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy reviews_admin_delete on public.reviews for delete to authenticated using (public.is_admin());

create policy complaints_own_read on public.complaints for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy complaints_own_insert on public.complaints for insert to authenticated
  with check (user_id = auth.uid() and status = 'open' and response is null
              and (order_id is null or exists (select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid())));
create policy complaints_admin_update on public.complaints for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy complaints_admin_delete on public.complaints for delete to authenticated using (public.is_admin());

-- 7.7 Financial data --------------------------------------------------------------
create policy commissions_read on public.commissions for select to authenticated
  using (livreur_id = auth.uid() or public.is_admin());
create policy commissions_admin_write on public.commissions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy subscriptions_read on public.subscriptions for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
-- Livreur may only REQUEST a pending Pro subscription; activation is admin-only.
create policy subscriptions_request on public.subscriptions for insert to authenticated
  with check (user_id = auth.uid() and public.is_active_livreur() and status = 'pending'
              and starts_at is null and ends_at is null
              and price = (select subscription_price from public.platform_settings where id = 1));
create policy subscriptions_admin_update on public.subscriptions for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy subscriptions_admin_delete on public.subscriptions for delete to authenticated using (public.is_admin());


-- =============================================================================
-- 8. TABLE PRIVILEGES
-- =============================================================================
-- Anonymous visitors only need to read the public catalogue.
revoke all on public.profiles, public.restaurant_permissions, public.orders, public.order_items,
              public.addresses, public.favorites, public.notifications, public.complaints,
              public.commissions, public.subscriptions
  from anon;
grant select on public.wilayas, public.communes, public.categories, public.banners, public.platform_settings,
                public.restaurants, public.delivery_zones, public.products, public.offers, public.offer_images,
                public.reviews
  to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;   -- narrowed by RLS
grant usage, select on all sequences in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
-- Service-only tables: no direct client access (live DB: anon/authenticated have no DML here).
revoke all on public.coupons, public.coupon_redemptions, public.driver_locations, public.push_tokens from anon, authenticated;
-- Make future tables usable by the API (the missing default privileges caused
-- "permission denied for table push_tokens" on the live DB).
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;


-- =============================================================================
-- 9. REALTIME (src/components/NotificationBell.tsx, src/pages/customer/OrderTrack.tsx,
--               src/pages/livreur/LivreurLayout.tsx)
-- =============================================================================
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders') then
      alter publication supabase_realtime add table public.orders;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
      alter publication supabase_realtime add table public.notifications;
    end if;
  end if;
end $$;


-- =============================================================================
-- 10. STORAGE — bucket `media` (api/upload.js)
-- =============================================================================
-- Upload path: `${user.id}/${Date.now()}-${random}.{jpg|png|webp}`, max 3 MB,
-- JPEG/PNG/WebP only, served via getPublicUrl() → bucket must be public.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists media_public_read  on storage.objects;
drop policy if exists media_owner_insert on storage.objects;
drop policy if exists media_owner_update on storage.objects;
drop policy if exists media_owner_delete on storage.objects;

-- Public bucket: objects are readable by anyone (logos, covers, food photos).
create policy media_public_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'media');

-- Only active livreurs / admins (requireRole(['livreur','admin']) in api/upload.js),
-- only inside their own `<auth.uid()>/` folder, only allowed image extensions.
create policy media_owner_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = auth.uid()::text
    and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp')
    and (public.is_active_livreur() or public.is_admin())
  );

create policy media_owner_update on storage.objects for update to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text
              and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp'));

create policy media_owner_delete on storage.objects for delete to authenticated
  using (bucket_id = 'media' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));


-- =============================================================================
-- 11. REQUIRED BOOTSTRAP ROW
-- =============================================================================
-- api/_lib.js getSettings() calls .eq('id', 1).single() and fails without it.
insert into public.platform_settings (id) values (1) on conflict (id) do nothing;

-- First admin: there is no self-service path to 'admin' (by design). After the
-- admin signs up, promote them manually, e.g.:
--   update public.profiles set role = 'admin', status = 'active' where email = 'admin@example.com';

-- =============================================================================
-- KNOWN CODE / SCHEMA NOTES (no application code was changed)
-- -----------------------------------------------------------------------------
-- * The API uses the service-role key, so RLS/guard triggers never block it; API
--   validation remains the primary business-rule layer.
-- * api/upload.js uploads with the service role (storage policies above apply
--   only to direct client uploads, using the same `<uid>/` folder convention).
-- * restaurants.rc_number / phone are visible to anon for approved restaurants
--   because RLS is row-level; the public API never selects rc_number. Column-
--   level hiding would require a view, which the current code does not use.
-- * profiles.avatar_url is now used by the customer app (PUT /api/me?r=profile).
-- * Synced with the live project axjflrcpdnljuhenodei on 2026-12-07 (tables, constraints,
--   policies, functions, triggers, bucket). Seed data (wilayas, communes, categories) is NOT included.
-- * RLS policies are reproduced from the live catalog; they have NOT been behaviour-tested.
-- * Enum-typed columns are returned as strings by PostgREST, so the TypeScript
--   string-union types in src/lib/types.ts remain compatible.
-- =============================================================================
