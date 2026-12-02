-- Push notification device tokens (Expo). Additive migration: one new table.
-- Written/read only by the API with the service-role key; clients never touch it
-- directly, so RLS is enabled with no policies (deny by default for anon/authenticated).
create table if not exists public.push_tokens (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  token      text not null unique,
  platform   text not null default 'unknown' check (platform in ('ios','android','web','unknown')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on public.push_tokens(user_id);
alter table public.push_tokens enable row level security;
