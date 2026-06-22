-- Service connections: per-user encrypted credentials for third-party services,
-- plus the user's own OAuth app credentials (bring-your-own-app).
-- Run via the Supabase SQL editor (or `supabase db push`) on EACH project in use.

create table if not exists public.oauth_app_configs (
  id                       uuid primary key default gen_random_uuid(),
  user_id                  uuid not null references auth.users (id) on delete cascade,
  provider                 text not null,
  client_id                text not null,
  client_secret_ciphertext text not null,
  client_secret_iv         text not null,
  client_secret_tag        text not null,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  unique (user_id, provider)
);

create table if not exists public.service_connections (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users (id) on delete cascade,
  service           text not null,
  kind              text not null,
  secret_ciphertext text not null,
  secret_iv         text not null,
  secret_tag        text not null,
  meta              jsonb not null default '{}'::jsonb,
  status            text not null default 'connected',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (user_id, service)
);

create index if not exists oauth_app_configs_user_idx on public.oauth_app_configs (user_id);
create index if not exists service_connections_user_idx on public.service_connections (user_id);

alter table public.oauth_app_configs enable row level security;
alter table public.service_connections enable row level security;

drop policy if exists oauth_app_configs_own on public.oauth_app_configs;
create policy oauth_app_configs_own on public.oauth_app_configs
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists service_connections_own on public.service_connections;
create policy service_connections_own on public.service_connections
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
