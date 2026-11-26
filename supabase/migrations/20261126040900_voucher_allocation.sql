create table if not exists wishtree.voucher_results (
  gift_id uuid primary key references wishtree.gifts(id),
  voucher_id uuid unique references wishtree.vouchers(id),
  campaign_slug text not null references wishtree.campaigns(tree_slug),
  participant uuid not null references wishtree.accounts(id),
  created_at timestamptz not null default now(),
  unique(campaign_slug,participant)
);
alter table wishtree.voucher_results enable row level security;

create or replace function wishtree.open_voucher(p_gift uuid,p_session text)
returns table(label text,code text,redeemed boolean)
language plpgsql
security invoker
set search_path=pg_catalog,wishtree
as $$
declare
  campaign text;
  recipient uuid;
  stock uuid;
begin
  select original.tree_slug,t.owner_id into campaign,recipient
  from wishtree.gifts g
  join wishtree.return_claims r on r.return_gift_id=g.id
  join wishtree.gifts original on original.id=r.original_gift
  join wishtree.trees t on t.slug=g.tree_slug
  where g.id=p_gift and g.opened_at is not null and g.hidden_at is null and original.hidden_at is null
    and g.opens_at<=now()
    and r.claimed_by=t.owner_id
    and exists(select 1 from wishtree.active_sessions s where s.account_id=t.owner_id and s.token_hash=p_session)
  for update of g;
  if not found then return; end if;

  perform 1 from wishtree.campaigns c where c.tree_slug=campaign for no key update;
  if not exists(select 1 from wishtree.voucher_results r where r.gift_id=p_gift) then
    if exists(select 1 from wishtree.voucher_results r where r.campaign_slug=campaign and r.participant=recipient) then return; end if;
    if not exists(select 1 from wishtree.campaigns c where c.tree_slug=campaign and c.vouchers_enabled) then return; end if;
    select v.id into stock from wishtree.vouchers v where v.campaign_slug=campaign and v.allocated_gift is null
    order by v.id limit 1 for update;
    if stock is not null then
      update wishtree.vouchers v set allocated_gift=p_gift,allocated_at=now() where v.id=stock;
    end if;
    insert into wishtree.voucher_results(gift_id,voucher_id,campaign_slug,participant) values(p_gift,stock,campaign,recipient);
  end if;

  return query select v.label,v.code,v.redeemed_at is not null
    from wishtree.voucher_results r join wishtree.vouchers v on v.id=r.voucher_id where r.gift_id=p_gift;
end;
$$;
revoke all on function wishtree.open_voucher(uuid,text) from public;
