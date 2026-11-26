import { Hono } from 'hono'
import { getCookie } from 'hono/cookie'
import type { Bindings } from './api.ts'
import { cookie,ownerSessionHash } from './accounts.ts'
import { adminIds } from './admin-access.ts'
import { uuid } from './security.ts'

const routes=new Hono<{Bindings:Bindings}>()
const adminSession=`select account_id from wishtree.active_sessions where token_hash=$1 and account_id=any($2::uuid[])`

routes.get('/api/account/wish-reports',async c=>{
  const session=await ownerSessionHash(getCookie(c,cookie))
  if(!session)return c.json({error:'unauthorized'},401)
  const result=await c.env.DB.query(
    `select coalesce((select json_agg(item) from (
       select r.id,r.reason,r.outcome,r.created_at as "createdAt",r.reviewed_at as "reviewedAt",t.title
       from wishtree.wish_reports r join wishtree.gifts g on g.id=r.gift_id
       join wishtree.trees t on t.slug=g.tree_slug where r.reporter_id=s.account_id
       order by r.created_at desc,r.id limit 30
     ) item),'[]'::json) as reports from wishtree.active_sessions s where s.token_hash=$1`,[session])
  return result.rows[0]?c.json(result.rows[0]):c.json({error:'unauthorized'},401)
})

routes.post('/api/trees/:slug/gifts/:id/report',async c=>{
  const session=await ownerSessionHash(getCookie(c,cookie))
  const {slug,id}=c.req.param()
  if(!session || !uuid.test(id) || !/^[a-z0-9_-]{1,70}$/.test(slug))return c.json({error:'not_found'},404)
  const data=await c.req.json().catch(()=>null)
  const details=typeof data?.details==='string'?data.details.trim():''
  if(!['spam','abuse','private_data','other'].includes(data?.reason) || Array.from(details).length>500 || details.includes('\u0000'))
    return c.json({error:'validation'},400)
  if(c.env.WRITE_LIMIT && !(await c.env.WRITE_LIMIT.limit({key:'wish-report:'+session})).success)
    return c.json({error:'rate_limit'},429)
  const result=await c.env.DB.query(
    `with allowed as (
       select g.id,s.account_id from wishtree.gifts g join wishtree.trees t on t.slug=g.tree_slug
       join wishtree.active_sessions s on s.account_id=t.owner_id
       where g.id=$1 and t.slug=$2 and s.token_hash=$3 and g.opened_at is not null
         and coalesce(g.opens_at,t.opens_at)<=now() and g.hidden_at is null
     ), reported as (
       insert into wishtree.wish_reports(gift_id,reporter_id,reason,details)
       select id,account_id,$4,$5 from allowed on conflict(gift_id,reporter_id) do nothing returning id
     )
     select exists(select 1 from reported) as created from allowed`,[id,slug,session,data.reason,details])
  if(!result.rows[0])return c.json({error:'not_found'},404)
  return (result.rows[0] as {created:boolean}).created?c.json({ok:true},201):c.json({error:'already_reported'},409)
})

routes.get('/api/admin/moderation',async c=>{
  const session=await ownerSessionHash(getCookie(c,cookie))
  const ids=adminIds(c.env.ADMIN_ACCOUNT_IDS)
  if(!session || !ids.length)return c.json({error:'forbidden'},403)
  const result=await c.env.DB.query(
    `with administrator as (${adminSession}) select coalesce((select json_agg(item) from (
      select r.id,r.reason,r.details,r.outcome,r.created_at as "createdAt",g.wish,g.sender,t.title
      from wishtree.wish_reports r join wishtree.gifts g on g.id=r.gift_id join wishtree.trees t on t.slug=g.tree_slug
      order by (r.outcome is not null),case when r.outcome is null then r.created_at end,r.reviewed_at desc,r.id limit 50
    ) item),'[]'::json) as reports from administrator`,[session,ids])
  return result.rows[0]?c.json(result.rows[0]):c.json({error:'forbidden'},403)
})

routes.post('/api/admin/moderation/:id/review',async c=>{
  const session=await ownerSessionHash(getCookie(c,cookie))
  const ids=adminIds(c.env.ADMIN_ACCOUNT_IDS)
  if(!session || !ids.length)return c.json({error:'forbidden'},403)
  const id=c.req.param('id')
  const data=await c.req.json().catch(()=>null)
  if(!uuid.test(id) || !['hidden','dismissed'].includes(data?.outcome))return c.json({error:'validation'},400)
  const result=await c.env.DB.query<{reviewed:boolean}>(
    `with administrator as (${adminSession}), reviewed as (
      update wishtree.wish_reports r set outcome=$4,reviewed_by=a.account_id,reviewed_at=now()
      from administrator a where r.id=$3 and r.outcome is null returning r.gift_id,r.outcome
    ), hidden as (
      update wishtree.gifts g set hidden_at=now()
      from reviewed r where g.id=r.gift_id and r.outcome='hidden' and g.hidden_at is null
    ) select exists(select 1 from reviewed) as reviewed from administrator`,[session,ids,id,data.outcome])
  if(!result.rows[0])return c.json({error:'forbidden'},403)
  return result.rows[0].reviewed?c.json({ok:true}):c.json({error:'no_change'},409)
})

export default routes
