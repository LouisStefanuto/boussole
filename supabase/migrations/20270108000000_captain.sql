-- Every teammate can have the map on their phone; only the captain's records
-- the race. `teams.device_user_id` stays the captain's phone, and the other
-- phones are listed as followers.

alter table teams add column captain text not null default '' check (length(captain) <= 40);

create table team_followers (
  team_id uuid not null references teams on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  primary key (team_id, user_id)
);

revoke all on team_followers from anon;
grant select, insert, update, delete on team_followers to authenticated;
alter table team_followers enable row level security;
create policy admin_all on team_followers for all using (is_admin()) with check (is_admin());

-- The teams this phone can read, as captain or follower. Writing asks for the
-- captain's phone on top of it.
create or replace function my_team() returns setof teams
language sql stable security definer set search_path = public as $$
  select * from teams t
   where t.device_user_id = auth.uid()
      or exists (select 1 from team_followers f where f.team_id = t.id and f.user_id = auth.uid())
$$;

drop policy team_read on teams;
create policy team_read on teams for select
  using (id in (select id from my_team()));

drop policy team_insert on punches;
create policy team_insert on punches for insert
  with check (exists (
    select 1 from my_team() t
      join course_controls cc on cc.course_id = t.course_id
     where t.id = punches.team_id and t.device_user_id = auth.uid()
       and cc.control_id = punches.control_id));

drop policy team_insert on punch_errors;
create policy team_insert on punch_errors for insert
  with check (exists (
    select 1 from my_team() t
      join course_controls cc on cc.course_id = t.course_id
     where t.id = punch_errors.team_id and t.device_user_id = auth.uid()
       and cc.control_id = punch_errors.control_id));

drop policy team_insert on positions;
create policy team_insert on positions for insert
  with check (team_id in (select id from my_team() where device_user_id = auth.uid()));

-- The captain is named with the teammates. Installed apps that have not updated
-- yet do not send a name.
drop function create_team(text, text, text[]);

create function create_team(p_invite text, p_name text, p_members text[], p_captain text default '')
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
  insert into teams (event_id, name, captain, members, join_code, device_user_id)
  values (v_event, trim(p_name), trim(coalesce(p_captain, '')), coalesce(p_members, '{}'),
          upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
          auth.uid())
  returning * into v_team;
  return v_team;
end $$;

-- Join a team on another phone: as its captain, which takes the role from the
-- previous phone, or as a follower. Installed apps that have not updated yet
-- only know how to take over, hence the default.
drop function join_team(text, text);

create function join_team(p_invite text, p_join_code text, p_captain boolean default true)
returns teams
language plpgsql security definer set search_path = public as $$
declare
  v_team teams;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select * into v_team from teams
   where join_code = upper(trim(p_join_code))
     and event_id = (select id from events where invite_code = upper(trim(p_invite)))
     for update;
  if v_team.id is null then raise exception 'unknown team code for this race'; end if;

  if p_captain then
    -- The previous captain keeps the map.
    if v_team.device_user_id <> auth.uid() then
      insert into team_followers values (v_team.id, v_team.device_user_id) on conflict do nothing;
    end if;
    delete from team_followers where team_id = v_team.id and user_id = auth.uid();
    update teams set device_user_id = auth.uid() where id = v_team.id returning * into v_team;
  elsif v_team.device_user_id is distinct from auth.uid() then
    -- The captain's own phone stays the captain's.
    insert into team_followers values (v_team.id, auth.uid()) on conflict do nothing;
  end if;
  return v_team;
end $$;

revoke execute on function create_team(text, text, text[], text), join_team(text, text, boolean)
  from public, anon;
grant execute on function create_team(text, text, text[], text), join_team(text, text, boolean)
  to authenticated;
