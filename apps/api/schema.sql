-- The server stores two logs per case and can read neither of them. Every query runs as
-- redress_api with app.device set to the device that signed the request.

-- public keys. whoever pairs a device compares its id, which is a hash of them
create table cards (
  device_id text primary key,
  signing text not null,
  sealing text not null
);

create table cases (
  id text primary key,
  change_count int not null default 0
);

create table members (
  case_id text not null references cases on delete cascade,
  device_id text not null,
  -- the entry that removed the device. it may still read up to there, to learn that it was removed
  removed_at int,
  primary key (case_id, device_id)
);
create index on members (device_id);

create table entries (
  case_id text not null references cases on delete cascade,
  position int not null,
  text text not null,
  signature text not null,
  primary key (case_id, position)
);

create table changes (
  case_id text not null references cases on delete cascade,
  position int not null,
  hash text not null,
  text text not null,
  signature text not null,
  primary key (case_id, position),
  unique (case_id, hash)
);

-- these run as their owner, because a policy on members can't look at members itself
create function is_member(id text) returns boolean
  language sql stable security definer set search_path = public, pg_temp
  return exists (
    select from members
    where case_id = id and device_id = current_setting('app.device') and removed_at is null
  );

create function has_members(id text) returns boolean
  language sql stable security definer set search_path = public, pg_temp
  return exists (select from members where case_id = id);

alter table cards enable row level security;
alter table cases enable row level security;
alter table members enable row level security;
alter table entries enable row level security;
alter table changes enable row level security;

create policy read on cards for select using (true);
create policy add on cards for insert with check (device_id = current_setting('app.device'));

create policy read on cases for select using (is_member(id));
create policy start on cases for insert with check (true);
create policy change on cases for update using (is_member(id));

create policy read on members for select
  using (device_id = current_setting('app.device') or is_member(case_id));
create policy add on members for insert with check (
  is_member(case_id)
  or (device_id = current_setting('app.device') and not has_members(case_id))
);
create policy remove on members for update using (is_member(case_id)) with check (true);

create policy read on entries for select using (
  exists (
    select from members m
    where m.case_id = entries.case_id
      and m.device_id = current_setting('app.device')
      and (m.removed_at is null or entries.position <= m.removed_at)
  )
);
create policy add on entries for insert with check (is_member(case_id));

create policy read on changes for select using (is_member(case_id));
create policy add on changes for insert with check (is_member(case_id));

do $$
begin
  if not exists (select from pg_roles where rolname = 'redress_api') then
    create role redress_api;
  end if;
  execute format('grant redress_api to %I', current_user);
end
$$;
grant usage on schema public to redress_api;
grant select, insert, update on cases, members to redress_api;
grant select, insert on cards, entries, changes to redress_api;
