-- PREP ONLY — do not apply to production (ynpdtbgmbunntckqmcaf) without explicit approval.
-- Atomic lease renewal + scheduled activation for future start dates.

-- activate leases whose start_date has arrived (replaces client-only is_active:false drafts)
-- See supabase/migrations/20261209103000_lease_renewal_activation.sql for canonical implementation.
create or replace function public.activate_due_scheduled_leases()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := current_date;
  v_rec record;
  activated_count integer := 0;
begin
  for v_rec in
    select l.id, l.renewal_of_lease_id, l.unit_id
    from public.leases l
    where l.is_active = false
      and l.start_date <= v_today
      and l.end_date >= v_today
    order by l.start_date
    for update skip locked
  loop
    if v_rec.unit_id is not null and exists (
      select 1 from public.leases o
      where o.unit_id = v_rec.unit_id
        and o.is_active = true
        and o.id <> v_rec.id
        and (v_rec.renewal_of_lease_id is null or o.id <> v_rec.renewal_of_lease_id)
    ) then
      continue;
    end if;
    update public.leases set is_active = true, updated_at = now() where id = v_rec.id;
    if v_rec.renewal_of_lease_id is not null then
      update public.leases set is_active = false, updated_at = now()
      where id = v_rec.renewal_of_lease_id and is_active = true;
    end if;
    activated_count := activated_count + 1;
  end loop;
  return activated_count;
end;
$$;

-- Atomically insert renewal row and optionally close previous (single transaction)
create or replace function public.renew_lease_atomic(
  p_previous_lease_id uuid,
  p_start_date date,
  p_end_date date,
  p_monthly_rent numeric,
  p_close_previous boolean default true,
  p_include_vat boolean default null,
  p_vat_rate numeric default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev leases%rowtype;
  v_new_id uuid;
  v_today date := current_date;
begin
  select * into v_prev from leases where id = p_previous_lease_id for update;
  if not found then
    raise exception 'previous lease not found';
  end if;

  if p_end_date < p_start_date then
    raise exception 'invalid date range';
  end if;

  if p_start_date > v_today then
    p_close_previous := false;
  end if;

  insert into leases (
    manager_id, property_id, unit_id, tenant_id,
    start_date, end_date, monthly_rent, include_vat, vat_rate, is_active, renewal_of_lease_id
  )
  values (
    v_prev.manager_id, v_prev.property_id, v_prev.unit_id, v_prev.tenant_id,
    p_start_date, p_end_date, p_monthly_rent,
    coalesce(p_include_vat, v_prev.include_vat),
    case when coalesce(p_include_vat, v_prev.include_vat) then coalesce(p_vat_rate, v_prev.vat_rate) else null end,
    p_start_date <= v_today,
    p_previous_lease_id
  )
  returning id into v_new_id;

  if p_close_previous then
    update leases set is_active = false, updated_at = now() where id = p_previous_lease_id;
  end if;

  return v_new_id;
end;
$$;

comment on function public.renew_lease_atomic is 'PREP: atomic renewal; requires RLS policies and renewal_of_lease_id before prod deploy';
