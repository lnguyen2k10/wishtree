create table wishtree.wish_reports (
  id uuid primary key default gen_random_uuid(),
  gift_id uuid not null references wishtree.gifts(id),
  reporter_id uuid not null references wishtree.accounts(id),
  reason text not null check(reason in ('spam','abuse','private_data','other')),
  details text not null default '' check(char_length(details)<=500),
  created_at timestamptz not null default now(),
  outcome text check(outcome in ('hidden','dismissed')),
  reviewed_by uuid references wishtree.accounts(id),
  reviewed_at timestamptz,
  check ((outcome is null and reviewed_by is null and reviewed_at is null) or
         (outcome is not null and reviewed_by is not null and reviewed_at is not null)),
  unique(gift_id,reporter_id)
);
create index wish_reports_pending on wishtree.wish_reports(created_at,id) where outcome is null;
alter table wishtree.wish_reports enable row level security;
do $$
begin
  if exists(select 1 from pg_roles where rolname='wishtree_runtime') then
    grant select,insert,update on wishtree.wish_reports to wishtree_runtime;
    create policy runtime_access on wishtree.wish_reports to wishtree_runtime using (true) with check (true);
  end if;
end $$;
