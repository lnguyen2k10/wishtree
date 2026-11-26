import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { getCookie } from 'hono/cookie'
import accounts, { cookie, ownerSessionHash } from './accounts.ts'
import { hash, uuid } from './security.ts'
import campaigns from './campaigns.ts'

export interface Database {
  query<T>(statement: string, values?: unknown[]): Promise<{rows: T[]}>
}

type RateLimit = { limit(options: {key: string}): Promise<{success: boolean}> }

export interface Bindings {
  DB: Database
  PUBLIC_ORIGIN?: string
  WRITE_LIMIT?: RateLimit
  TURNSTILE_SECRET?: string
  TURNSTILE_SITE_KEY?: string
}

const slugPattern = /^[a-z0-9_-]{1,70}$/
const api = new Hono<{Bindings: Bindings}>()

api.use('/api/*', async (c, next) => {
  c.header('Cache-Control', 'no-store')
  c.header('X-Content-Type-Options', 'nosniff')
  if (c.req.method === 'POST' && c.req.header('Origin') !== (c.env.PUBLIC_ORIGIN ?? new URL(c.req.url).origin)) {
    return c.json({error: 'origin'}, 403)
  }
  await next()
})

api.use('/api/*', bodyLimit({maxSize:4096, onError:c => c.json({error:'body_limit'}, 413)}))
api.onError((error, c) => {
  console.error('WishTree API failure:', error.name)
  if (c.env.PUBLIC_ORIGIN?.startsWith('http://127.0.0.1:')) console.error(error.message)
  return c.json({error:'temporarily_unavailable'}, 503)
})

api.route('/',accounts)
api.route('/',campaigns)

api.get('/api/health', c => c.json({status:'ok'}))

api.get('/api/trees/:slug', async c => {
  const slug = c.req.param('slug')
  if (!slugPattern.test(slug)) return c.json({error:'not_found'}, 404)
  const sessionHash = await ownerSessionHash(getCookie(c,cookie))
  const result = await c.env.DB.query(
    `select t.kind,exists(
      select 1 from wishtree.sessions s join wishtree.accounts a
      on a.id=s.account_id and a.password_version=s.password_version
      where a.id=t.owner_id and s.token_hash=$2 and s.expires_at>now()
    ) as "ownsTree", t.title, t.opens_at as "opensAt", now() as now,
      (select count(*)::integer from wishtree.gifts g where g.tree_slug=t.slug and g.hidden_at is null) as "giftCount"
      from wishtree.trees t where t.slug=$1`, [slug,sessionHash])
  if (!result.rows[0]) return c.json({error:'not_found'}, 404)
  return c.json({...result.rows[0] as object, turnstileSiteKey:c.env.TURNSTILE_SITE_KEY})
})

api.post('/api/trees/:slug/gifts', async c => {
  const slug = c.req.param('slug')
  if (!slugPattern.test(slug)) return c.json({error:'not_found'}, 404)
  const ip = c.req.header('CF-Connecting-IP') ?? 'local'
  if (c.env.WRITE_LIMIT && !(await c.env.WRITE_LIMIT.limit({key:'send:' + ip})).success) {
    return c.json({error:'rate_limit'}, 429)
  }

  const data = await c.req.json().catch(() => null)
  if (!data || typeof data.name !== 'string' || typeof data.wish !== 'string' ||
      typeof data.requestId !== 'string' || !uuid.test(data.requestId) ||
      typeof data.guestKey !== 'string' || !uuid.test(data.guestKey) ||
      ![0,1,2].includes(data.style)) return c.json({error:'validation'}, 400)
  const name = data.name.trim()
  const wish = data.wish.trim()
  if (!name || name.length > 60 || !wish || wish.length > 300 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(name + wish)) {
    return c.json({error:'validation'}, 400)
  }
  const guestHash = await hash(data.guestKey.toLowerCase())

  if (c.env.TURNSTILE_SECRET) {
    const params = new URLSearchParams({secret:c.env.TURNSTILE_SECRET,response:String(data.turnstileToken ?? ''),remoteip:ip})
    const verification = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {method:'POST',body:params})
    const result = await verification.json() as {success: boolean; hostname?: string; action?: string}
    if (!result.success || result.hostname !== new URL(c.req.url).hostname || result.action !== 'send_wish') {
      return c.json({error:'verification_required'}, 403)
    }
  }

  const result = await c.env.DB.query<{id:string;returnGift:boolean}>(
    `with gift_result as (
      insert into wishtree.gifts as gift (tree_slug, request_id, guest_hash, sender, wish, style)
      select slug,$2,$3,$4,$5,$6 from wishtree.trees where slug=$1
      on conflict (tree_slug, request_id) do update set request_id=excluded.request_id
        where gift.guest_hash=excluded.guest_hash and gift.sender=excluded.sender
        and gift.wish=excluded.wish and gift.style=excluded.style
      returning id,tree_slug,guest_hash
    ), claim as (
      insert into wishtree.return_claims(original_gift,token_hash)
      select g.id,g.guest_hash from gift_result g join wishtree.campaigns c on c.tree_slug=g.tree_slug
      on conflict do nothing
    )
    select g.id,exists(select 1 from wishtree.campaigns c where c.tree_slug=g.tree_slug) as "returnGift"
    from gift_result g`, [slug,data.requestId,guestHash,name,wish,data.style])
  if (!result.rows[0]) return c.json({error:'not_found_or_conflict'}, 409)
  const {id,returnGift} = result.rows[0]
  return c.json(returnGift ? {id,returnGift} : {id},201)
})

