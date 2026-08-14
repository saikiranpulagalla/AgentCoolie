-- Durable idempotency ledger for provider side effects.

create extension if not exists pgcrypto;

create table if not exists public.external_operations (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  tool text not null check (tool in ('gmail', 'whatsapp')),
  operation_id text not null check (char_length(operation_id) between 8 and 128),
  payload_hash text not null check (payload_hash ~ '^[a-f0-9]{64}$'),
  status text not null default 'pending'
    check (status in ('pending', 'succeeded', 'failed', 'unknown')),
  provider_id text,
  result jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, tool, operation_id)
);

create index if not exists external_operations_user_created_idx
  on public.external_operations (user_id, created_at desc);

create or replace function public.external_operations_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

drop trigger if exists external_operations_set_updated_at on public.external_operations;
create trigger external_operations_set_updated_at
  before update on public.external_operations
  for each row execute function public.external_operations_touch_updated_at();

alter table public.external_operations enable row level security;
revoke all on table public.external_operations from anon;
revoke all on table public.external_operations from authenticated;
grant select, insert, update, delete on table public.external_operations to service_role;
