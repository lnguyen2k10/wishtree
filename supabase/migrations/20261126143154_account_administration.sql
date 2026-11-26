alter table wishtree.accounts add column suspended_at timestamptz;

create or replace view wishtree.active_sessions with (security_invoker=true) as
  select s.token_hash,s.account_id
  from wishtree.sessions s join wishtree.accounts a
    on a.id=s.account_id and a.password_version=s.password_version
  where s.expires_at>now() and a.suspended_at is null;

create table wishtree.account_admin_events (
  id bigint generated always as identity primary key,
  actor uuid not null references wishtree.accounts(id),
  account_id uuid not null references wishtree.accounts(id),
  action text not null check (action in ('suspend','restore')),
  occurred_at timestamptz not null default now()
);
create index account_admin_events_account on wishtree.account_admin_events(account_id,id desc);
alter table wishtree.account_admin_events enable row level security;

do $$
begin
  if exists(select 1 from pg_roles where rolname='wishtree_runtime') then
    grant select,insert on wishtree.account_admin_events to wishtree_runtime;
    grant usage,select on sequence wishtree.account_admin_events_id_seq to wishtree_runtime;
    create policy runtime_access on wishtree.account_admin_events to wishtree_runtime using (true) with check (true);
  end if;
end $$;

create table wishtree.privacy_requests (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references wishtree.accounts(id),
  kind text not null check(kind in ('access','correction','deletion')),
  details text not null check(char_length(details) between 1 and 500),
  created_at timestamptz not null default now(),
  handled_at timestamptz,
  handled_by uuid references wishtree.accounts(id),
  response text check(char_length(response) between 1 and 500),
  check ((handled_at is null and handled_by is null and response is null)
      or (handled_at is not null and handled_by is not null and response is not null))
);
create unique index privacy_requests_one_pending_kind on wishtree.privacy_requests(account_id,kind) where handled_at is null;
create index privacy_requests_account on wishtree.privacy_requests(account_id,created_at desc);
alter table wishtree.privacy_requests enable row level security;
do $$
begin
  if exists(select 1 from pg_roles where rolname='wishtree_runtime') then
    grant select,insert,update on wishtree.privacy_requests to wishtree_runtime;
    create policy runtime_access on wishtree.privacy_requests to wishtree_runtime using (true) with check (true);
  end if;
end $$;
