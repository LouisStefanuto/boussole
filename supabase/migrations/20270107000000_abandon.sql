-- A team can give up during the race.
alter table teams add column abandoned_at timestamptz;

-- Teams cannot update their row: this is the only thing they may change. The
-- phone gives the time, as it may only reach the network much later.
create function abandon_team(p_team uuid, p_at timestamptz)
returns void
language plpgsql security definer set search_path = public as $$
begin
  update teams set abandoned_at = coalesce(abandoned_at, p_at)
   where id = p_team and device_user_id = auth.uid();
  if not found then raise exception 'unknown team'; end if;
end $$;

revoke execute on function abandon_team(uuid, timestamptz) from public, anon;
grant execute on function abandon_team(uuid, timestamptz) to authenticated;

-- The leaderboard says who gave up, and lists them last. A new column changes
-- the return type, so the function is recreated.
drop function leaderboard(uuid);

create function leaderboard(p_event uuid)
returns table (team_id uuid, team_name text, punched int, total int, duration_s double precision, errors int, abandoned boolean)
language sql stable security definer set search_path = public as $$
  select t.id, t.name,
         count(p.id)::int,
         (select count(*)::int from course_controls cc where cc.course_id = t.course_id),
         extract(epoch from
           max(p.punched_at) filter (where c.kind = 'finish')
           - min(p.punched_at) filter (where c.kind = 'start'))::double precision
           + x.errors * e.penalty_s,
         x.errors,
         t.abandoned_at is not null and count(*) filter (where c.kind = 'finish') = 0
    from teams t
    join events e on e.id = t.event_id
    cross join lateral (select count(*)::int as errors from punch_errors pe where pe.team_id = t.id) x
    left join punches p on p.team_id = t.id
    left join controls c on c.id = p.control_id
   where t.event_id = p_event
     and (is_admin() or exists (
           select 1 from events ev join my_team() m on m.event_id = ev.id
            where ev.id = p_event and ev.status = 'finished'))
   group by t.id, e.penalty_s, x.errors
   order by 7, 5 asc nulls last, 3 desc, 2
$$;

revoke execute on function leaderboard(uuid) from public, anon;
grant execute on function leaderboard(uuid) to authenticated;
