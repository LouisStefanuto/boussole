-- Wrong codes entered during the race, each worth a time penalty.

alter table events add column penalty_s int not null default 30 check (penalty_s >= 0);

-- The phone creates the id: resending an error does not duplicate it.
create table punch_errors (
  id           uuid primary key default gen_random_uuid(),
  team_id      uuid not null references teams on delete cascade,
  control_id   uuid not null references controls on delete cascade, -- the one expected
  code_entered text not null,
  entered_at   timestamptz not null,
  received_at  timestamptz not null default now()
);

create index on punch_errors (team_id);

revoke all on punch_errors from anon;
grant select, insert, update, delete on punch_errors to authenticated;
alter table punch_errors enable row level security;

create policy admin_all on punch_errors for all using (is_admin()) with check (is_admin());
create policy team_read on punch_errors for select
  using (team_id in (select id from my_team()));
create policy team_insert on punch_errors for insert
  with check (exists (
    select 1 from my_team() t
      join course_controls cc on cc.course_id = t.course_id
     where t.id = punch_errors.team_id and cc.control_id = punch_errors.control_id));

alter publication supabase_realtime add table punch_errors;

-- The leaderboard ranks on the time with penalties. The columns change, so the
-- function is dropped and its grants are set again.
drop function leaderboard(uuid);

create function leaderboard(p_event uuid)
returns table (team_id uuid, team_name text, punched int, total int, duration_s double precision, errors int)
language sql stable security definer set search_path = public as $$
  select t.id, t.name,
         count(p.id)::int,
         (select count(*)::int from course_controls cc where cc.course_id = t.course_id),
         extract(epoch from
           max(p.punched_at) filter (where c.kind = 'finish')
           - min(p.punched_at) filter (where c.kind = 'start'))::double precision
           + x.errors * e.penalty_s,
         x.errors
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
   order by 5 asc nulls last, 3 desc, 2
$$;

revoke execute on function leaderboard(uuid) from public, anon;
grant execute on function leaderboard(uuid) to authenticated;
