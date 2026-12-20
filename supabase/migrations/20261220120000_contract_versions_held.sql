-- HELD — do not apply on production until owner approval + verified backup.
-- Immutable contract / annex versions with human approval and audit trail.

create table if not exists public.contract_versions_held (
  id uuid primary key default gen_random_uuid(),
  lease_id uuid not null references public.leases(id) on delete restrict,
  version_number int not null,
  source text not null check (source in ('lease', 'annex', 'renewal', 'manual')),
  effective_from date,
  effective_until date,
  snapshot jsonb not null,
  diff_summary jsonb,
  revenue_impact jsonb,
  created_by uuid references auth.users(id),
  approved_at timestamptz,
  approved_by uuid references auth.users(id),
  supersedes_version_id uuid references public.contract_versions_held(id),
  created_at timestamptz not null default now(),
  unique (lease_id, version_number)
);

comment on table public.contract_versions_held is 'Append-only lease version history (held migration).';

alter table public.contract_versions_held enable row level security;

-- RLS policies to be defined in approval pack; deny all by default for held stub.
create policy contract_versions_held_deny_all on public.contract_versions_held
  for all using (false) with check (false);