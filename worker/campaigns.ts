import { Hono } from 'hono'
import { getCookie } from 'hono/cookie'
import type { Bindings } from './api.ts'
import { cookie, ownerSessionHash } from './accounts.ts'
import { hash, uuid } from './security.ts'

const routes = new Hono<{Bindings:Bindings}>()

routes.get('/api/campaigns', async c => {
  const sessionHash = await ownerSessionHash(getCookie(c,cookie))
  if (!sessionHash) return c.json({error:'unauthorized'},401)
  const result = await c.env.DB.query(
    `select t.slug,t.title,t.opens_at as "opensAt",stats.gifts,stats.claimed
     from wishtree.sessions s
     join wishtree.accounts a on a.id=s.account_id and a.password_version=s.password_version
     join wishtree.trees t on t.owner_id=a.id and t.kind='campaign'
     cross join lateral (
        select count(*)::int as gifts,count(r.claimed_at)::int as claimed
        from wishtree.gifts g left join wishtree.return_claims r on r.original_gift=g.id
        where g.tree_slug=t.slug
     ) stats where s.token_hash=$1 and s.expires_at>now() order by t.slug`,[sessionHash])
  return c.json(result.rows)
})

routes.post('/api/campaigns', async c => {
  const sessionHash = await ownerSessionHash(getCookie(c,cookie))
  if (!sessionHash) return c.json({error:'unauthorized'},401)
  if (c.env.WRITE_LIMIT && !(await c.env.WRITE_LIMIT.limit({key:'campaign:' + sessionHash})).success) {
    return c.json({error:'rate_limit'},429)
  }
  const data = await c.req.json().catch(()=>null)
  const title = typeof data?.title === 'string' ? data.title.trim() : ''
  const wish = typeof data?.returnWish === 'string' ? data.returnWish.trim() : ''
  const opensAt = typeof data?.opensAt === 'string' ? Date.parse(data.opensAt) : NaN
  if (!title || title.length > 60 || !wish || wish.length > 300 || !Number.isFinite(opensAt) || opensAt <= Date.now()) {
    return c.json({error:'validation'},400)
  }
  const slug = 'thuong-hieu-' + crypto.randomUUID()
  const result = await c.env.DB.query(
    `with tree as (
       insert into wishtree.trees(slug,title,opens_at,owner_id,kind)
       select $2,$3,$4,a.id,'campaign' from wishtree.sessions s
       join wishtree.accounts a on a.id=s.account_id and a.password_version=s.password_version
       where s.token_hash=$1 and s.expires_at>now() returning slug
     ) insert into wishtree.campaigns(tree_slug,return_wish)
       select slug,$5 from tree returning tree_slug as slug`,
    [sessionHash,slug,title,new Date(opensAt).toISOString(),wish])
  if (!result.rows[0]) return c.json({error:'unauthorized'},401)
  return c.json(result.rows[0],201)
})

routes.post('/api/claims',async c => {
  const sessionHash = await ownerSessionHash(getCookie(c,cookie))
  if (!sessionHash) return c.json({error:'unauthorized'},401)
  if (c.env.WRITE_LIMIT && !(await c.env.WRITE_LIMIT.limit({key:'claim:' + sessionHash})).success) {
    return c.json({error:'rate_limit'},429)
  }
  const data = await c.req.json().catch(()=>null)
  if (typeof data?.id !== 'string' || !uuid.test(data.id) ||
      typeof data.guestKey !== 'string' || !uuid.test(data.guestKey)) return c.json({error:'validation'},400)
  const result = await c.env.DB.query<{id:string}>(
    `with owner as (
       select a.id,t.slug from wishtree.sessions s
       join wishtree.accounts a on a.id=s.account_id and a.password_version=s.password_version
       join wishtree.trees t on t.owner_id=a.id and t.kind='personal'
       where s.token_hash=$1 and s.expires_at>now()
     ), claimed as (
       update wishtree.return_claims r set claimed_at=now(),claimed_by=owner.id
       from owner where r.original_gift=$2 and r.token_hash=$3 and r.claimed_at is null
       returning r.original_gift,owner.slug
     )
     insert into wishtree.gifts(tree_slug,request_id,guest_hash,sender,wish,style)
     select claimed.slug,gen_random_uuid(),'owner-only',t.title,c.return_wish,1
     from claimed join wishtree.gifts original on original.id=claimed.original_gift
     join wishtree.campaigns c on c.tree_slug=original.tree_slug
     join wishtree.trees t on t.slug=c.tree_slug returning id`,
    [sessionHash,data.id,await hash(data.guestKey.toLowerCase())])
  if (!result.rows[0]) return c.json({error:'not_found_or_claimed'},409)
  return c.json(result.rows[0],201)
})

export default routes
