create table if not exists wishtree.accounts (
  id uuid primary key default gen_random_uuid(),
  username text unique not null check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null check (char_length(display_name) between 1 and 60),
  password_hash text not null,
  password_version uuid not null default gen_random_uuid()
);
alter table wishtree.trees add column if not exists owner_id uuid unique references wishtree.accounts(id);
create table if not exists wishtree.sessions (
  token_hash text primary key,
  account_id uuid not null references wishtree.accounts(id),
  expires_at timestamptz not null,
  password_version uuid not null
);
create index if not exists sessions_account_id on wishtree.sessions(account_id);
create table if not exists wishtree.recovery_codes (
  code_hash text primary key,
  account_id uuid not null references wishtree.accounts(id)
);
alter table wishtree.accounts enable row level security;
alter table wishtree.sessions enable row level security;
alter table wishtree.recovery_codes enable row level security;
