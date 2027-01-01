-- Lets the live tab fetch only what arrived since its last load. The capture
-- time cannot do that: a phone that was offline sends old positions late.
alter table positions add column received_at timestamptz not null default now();

create index on positions (team_id, received_at);
