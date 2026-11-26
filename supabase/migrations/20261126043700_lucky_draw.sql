alter table wishtree.campaigns add column if not exists reward_mode text not null default 'fixed'
  check(reward_mode in ('fixed','draw'));
alter table wishtree.campaigns add column if not exists draw_odds integer not null default 10000
  check(draw_odds between 1 and 10000);
alter table wishtree.voucher_results add column if not exists mode text not null default 'fixed'
  check(mode in ('fixed','draw'));
alter table wishtree.voucher_results add column if not exists draw_roll integer check(draw_roll between 0 and 9999);

drop function if exists wishtree.open_voucher(uuid,text);
drop function if exists wishtree.open_voucher(uuid,text,integer,boolean);
create function wishtree.open_voucher(p_gift uuid,p_session text,p_roll integer,p_draw_allowed boolean)
returns table(label text,code text,redeemed boolean,mode text)
language plpgsql
security invoker
set search_path=pg_catalog,wishtree
as $$
declare
  campaign text;
  recipient uuid;
  stock uuid;
  config record;
begin
  select original.tree_slug,t.owner_id into campaign,recipient
  from wishtree.gifts g
  join wishtree.return_claims r on r.return_gift_id=g.id
  join wishtree.gifts original on original.id=r.original_gift
  join wishtree.trees t on t.slug=g.tree_slug
  join wishtree.trees merchant on merchant.slug=original.tree_slug
  where g.id=p_gift and g.opened_at is not null and g.hidden_at is null and original.hidden_at is null
    and g.opens_at<=now() and r.claimed_by=t.owner_id and t.owner_id<>merchant.owner_id
    and exists(select 1 from wishtree.active_sessions s where s.account_id=t.owner_id and s.token_hash=p_session)
  for update of g;
  if not found then return; end if;

  select c.reward_mode,c.draw_odds,c.vouchers_enabled into config
  from wishtree.campaigns c where c.tree_slug=campaign for no key update;
  if not exists(select 1 from wishtree.voucher_results r where r.gift_id=p_gift) then
    if not config.vouchers_enabled then return; end if;
    if exists(select 1 from wishtree.voucher_results r where r.campaign_slug=campaign and r.participant=recipient)
    then return; end if;
    if config.reward_mode='draw' and (p_draw_allowed is distinct from true or p_roll is null or p_roll not between 0 and 9999) then return; end if;

    if config.reward_mode='fixed' or p_roll<config.draw_odds then
      select v.id into stock from wishtree.vouchers v where v.campaign_slug=campaign and v.allocated_gift is null
      order by v.id limit 1 for update;
      if stock is not null then
        update wishtree.vouchers v set allocated_gift=p_gift,allocated_at=now() where v.id=stock;
      end if;
    end if;
    insert into wishtree.voucher_results(gift_id,voucher_id,campaign_slug,participant,mode,draw_roll)
      values(p_gift,stock,campaign,recipient,config.reward_mode,case when config.reward_mode='draw' then p_roll end);
  end if;

  return query select v.label,v.code,v.redeemed_at is not null,r.mode
    from wishtree.voucher_results r join wishtree.vouchers v on v.id=r.voucher_id where r.gift_id=p_gift;
end;
$$;
revoke all on function wishtree.open_voucher(uuid,text,integer,boolean) from public;
