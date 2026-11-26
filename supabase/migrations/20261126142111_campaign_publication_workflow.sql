alter table wishtree.campaigns
  add column publication_state text not null default 'legacy'
    check (publication_state in ('legacy','draft','pending','approved','scheduled','paused')),
  add column starts_at timestamptz,
  add constraint campaign_schedule_required check (publication_state <> 'scheduled' or starts_at is not null);
alter table wishtree.campaigns alter column publication_state set default 'draft';

create table wishtree.campaign_review_events (
  id bigint generated always as identity primary key,
  campaign_slug text not null references wishtree.campaigns(tree_slug),
  actor uuid not null references wishtree.accounts(id),
  action text not null check (action in ('submit','approve','reject','schedule','pause')),
  occurred_at timestamptz not null default now()
);
create index campaign_review_events_campaign on wishtree.campaign_review_events(campaign_slug,id desc);
alter table wishtree.campaign_review_events enable row level security;
-- The deployment role may already exist on upgraded environments.
do $$
begin
  if exists(select 1 from pg_roles where rolname='wishtree_runtime') then
    grant select,insert on wishtree.campaign_review_events to wishtree_runtime;
    grant usage,select on sequence wishtree.campaign_review_events_id_seq to wishtree_runtime;
    create policy runtime_access on wishtree.campaign_review_events to wishtree_runtime using (true) with check (true);
  end if;
end $$;
