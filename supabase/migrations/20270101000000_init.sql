-- Schéma de Boussole. Une « course » est une épreuve (events), un « parcours »
-- est un ordre de bornes (courses).

create table events (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(name) between 1 and 80),
  invite_code text not null unique check (invite_code ~ '^[A-Z0-9-]{3,20}$'),
  status      text not null default 'draft'
              check (status in ('draft', 'open', 'running', 'finished')),
  contact     text not null default '',
  created_at  timestamptz not null default now()
);

create table maps (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null unique references events on delete cascade,
  image_path text not null,
  width_px   int  not null check (width_px > 0),
  height_px  int  not null check (height_px > 0),
  scale      int  not null check (scale > 0),
  georef     jsonb not null
);

create table controls (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references events on delete cascade,
  number      int  not null,
  kind        text not null default 'control'
              check (kind in ('start', 'control', 'finish')),
  x_px        real not null,
  y_px        real not null,
  description text not null default '',
  challenge   text not null default '',
  code_hash   text not null default '',
  unique (event_id, number)
);

create table control_secrets (
  control_id uuid primary key references controls on delete cascade,
  code       text not null check (code ~ '^[0-9]{4}$')
);

create table courses (
  id       uuid primary key default gen_random_uuid(),
  event_id uuid not null references events on delete cascade,
  name     text not null,
  unique (event_id, name)
);

create table course_controls (
  course_id  uuid not null references courses on delete cascade,
  position   int  not null check (position >= 0),
  control_id uuid not null references controls on delete cascade,
  primary key (course_id, position),
  unique (course_id, control_id)
);

create table teams (
  id             uuid primary key default gen_random_uuid(),
  event_id       uuid not null references events on delete cascade,
  name           text not null check (length(name) between 1 and 40),
  join_code      text not null unique,
  members        text[] not null default '{}',
  device_user_id uuid references auth.users on delete set null,
  course_id      uuid references courses on delete set null,
  created_at     timestamptz not null default now(),
  unique (event_id, name)
);

-- L'id est créé par le téléphone : renvoyer une validation ne la duplique pas.
create table punches (
  id           uuid primary key default gen_random_uuid(),
  team_id      uuid not null references teams on delete cascade,
  control_id   uuid not null references controls on delete cascade,
  code_entered text not null,
  punched_at   timestamptz not null,
  received_at  timestamptz not null default now(),
  unique (team_id, control_id)
);

create table positions (
  team_id     uuid not null references teams on delete cascade,
  recorded_at timestamptz not null,
  lat         double precision not null check (lat between -90 and 90),
  lon         double precision not null check (lon between -180 and 180),
  accuracy_m  real,
  primary key (team_id, recorded_at)
);

create table admins (
  user_id uuid primary key references auth.users on delete cascade
);

-- Empreintes des codes --------------------------------------------------

create function set_code_hash() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update controls
     set code_hash = encode(sha256(convert_to(new.control_id::text || ':' || new.code, 'UTF8')), 'hex')
   where id = new.control_id;
  return new;
end $$;

create trigger code_hash after insert or update on control_secrets
  for each row execute function set_code_hash();

-- Une course en cours ne se modifie plus (carte, bornes, parcours).
-- Pendant la suppression en cascade d'une épreuve, la ligne parente a déjà
-- disparu : rien n'est bloqué.

create function forbid_change_while_running() returns trigger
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
    raise exception 'course en cours : modification impossible';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create trigger frozen before insert or update of event_id, image_path, width_px, height_px, scale, georef or delete
  on maps for each row execute function forbid_change_while_running();
create trigger frozen before insert or update of event_id, number, kind, x_px, y_px, description, challenge or delete
  on controls for each row execute function forbid_change_while_running();
create trigger frozen before insert or update or delete
  on control_secrets for each row execute function forbid_change_while_running();
create trigger frozen before insert or update or delete
  on courses for each row execute function forbid_change_while_running();
create trigger frozen before insert or update or delete
  on course_controls for each row execute function forbid_change_while_running();

-- Droits ----------------------------------------------------------------

create function is_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from admins where user_id = auth.uid()) $$;

create function my_team() returns setof teams
language sql stable security definer set search_path = public as
$$ select * from teams where device_user_id = auth.uid() $$;

revoke all on all tables in schema public from anon;
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

alter table events          enable row level security;
alter table maps            enable row level security;
alter table controls        enable row level security;
alter table control_secrets enable row level security;
alter table courses         enable row level security;
alter table course_controls enable row level security;
alter table teams           enable row level security;
alter table punches         enable row level security;
alter table positions       enable row level security;
alter table admins          enable row level security;

