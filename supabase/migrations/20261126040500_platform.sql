alter table wishtree.trees add column if not exists theme text not null default 'christmas'
  check (theme in ('christmas','tet'));
alter table wishtree.trees drop constraint if exists trees_kind_check;
alter table wishtree.trees add constraint trees_kind_check check (kind in ('personal','campaign','guest'));

alter table wishtree.campaigns add column if not exists brand_name text not null default '';
alter table wishtree.campaigns add column if not exists brand_color text not null default '#e9c580'
  check (brand_color ~ '^#[0-9a-fA-F]{6}$');
alter table wishtree.campaigns add column if not exists logo_url text;
alter table wishtree.campaigns add column if not exists vouchers_enabled boolean not null default false;
alter table wishtree.campaigns add column if not exists participation_terms text not null default '';

create table if not exists wishtree.campaign_locations (
  id uuid primary key default gen_random_uuid(),
  campaign_slug text not null references wishtree.campaigns(tree_slug),
  label text not null check(char_length(label) between 1 and 80),
  visits bigint not null default 0,
  unique (campaign_slug,label)
);
create index if not exists campaign_locations_campaign on wishtree.campaign_locations(campaign_slug);
alter table wishtree.campaign_locations enable row level security;

alter table wishtree.gifts add column if not exists location_id uuid references wishtree.campaign_locations(id);
alter table wishtree.gifts add column if not exists opens_at timestamptz;
alter table wishtree.gifts add column if not exists opened_at timestamptz;
alter table wishtree.return_claims add column if not exists guest_tree_slug text references wishtree.trees(slug);
alter table wishtree.return_claims add column if not exists return_gift_id uuid references wishtree.gifts(id);
create unique index if not exists return_guest_tree_idx on wishtree.return_claims(guest_tree_slug);
create unique index if not exists return_gift_idx on wishtree.return_claims(return_gift_id);
create index if not exists gifts_location_idx on wishtree.gifts(location_id);
create index if not exists gifts_visible_inbox_idx on wishtree.gifts(tree_slug, created_at, id) where hidden_at is null;

create or replace view wishtree.active_sessions with (security_invoker=true) as
  select s.token_hash,s.account_id
  from wishtree.sessions s join wishtree.accounts a
    on a.id=s.account_id and a.password_version=s.password_version
  where s.expires_at>now();
revoke all on wishtree.active_sessions from public;

create table if not exists wishtree.vouchers (
  id uuid primary key default gen_random_uuid(),
  campaign_slug text not null references wishtree.campaigns(tree_slug),
  code text not null check(char_length(code) between 6 and 80),
  label text not null check(char_length(label) between 1 and 100),
  allocated_gift uuid unique references wishtree.gifts(id),
  allocated_at timestamptz,
  redeemed_at timestamptz,
  redeemed_by uuid references wishtree.accounts(id),
  unique(campaign_slug,code)
);
create index if not exists vouchers_campaign_idx on wishtree.vouchers(campaign_slug,id);
alter table wishtree.vouchers enable row level security;

insert into wishtree.trees(slug,title,opens_at,theme)
values('tet','Cây mai đón Tết',timestamptz '2027-02-06 00:00:00+07','tet') on conflict do nothing;
