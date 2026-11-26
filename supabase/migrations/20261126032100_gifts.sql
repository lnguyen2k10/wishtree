create schema if not exists wishtree;
revoke all on schema wishtree from public;

create table if not exists wishtree.trees (
  slug text primary key check (slug ~ '^[a-z0-9_-]{1,70}$'),
  title text not null,
  opens_at timestamptz not null
);

create table if not exists wishtree.gifts (
  id uuid primary key default gen_random_uuid(),
  tree_slug text not null references wishtree.trees(slug),
  request_id uuid not null,
  guest_hash text not null,
  sender text not null check (char_length(sender) between 1 and 60),
  wish text not null check (char_length(wish) between 1 and 300),
  style smallint not null check (style between 0 and 2),
  created_at timestamptz not null default now(),
  unique (tree_slug, request_id)
);

alter table wishtree.trees enable row level security;
alter table wishtree.gifts enable row level security;

insert into wishtree.trees (slug, title, opens_at)
values ('giang-sinh', 'Cây Giáng sinh cộng đồng', '2026-12-24 20:00:00+07')
on conflict do nothing;
