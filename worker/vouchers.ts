import { Hono } from 'hono'
import { randomInt } from 'node:crypto'
import { getCookie } from 'hono/cookie'
import type { Bindings } from './api.ts'
import { cookie, ownerSessionHash } from './accounts.ts'
import { validCampaign } from './campaigns.ts'
import { uuid } from './security.ts'

const routes=new Hono<{Bindings:Bindings}>()
const codeRule=/^[A-Za-z0-9_-]{6,80}$/

routes.get('/api/campaigns/:slug/vouchers',async c=>{
  const session=await ownerSessionHash(getCookie(c,cookie))
  const slug=c.req.param('slug')
  if(!session || !validCampaign(slug))return c.json({error:'not_found'},404)
  const results=await c.env.DB.query(
    `select c.vouchers_enabled as enabled,c.reward_mode as mode,c.draw_odds as odds,
       count(v.id)::int as stock,count(v.allocated_at)::int as allocated,count(v.redeemed_at)::int as redeemed
     from wishtree.campaigns c join wishtree.trees t on t.slug=c.tree_slug
     join wishtree.active_sessions s on s.account_id=t.owner_id
     left join wishtree.vouchers v on v.campaign_slug=c.tree_slug
     where c.tree_slug=$1 and s.token_hash=$2 group by c.tree_slug`,[slug,session])
  return results.rows[0]
    ? c.json({...results.rows[0] as object,approvalAvailable:c.env.VOUCHERS_APPROVED==='1',drawAvailable:c.env.LUCKY_DRAW_APPROVED==='1'})
    : c.json({error:'not_found'},404)
})

routes.post('/api/campaigns/:slug/vouchers/:action',async c=>{
  const session=await ownerSessionHash(getCookie(c,cookie))
  const {slug,action}=c.req.param()
  if(!session || !validCampaign(slug))return c.json({error:'not_found'},404)
  const data=await c.req.json().catch(()=>null)
  const actor=await c.env.DB.query<{id:string}>(
    `select s.account_id as id from wishtree.active_sessions s join wishtree.trees t on t.owner_id=s.account_id
     where s.token_hash=$1 and t.slug=$2 and t.kind='campaign'`,[session,slug])
  if(!actor.rows[0])return c.json({error:'not_found'},404)

  if(action==='stock'){
    const label=typeof data?.label==='string' ? data.label.trim() : ''
    const codes=Array.isArray(data?.codes) ? data.codes : []
    if(!label || label.length>100 || !codes.length || codes.length>40 ||
       codes.some((code:unknown)=>typeof code!=='string' || !codeRule.test(code))) {
      return c.json({error:'validation'},400)
    }
    const added=await c.env.DB.query(
      `insert into wishtree.vouchers(campaign_slug,label,code)
       select $1,$2,code from unnest($3::text[]) code
       on conflict(campaign_slug,code) do nothing returning id`,[slug,label,codes])
    return c.json({added:added.rows.length},201)
  }

  if(c.env.VOUCHERS_APPROVED!=='1')return c.json({error:'inactive'},403)
  if(action==='draw-config' && c.env.LUCKY_DRAW_APPROVED==='1'){
    if(!['fixed','draw'].includes(data?.mode) || !Number.isInteger(data?.odds) ||
       data.odds<1 || data.odds>10000)return c.json({error:'validation'},400)
    const result=await c.env.DB.query(
      `update wishtree.campaigns c set reward_mode=$2,draw_odds=$3
       where c.tree_slug=$1 and not c.vouchers_enabled and
       not exists(select 1 from wishtree.gifts g where g.tree_slug=c.tree_slug)
       and not exists(select 1 from wishtree.voucher_results r where r.campaign_slug=c.tree_slug)
       returning tree_slug`,[slug,data.mode,data.odds])
    return result.rows[0] ? c.json({ok:true}) : c.json({error:'rules_locked'},409)
  }
  if(action==='enable' && typeof data?.enabled==='boolean'){
    const updated=await c.env.DB.query(
      `update wishtree.campaigns c set vouchers_enabled=$2 where c.tree_slug=$1
       and (not $2 or ((c.reward_mode='fixed' or $3) and length(c.participation_terms)>0 and exists(
         select 1 from wishtree.vouchers v where v.campaign_slug=c.tree_slug and v.allocated_gift is null
       ))) returning tree_slug`,[slug,data.enabled,c.env.LUCKY_DRAW_APPROVED==='1'])
    return updated.rows[0] ? c.json({enabled:data.enabled}) : c.json({error:'terms_or_stock_missing'},409)
  }
  if(action==='redeem' && typeof data?.code==='string' && codeRule.test(data.code)){
    const redeemed=await c.env.DB.query(
      `update wishtree.vouchers set redeemed_at=now(),redeemed_by=$3
       where campaign_slug=$1 and code=$2 and allocated_gift is not null and redeemed_at is null
       returning label,redeemed_at as "redeemedAt"`,[slug,data.code,actor.rows[0].id])
    return redeemed.rows[0] ? c.json(redeemed.rows[0]) : c.json({error:'not_available'},409)
  }
  return c.json({error:'validation'},400)
})

routes.post('/api/vouchers/:gift/open',async c=>{
  if(c.env.VOUCHERS_APPROVED!=='1')return c.json({voucher:null})
  const gift=c.req.param('gift')
  const session=await ownerSessionHash(getCookie(c,cookie))
  if(!uuid.test(gift) || !session)return c.json({voucher:null})
  const result=await c.env.DB.query('select * from wishtree.open_voucher($1,$2,$3,$4)',[gift,session,randomInt(10000),c.env.LUCKY_DRAW_APPROVED==='1'])
  return c.json({voucher:result.rows[0] ?? null})
})

export default routes