api.get('/api/trees/:slug/inbox', async c => {
  const sessionHash = await ownerSessionHash(getCookie(c,cookie))
  if (!sessionHash || !slugPattern.test(c.req.param('slug'))) return c.json({error:'not_found'},404)
  const result = await c.env.DB.query(
    `select t.opens_at<=now() as open, coalesce((
       select json_agg(gift) from (
         select id,style from wishtree.gifts where tree_slug=t.slug and hidden_at is null
         order by created_at,id limit 100
       ) gift
     ),'[]'::json) as gifts
     from wishtree.trees t join wishtree.accounts a on a.id=t.owner_id
     join wishtree.sessions s on s.account_id=a.id and s.password_version=a.password_version
     where t.slug=$1 and s.token_hash=$2 and s.expires_at>now()`,
    [c.req.param('slug'),sessionHash])
  if (!result.rows[0]) return c.json({error:'not_found'},404)
  return c.json(result.rows[0])
})

api.post('/api/trees/:slug/gifts/:id/reveal', async c => {
  const {slug,id} = c.req.param()
  const data = await c.req.json().catch(() => null)
  const guestHash = typeof data?.guestKey === 'string' && uuid.test(data.guestKey) ? await hash(data.guestKey.toLowerCase()) : null
  const sessionHash = await ownerSessionHash(getCookie(c,cookie))
  if (!slugPattern.test(slug) || !uuid.test(id) || (!guestHash && !sessionHash)) {
    return c.json({error:'not_found'}, 404)
  }
  const result = await c.env.DB.query<{wish: string; sender: string}>(
    `select g.wish,g.sender from wishtree.gifts g join wishtree.trees t on t.slug=g.tree_slug
      where g.id=$1 and t.slug=$2 and t.opens_at<=now() and g.hidden_at is null
      and (g.guest_hash=$3 or exists (
        select 1 from wishtree.sessions s join wishtree.accounts a
        on a.id=s.account_id and a.password_version=s.password_version where s.account_id=t.owner_id
        and s.token_hash=$4 and s.expires_at>now()
      ))`,
    [id,slug,guestHash,sessionHash])
  if (!result.rows[0]) return c.json({error:'not_found_or_sealed'}, 404)
  return c.json(result.rows[0])
})

api.post('/api/trees/:slug/gifts/:id/hide', async c => {
  const {slug,id} = c.req.param()
  const sessionHash = await ownerSessionHash(getCookie(c,cookie))
  if (!slugPattern.test(slug) || !uuid.test(id) || !sessionHash) return c.json({error:'not_found'},404)
  const result = await c.env.DB.query(
    `with hidden as (
       update wishtree.gifts g set hidden_at=now()
       from wishtree.trees t join wishtree.accounts a on a.id=t.owner_id
       join wishtree.sessions s on s.account_id=a.id and s.password_version=a.password_version
       where t.slug=$1 and g.tree_slug=t.slug and g.id=$2 and g.hidden_at is null
       and s.token_hash=$3 and s.expires_at>now()
       returning g.id,a.id as actor
     )
     insert into wishtree.audit_log (actor,gift_id,action)
     select actor,id,'hide_wish' from hidden returning id`,[slug,id,sessionHash])
  if (!result.rows[0]) return c.json({error:'not_found'},404)
  return c.json({ok:true})
})

api.notFound(c => c.json({error:'not_found'}, 404))
export default api
