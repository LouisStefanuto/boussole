-- The registration link has to say why it cannot be used, so the race is found
-- whatever its status, drafts included. `race_name` stays for the installed
-- apps that have not updated yet.
create function race_info(p_invite text)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', id, 'name', name, 'status', status) from events
   where invite_code = upper(trim(p_invite))
$$;

revoke execute on function race_info(text) from public, anon;
grant execute on function race_info(text) to authenticated;
