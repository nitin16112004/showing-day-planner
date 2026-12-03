begin;

create table public.weather_cache (
  city_id text primary key check (city_id in ('toronto', 'brampton', 'mississauga', 'vaughan', 'oakville', 'milton')),
  forecast_data jsonb not null check (jsonb_typeof(forecast_data) = 'object'),
  fetched_at timestamptz not null,
  expires_at timestamptz not null,
  check (expires_at = fetched_at + interval '1 hour')
);

create table public.showings (
  id uuid primary key default gen_random_uuid(),
  city_id text not null check (city_id in ('toronto', 'brampton', 'mississauga', 'vaughan', 'oakville', 'milton')),
  property_address text not null check (char_length(btrim(property_address)) between 2 and 180 and property_address !~ '[[:cntrl:]]'),
  agent_name text not null check (char_length(btrim(agent_name)) between 2 and 80 and agent_name !~ '[[:cntrl:]]'),
  showing_date date not null,
  slot_start time not null,
  slot_end time not null,
  booked_score integer not null check (booked_score between 0 and 100),
  booked_forecast jsonb not null,
  created_at timestamptz not null default now(),
  check (slot_start in ('10:00', '12:00', '14:00', '16:00') and slot_end = slot_start + interval '2 hours'),
  check (
    jsonb_typeof(booked_forecast) = 'object' and
    booked_forecast ->> 'freshness' is not distinct from 'fresh' and
    booked_forecast #>> '{forecast,score}' is not distinct from booked_score::text
  )
);

create index showings_chronological on public.showings (showing_date, slot_start, created_at, id);
create index showings_created_at on public.showings (created_at);

alter table public.weather_cache enable row level security;
alter table public.showings enable row level security;
revoke all on public.weather_cache, public.showings from public, anon, authenticated, service_role;
grant select on public.weather_cache, public.showings to service_role;

-- Server-only write that prevents an older fetch from winning a cross-instance race.
create function public.write_showing_weather_cache(
  p_city_id text, p_forecast jsonb, p_fetched_at timestamptz
) returns void
language sql security definer set search_path = ''
as $$
  insert into public.weather_cache as stored (city_id, forecast_data, fetched_at, expires_at)
  values (p_city_id, p_forecast, p_fetched_at, p_fetched_at + interval '1 hour')
  on conflict (city_id) do update
    set forecast_data = excluded.forecast_data, fetched_at = excluded.fetched_at, expires_at = excluded.expires_at
    where stored.fetched_at < excluded.fetched_at;
$$;

-- Idempotency, expiry and the shared-demo quota are enforced atomically across instances.
create function public.save_planned_showing(
  p_id uuid,
  p_city_id text,
  p_property_address text,
  p_agent_name text,
  p_showing_date date,
  p_slot_start time,
  p_booked_score integer,
  p_booked_forecast jsonb
) returns table (outcome text, showing jsonb)
language plpgsql security definer set search_path = ''
as $$
declare
  stored public.showings;
  current_time_instant timestamptz;
  today_in_toronto date;
begin
  perform pg_catalog.pg_advisory_xact_lock(510841, 1);

  select * into stored from public.showings where id = p_id;
  if found then
    return query select 'existing'::text, to_jsonb(stored);
    return;
  end if;

  current_time_instant := clock_timestamp();
  today_in_toronto := (current_time_instant at time zone 'America/Toronto')::date;
  if p_showing_date > today_in_toronto + 6 or
     (p_showing_date + p_slot_start) at time zone 'America/Toronto' <= current_time_instant then
    return query select 'expired'::text, null::jsonb;
    return;
  end if;

  if (select count(*) from public.showings
      where created_at >= (today_in_toronto::timestamp at time zone 'America/Toronto')) >= 120 then
    return query select 'quota'::text, null::jsonb;
    return;
  end if;

  insert into public.showings (
    id, city_id, property_address, agent_name, showing_date, slot_start, slot_end,
    booked_score, booked_forecast, created_at
  ) values (
    p_id, p_city_id, p_property_address, p_agent_name, p_showing_date, p_slot_start,
    p_slot_start + interval '2 hours', p_booked_score, p_booked_forecast, current_time_instant
  ) returning * into stored;

  return query select 'created'::text, to_jsonb(stored);
end;
$$;

revoke all on function public.write_showing_weather_cache(text, jsonb, timestamptz) from public, anon, authenticated, service_role;
revoke all on function public.save_planned_showing(uuid, text, text, text, date, time, integer, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.write_showing_weather_cache(text, jsonb, timestamptz) to service_role;
grant execute on function public.save_planned_showing(uuid, text, text, text, date, time, integer, jsonb) to service_role;

commit;
