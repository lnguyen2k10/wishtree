import { Hono } from 'hono'
import { getCookie } from 'hono/cookie'
import type { Bindings } from './api.ts'
import { cookie,ownerSessionHash } from './accounts.ts'
import { adminIds } from './admin-access.ts'
import { uuid } from './security.ts'

const routes=new Hono<{Bindings:Bindings}>()
const validText=(value:string)=>!!value && Array.from(value).length<=500 && !value.includes('\u0000')
const adminSession=`select account_id from wishtree.active_sessions where token_hash=$1 and account_id=any($2::uuid[])`

routes.get('/api/admin/overview',async c=>{
  const session=await ownerSessionHash(getCookie(c,cookie))
  const ids=adminIds(c.env.ADMIN_ACCOUNT_IDS)
  if(!session || !ids.length)return c.json({error:'forbidden'},403)
  const result=await c.env.DB.query(
    `with administrator as (${adminSession})
     select now() as "checkedAt",
       (select count(*)::int from wishtree.accounts) as accounts,
       (select count(*)::int from wishtree.accounts where suspended_at is not null) as suspended,
       (select count(*)::int from wishtree.campaigns) as campaigns,
       (select count(*)::int from wishtree.wish_reports where outcome is null) as "pendingReports",
       (select count(*)::int from wishtree.campaigns where publication_state='pending') as pending,
       (select count(*)::int from wishtree.campaigns c join wishtree.trees t on t.slug=c.tree_slug
        where c.publication_state='legacy' or (c.publication_state='scheduled' and c.starts_at<=now() and t.opens_at>now())) as receiving
     from administrator`,[session,ids])
  return result.rows[0]?c.json(result.rows[0]):c.json({error:'forbidden'},403)
})

type User={id:string;username:string;displayName:string;suspendedAt:string|null;isAdmin:boolean}

routes.get('/api/admin/users',async c=>{
  const session=await ownerSessionHash(getCookie(c,cookie))
  const ids=adminIds(c.env.ADMIN_ACCOUNT_IDS)
  if(!session || !ids.length)return c.json({error:'forbidden'},403)
  const query=(c.req.query('q') ?? '').trim()
  const after=c.req.query('after') ?? ''
  if(query.length>60 || (after && !/^[a-z0-9_]{3,24}$/.test(after)))return c.json({error:'validation'},400)
  const result=await c.env.DB.query<{users:User[]}>(
    `with administrator as (${adminSession})
     select coalesce((select json_agg(found order by found.username) from (
       select a.id,a.username,a.display_name as "displayName",a.suspended_at as "suspendedAt",a.id=any($2::uuid[]) as "isAdmin"
       from wishtree.accounts a
       where a.username>$4 and ($3='' or strpos(a.username,lower($3))>0 or strpos(lower(a.display_name),lower($3))>0)
       order by a.username limit 31
     ) found),'[]'::json) as users from administrator`,[session,ids,query,after])
  const found=result.rows[0]?.users
  if(!found)return c.json({error:'forbidden'},403)
  const users=found.slice(0,30)
  return c.json({users,next:found.length>30?users[users.length-1].username:null})
})

routes.post('/api/admin/users/:id/status',async c=>{
  const session=await ownerSessionHash(getCookie(c,cookie))
  const ids=adminIds(c.env.ADMIN_ACCOUNT_IDS)
  if(!session || !ids.length)return c.json({error:'forbidden'},403)
  const id=c.req.param('id')
  const data=await c.req.json().catch(()=>null)
  if(!uuid.test(id) || typeof data?.suspended!=='boolean')return c.json({error:'validation'},400)
  const result=await c.env.DB.query<{changed:boolean}>(
    `with administrator as (${adminSession}), changed as (
       update wishtree.accounts a set suspended_at=case when $4::boolean then now() else null end,
         password_version=gen_random_uuid()
       from administrator where a.id=$3 and not (a.id=any($2::uuid[]))
         and (a.suspended_at is null)=$4 returning a.id,administrator.account_id as actor
     ), revoked as (
       delete from wishtree.sessions s using changed where s.account_id=changed.id
     ), reset_links as (
       update wishtree.account_emails e set reset_hash=null,reset_expires_at=null
       from changed where e.account_id=changed.id
     ), audited as (
       insert into wishtree.account_admin_events(actor,account_id,action)
       select actor,id,case when $4 then 'suspend' else 'restore' end from changed
     )
     select exists(select 1 from changed) as changed from administrator`,[session,ids,id,data.suspended])
  if(!result.rows[0])return c.json({error:'forbidden'},403)
  return result.rows[0].changed?c.json({ok:true}):c.json({error:'no_change'},409)
})

