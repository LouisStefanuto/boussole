-- Error messages in English. The earlier migrations are already applied on
-- deployed databases, so the functions are replaced here. Grants are kept.

create or replace function forbid_change_while_running() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_row    jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  v_status text;
begin
  if tg_table_name = 'course_controls' then
    select e.status into v_status from courses c join events e on e.id = c.event_id
     where c.id = (v_row->>'course_id')::uuid;
  elsif tg_table_name = 'control_secrets' then
    select e.status into v_status from controls c join events e on e.id = c.event_id
     where c.id = (v_row->>'control_id')::uuid;
  else
    select status into v_status from events where id = (v_row->>'event_id')::uuid;
  end if;
  if v_status = 'running' then
    raise exception 'race in progress: changes are not allowed';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create or replace function create_team(p_invite text, p_name text, p_members text[])
returns teams
language plpgsql security definer set search_path = public as $$
declare
  v_event uuid;
  v_team  teams;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select id into v_event from events
   where invite_code = upper(trim(p_invite)) and status in ('open', 'running');
  if v_event is null then raise exception 'registration closed or unknown code'; end if;
  if exists (select 1 from teams where event_id = v_event and lower(name) = lower(trim(p_name))) then
    raise exception 'this team name is already taken';
  end if;
  insert into teams (event_id, name, members, join_code, device_user_id)
  values (v_event, trim(p_name), coalesce(p_members, '{}'),
          upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
          auth.uid())
  returning * into v_team;
  return v_team;
end $$;

create or replace function join_team(p_invite text, p_join_code text)
returns teams
language plpgsql security definer set search_path = public as $$
declare
  v_team teams;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  update teams set device_user_id = auth.uid()
   where join_code = upper(trim(p_join_code))
     and event_id = (select id from events where invite_code = upper(trim(p_invite)))
  returning * into v_team;
  if v_team.id is null then raise exception 'unknown team code for this race'; end if;
  return v_team;
end $$;
