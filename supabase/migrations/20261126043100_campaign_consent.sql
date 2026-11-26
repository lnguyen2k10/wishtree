create table if not exists wishtree.campaign_contacts (
  gift_id uuid primary key references wishtree.gifts(id),
  campaign_slug text not null references wishtree.campaigns(tree_slug),
  email text,
  consent_version text not null default 'campaign-contact-v1',
  consented_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index if not exists campaign_contacts_active_idx on wishtree.campaign_contacts(campaign_slug,gift_id) where revoked_at is null;
alter table wishtree.campaign_contacts enable row level security;
