-- Atomic registration: serializes capacity checks per event and prevents duplicate rows.
-- This uses the existing events(id, capacity, status) and
-- registrations(id, event_id, user_id) columns.
alter table public.events
  add column if not exists category text,
  add column if not exists description text,
  add column if not exists event_date date,
  add column if not exists deadline date,
  add column if not exists start_time time,
  add column if not exists end_time time,
  add column if not exists location text,
  add column if not exists banner_url text;

create unique index if not exists registrations_event_user_unique
  on public.registrations (event_id, user_id);

create or replace function public.register_for_event(p_user_id uuid, p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.events%rowtype;
  v_registration public.registrations%rowtype;
  v_count bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_event_id::text, 0));
  select * into v_event from public.events where id = p_event_id for update;
  if not found then return jsonb_build_object('code', 'missing', 'error', 'Event not found'); end if;
  if v_event.status is not null and v_event.status not in ('open', 'active') then
    return jsonb_build_object('code', 'closed', 'error', 'Event is not open for registration');
  end if;
  if v_event.deadline is not null and v_event.deadline < current_date then
    return jsonb_build_object('code', 'closed', 'error', 'The registration deadline has passed');
  end if;
  if exists (select 1 from public.registrations where event_id = p_event_id and user_id = p_user_id) then
    return jsonb_build_object('code', 'duplicate', 'error', 'Already registered');
  end if;
  select count(*) into v_count from public.registrations where event_id = p_event_id;
  if v_event.capacity is not null and v_count >= v_event.capacity then
    return jsonb_build_object('code', 'full', 'error', 'Event is full');
  end if;
  insert into public.registrations (user_id, event_id)
  values (p_user_id, p_event_id) returning * into v_registration;
  return to_jsonb(v_registration);
end;
$$;
grant execute on function public.register_for_event(uuid, uuid) to anon, authenticated;

notify pgrst, 'reload schema';
