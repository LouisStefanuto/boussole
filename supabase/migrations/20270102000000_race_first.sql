-- Two-step registration: the race code, then the team.

-- Race name, to check the code before creating or joining a team.
create function race_name(p_invite text)
returns text
language sql stable security definer set search_path = public as $$
  select name from events
   where invite_code = upper(trim(p_invite)) and status <> 'draft'
$$;

-- Take over a team of the race on another phone
drop function join_team(text);

create function join_team(p_invite text, p_join_code text)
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

revoke execute on function race_name(text), join_team(text, text) from public, anon;
grant execute on function race_name(text), join_team(text, text) to authenticated;