routes.get('/api/account/privacy',async c=>{
  const session=await ownerSessionHash(getCookie(c,cookie))
  if(!session)return c.json({error:'unauthorized'},401)
  const result=await c.env.DB.query(
    `select coalesce((select json_agg(item) from (
       select p.id,p.kind,p.details,p.created_at as "createdAt",p.handled_at as "handledAt",p.response
       from wishtree.privacy_requests p where p.account_id=s.account_id order by p.created_at desc,p.id limit 30
     ) item),'[]'::json) as requests from wishtree.active_sessions s where s.token_hash=$1`,[session])
  return result.rows[0]?c.json(result.rows[0]):c.json({error:'unauthorized'},401)
})

routes.post('/api/account/privacy',async c=>{
  const session=await ownerSessionHash(getCookie(c,cookie))
  if(!session)return c.json({error:'unauthorized'},401)
  if(c.env.WRITE_LIMIT && !(await c.env.WRITE_LIMIT.limit({key:'privacy:'+session})).success)
    return c.json({error:'rate_limit'},429)
  const data=await c.req.json().catch(()=>null)
  const details=typeof data?.details==='string'?data.details.trim():''
  if(!['access','correction','deletion'].includes(data?.kind) || !validText(details))
    return c.json({error:'validation'},400)
  const result=await c.env.DB.query<{created:boolean}>(
    `with owner as (select account_id from wishtree.active_sessions where token_hash=$1),
     recorded as (
       insert into wishtree.privacy_requests(account_id,kind,details)
       select account_id,$2,$3 from owner on conflict do nothing returning id
     )
     select exists(select 1 from recorded) as created from owner`,[session,data.kind,details])
  if(!result.rows[0])return c.json({error:'unauthorized'},401)
  return result.rows[0].created?c.json({ok:true},201):c.json({error:'already_pending'},409)
})

routes.get('/api/admin/privacy',async c=>{
  const session=await ownerSessionHash(getCookie(c,cookie))
  const ids=adminIds(c.env.ADMIN_ACCOUNT_IDS)
  if(!session || !ids.length)return c.json({error:'forbidden'},403)
  const result=await c.env.DB.query(
    `with administrator as (${adminSession})
     select coalesce((select json_agg(item) from (
       select p.id,p.kind,p.details,p.created_at as "createdAt",p.handled_at as "handledAt",p.response,a.username
       from wishtree.privacy_requests p join wishtree.accounts a on a.id=p.account_id
       order by (p.handled_at is not null),p.created_at,p.id limit 50
     ) item),'[]'::json) as requests from administrator`,[session,ids])
  return result.rows[0]?c.json(result.rows[0]):c.json({error:'forbidden'},403)
})

routes.post('/api/admin/privacy/:id/resolve',async c=>{
  const session=await ownerSessionHash(getCookie(c,cookie))
  const ids=adminIds(c.env.ADMIN_ACCOUNT_IDS)
  if(!session || !ids.length)return c.json({error:'forbidden'},403)
  const data=await c.req.json().catch(()=>null)
  const id=c.req.param('id')
  const response=typeof data?.response==='string'?data.response.trim():''
  if(!uuid.test(id) || !validText(response))return c.json({error:'validation'},400)
  const result=await c.env.DB.query<{changed:boolean}>(
    `with administrator as (${adminSession}), resolved as (
       update wishtree.privacy_requests p set handled_at=now(),handled_by=a.account_id,response=$4
       from administrator a where p.id=$3 and p.handled_at is null returning p.id
     ) select exists(select 1 from resolved) as changed from administrator`,[session,ids,id,response])
  if(!result.rows[0])return c.json({error:'forbidden'},403)
  return result.rows[0].changed?c.json({ok:true}):c.json({error:'no_change'},409)
})

export default routes