create policy admin_all on events          for all using (is_admin()) with check (is_admin());
create policy admin_all on maps            for all using (is_admin()) with check (is_admin());
create policy admin_all on controls        for all using (is_admin()) with check (is_admin());
create policy admin_all on control_secrets for all using (is_admin()) with check (is_admin());
create policy admin_all on courses         for all using (is_admin()) with check (is_admin());
create policy admin_all on course_controls for all using (is_admin()) with check (is_admin());
create policy admin_all on teams           for all using (is_admin()) with check (is_admin());
create policy admin_all on punches         for all using (is_admin()) with check (is_admin());
create policy admin_all on positions       for all using (is_admin()) with check (is_admin());

create policy team_read on teams for select
  using (device_user_id = auth.uid());
create policy team_read on events for select
  using (id in (select event_id from my_team()));
create policy team_read on maps for select
  using (event_id in (select event_id from my_team()));
create policy team_read on courses for select
  using (id in (select course_id from my_team()));
create policy team_read on course_controls for select
  using (course_id in (select course_id from my_team()));
create policy team_read on controls for select
  using (id in (select control_id from course_controls
                where course_id in (select course_id from my_team())));

create policy team_read on punches for select
  using (team_id in (select id from my_team()));
create policy team_insert on punches for insert
  with check (exists (
    select 1 from my_team() t
      join course_controls cc on cc.course_id = t.course_id
     where t.id = punches.team_id and cc.control_id = punches.control_id));
create policy team_read on positions for select
  using (team_id in (select id from my_team()));
create policy team_insert on positions for insert
  with check (team_id in (select id from my_team()));

-- Inscription -----------------------------------------------------------

create function create_team(p_invite text, p_name text, p_members text[])
returns teams
language plpgsql security definer set search_path = public as $$
declare
  v_event uuid;
  v_team  teams;
begin
  if auth.uid() is null then raise exception 'non authentifié'; end if;
  select id into v_event from events
   where invite_code = upper(trim(p_invite)) and status in ('open', 'running');
  if v_event is null then raise exception 'inscriptions fermées ou code inconnu'; end if;
  if exists (select 1 from teams where event_id = v_event and lower(name) = lower(trim(p_name))) then
    raise exception 'ce nom d''équipe est déjà pris';
  end if;
  insert into teams (event_id, name, members, join_code, device_user_id)
  values (v_event, trim(p_name), coalesce(p_members, '{}'),
          upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
          auth.uid())
  returning * into v_team;
  return v_team;
end $$;

-- Reprendre une équipe sur un autre téléphone
create function join_team(p_join_code text)
returns teams
language plpgsql security definer set search_path = public as $$
declare
  v_team teams;
begin
  if auth.uid() is null then raise exception 'non authentifié'; end if;
  update teams set device_user_id = auth.uid()
   where join_code = upper(trim(p_join_code))
  returning * into v_team;
  if v_team.id is null then raise exception 'code d''équipe inconnu'; end if;
  return v_team;
end $$;

-- Classement : visible par les équipes une fois la course terminée.
create function leaderboard(p_event uuid)
returns table (team_id uuid, team_name text, punched int, total int, duration_s double precision)
language sql stable security definer set search_path = public as $$
  select t.id, t.name,
         count(p.id)::int,
         (select count(*)::int from course_controls cc where cc.course_id = t.course_id),
         extract(epoch from
           max(p.punched_at) filter (where c.kind = 'finish')
           - min(p.punched_at) filter (where c.kind = 'start'))::double precision
    from teams t
    left join punches p on p.team_id = t.id
    left join controls c on c.id = p.control_id
   where t.event_id = p_event
     and (is_admin() or exists (
           select 1 from events e join my_team() m on m.event_id = e.id
            where e.id = p_event and e.status = 'finished'))
   group by t.id
   order by 5 asc nulls last, 3 desc, 2
$$;

revoke execute on all functions in schema public from public, anon;
grant execute on function is_admin(), my_team(), create_team(text, text, text[]),
  join_team(text), leaderboard(uuid) to authenticated;

-- Carte (Storage) : bucket privé, un dossier par épreuve ----------------

insert into storage.buckets (id, name, public) values ('maps', 'maps', false)
on conflict (id) do nothing;

create policy maps_admin on storage.objects for all to authenticated
  using (bucket_id = 'maps' and public.is_admin())
  with check (bucket_id = 'maps' and public.is_admin());
create policy maps_team on storage.objects for select to authenticated
  using (bucket_id = 'maps'
         and (storage.foldername(name))[1] in (select event_id::text from public.my_team()));

-- Suivi en direct
alter publication supabase_realtime add table punches, positions, teams;
