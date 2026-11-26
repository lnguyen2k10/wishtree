import { Hono } from 'hono'
import { getCookie } from 'hono/cookie'
import type { Bindings } from './api.ts'
import { cookie,ownerSessionHash } from './accounts.ts'
import { validCampaign } from './campaigns.ts'
import { uuid } from './security.ts'

const routes=new Hono<{Bindings:Bindings}>()

function adminIds(value:string|undefined){
  return (value ?? '').split(',').map(name=>name.trim()).filter(id=>uuid.test(id))
}

routes.get('/api/admin/campaigns',async c=>{
  const session=await ownerSessionHash(getCookie(c,cookie))
  const ids=adminIds(c.env.ADMIN_ACCOUNT_IDS)
  if(!session || !ids.length)return c.json({error:'forbidden'},403)
  const result=await c.env.DB.query(
    `select coalesce((select json_agg(item) from (
      select t.slug,t.title,c.publication_state as state,c.starts_at as "startsAt",t.opens_at as "opensAt",
        c.brand_name as "brandName",c.participation_terms as terms,c.return_wish as "returnWish",last_review.action as "lastAction",last_review.occurred_at as "lastActionAt"
      from wishtree.campaigns c join wishtree.trees t on t.slug=c.tree_slug
      left join lateral (
        select action,occurred_at from wishtree.campaign_review_events e where e.campaign_slug=c.tree_slug
        order by e.id desc limit 1
      ) last_review on true
      where c.publication_state in ('pending','approved','scheduled','paused') or last_review.action='reject'
      order by (c.publication_state='pending') desc,t.slug limit 100
    ) item),'[]'::json) as campaigns
    from wishtree.active_sessions s 
    where s.token_hash=$1 and s.account_id=any($2::uuid[])`,[session,ids])
  return result.rows[0]?c.json(result.rows[0]):c.json({error:'forbidden'},403)
})

routes.post('/api/campaigns/:slug/publication',async c=>{
  const slug=c.req.param('slug')
  const session=await ownerSessionHash(getCookie(c,cookie))
  if(!session || !validCampaign(slug))return c.json({error:'not_found'},404)
  const data=await c.req.json().catch(()=>null)
  const action=data?.action
  if(!['submit','approve','reject','schedule','pause'].includes(action))return c.json({error:'validation'},400)
  const date=typeof data?.startsAt==='string'?Date.parse(data.startsAt):NaN
  if(action==='schedule' && !Number.isFinite(date))return c.json({error:'validation'},400)
  const start=action==='schedule'?new Date(date).toISOString():null
  const result=await c.env.DB.query(
    `with authorized as (
      select s.account_id,t.opens_at
      from wishtree.active_sessions s 
      join wishtree.trees t on t.slug=$1 and t.kind='campaign'
      where s.token_hash=$2 and case when $3 in ('approve','reject') then s.account_id=any($5::uuid[])
        when $3='pause' then t.owner_id=s.account_id or s.account_id=any($5::uuid[])
        else t.owner_id=s.account_id end
    ), changed as (
      update wishtree.campaigns c
      set publication_state=case $3 when 'submit' then 'pending' when 'approve' then 'approved'
        when 'reject' then 'draft' when 'schedule' then 'scheduled' else 'paused' end,
        starts_at=case when $3='schedule' then $4::timestamptz else c.starts_at end
      from authorized a where c.tree_slug=$1
        and case $3
          when 'submit' then c.publication_state='draft' and a.opens_at>now()
          when 'approve' then c.publication_state='pending' and a.opens_at>now()
          when 'reject' then c.publication_state='pending'
          when 'schedule' then c.publication_state in ('approved','paused') and $4::timestamptz<a.opens_at and a.opens_at>now()
          when 'pause' then c.publication_state='scheduled'
          else false end
      returning c.tree_slug,c.publication_state,a.account_id
    ), audited as (
      insert into wishtree.campaign_review_events(campaign_slug,actor,action)
      select tree_slug,account_id,$3 from changed returning action
    )
    select (select publication_state from changed) as state
    from authorized`,[slug,session,action,start,adminIds(c.env.ADMIN_ACCOUNT_IDS)])
  if(!result.rows[0])return c.json({error:'not_found'},404)
  const {state}=result.rows[0] as {state:string|null}
  return state?c.json({state}):c.json({error:'invalid_transition'},409)
})

export default routes
