alter table wishtree.gifts add column if not exists hidden_at timestamptz;
create table if not exists wishtree.audit_log (
  id bigint generated always as identity primary key,
  actor uuid not null references wishtree.accounts(id),
  gift_id uuid not null references wishtree.gifts(id),
  action text not null check (action='hide_wish'),
  occurred_at timestamptz not null default now()
);
alter table wishtree.audit_log enable row level security;
