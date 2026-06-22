-- n8n deployment: per-user encrypted connections + deployment mapping.
-- Run via the Supabase SQL editor (or `supabase db push`) on EACH project in use.

create table if not exists public.n8n_connections (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references auth.users (id) on delete cascade,
  name               text not null,
  base_url           text not null,
  api_key_ciphertext text not null,
  api_key_iv         text not null,
  api_key_tag        text not null,
  status             text not null default 'unverified',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create table if not exists public.deployments (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  connection_id   uuid not null references public.n8n_connections (id) on delete cascade,
  n8n_workflow_id text not null,
  name            text not null,
  active          boolean not null default false,
  deployed_at     timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists n8n_connections_user_idx on public.n8n_connections (user_id);
create index if not exists deployments_user_deployed_idx on public.deployments (user_id, deployed_at desc);
create index if not exists deployments_connection_idx on public.deployments (connection_id);

alter table public.n8n_connections enable row level security;
alter table public.deployments enable row level security;

drop policy if exists n8n_connections_own on public.n8n_connections;
create policy n8n_connections_own on public.n8n_connections
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists deployments_select_own on public.deployments;
create policy deployments_select_own on public.deployments
  for select using (user_id = auth.uid());

drop policy if exists deployments_modify_own on public.deployments;
create policy deployments_modify_own on public.deployments
  for all using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.n8n_connections c
      where c.id = deployments.connection_id and c.user_id = auth.uid()
    )
  );
