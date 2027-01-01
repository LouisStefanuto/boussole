-- Inscription en deux temps : le code de la course, puis l'équipe.

-- Nom de la course, pour vérifier le code avant de créer ou rejoindre une équipe.
create function race_name(p_invite text)
returns text
language sql stable security definer set search_path = public as $$
  select name from events
   where invite_code = upper(trim(p_invite)) and status <> 'draft'
$$;

-- Reprendre une équipe de la course sur un autre téléphone
drop function join_team(text);

create function join_team(p_invite text, p_join_code text)
returns teams
language plpgsql security definer set search_path = public as $$
declare
  v_team teams;
begin
  if auth.uid() is null then raise exception 'non authentifié'; end if;
  update teams set device_user_id = auth.uid()
   where join_code = upper(trim(p_join_code))
     and event_id = (select id from events where invite_code = upper(trim(p_invite)))
  returning * into v_team;
  if v_team.id is null then raise exception 'code d''équipe inconnu pour cette course'; end if;
  return v_team;
end $$;

revoke execute on function race_name(text), join_team(text, text) from public, anon;
grant execute on function race_name(text), join_team(text, text) to authenticated;
