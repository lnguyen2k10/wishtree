alter table wishtree.trees add column if not exists kind text not null default 'personal'
  check (kind in ('personal','campaign'));
alter table wishtree.trees drop constraint if exists trees_owner_id_key;
create unique index if not exists personal_tree_owner on wishtree.trees(owner_id)
  where kind='personal' and owner_id is not null;
create index if not exists campaign_tree_owner on wishtree.trees(owner_id)
  where kind='campaign';

create table if not exists wishtree.campaigns (
  tree_slug text primary key references wishtree.trees(slug),
  return_wish text not null check (char_length(return_wish) between 1 and 300),
  created_at timestamptz not null default now()
);
create table if not exists wishtree.return_claims (
  original_gift uuid primary key references wishtree.gifts(id),
  token_hash text not null,
  claimed_at timestamptz,
  claimed_by uuid references wishtree.accounts(id)
);
alter table wishtree.campaigns enable row level security;
alter table wishtree.return_claims enable row level security;
