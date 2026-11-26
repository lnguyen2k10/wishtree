import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { getCookie } from 'hono/cookie'
import wishReports from './wish-reports.ts'
import administration from './administration.ts'
import accounts, { cookie, ownerSessionHash } from './accounts.ts'
import { hash, uuid } from './security.ts'
import campaigns from './campaigns.ts'
import campaignPublication from './campaign-publication.ts'
import vouchers from './vouchers.ts'

export interface Database {
  query<T>(statement: string, values?: unknown[]): Promise<{rows: T[]}>
}

type RateLimit = { limit(options: {key: string}): Promise<{success: boolean}> }

export interface Bindings {
  DB: Database
  PUBLIC_ORIGIN?: string
  ADMIN_ACCOUNT_IDS?: string
  WRITE_LIMIT?: RateLimit
  TURNSTILE_SECRET?: string
  TURNSTILE_SITE_KEY?: string
  VOUCHERS_APPROVED?: string
  LUCKY_DRAW_APPROVED?: string
  RECOVERY_EMAIL_API_KEY?:string
  RECOVERY_EMAIL_FROM?:string
  SEND_RECOVERY_EMAIL?:(to:string,code:string,purpose:'verify'|'reset')=>Promise<void>
  DEFER?:(job:Promise<unknown>)=>void
}

const validGiftStyle=(value:unknown)=>typeof value==='number' && Number.isInteger(value) && value>=0 && value<=5
const validWish=(value:string)=>value.length>0 && Array.from(value).length<=500 && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)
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

const limitBody=(maxSize:number)=>bodyLimit({maxSize,onError:c=>c.json({error:'body_limit'},413)})
const standardBody=limitBody(4096)
const settingsBody=limitBody(1_205_000)
api.use('/api/*',(c,next)=>{
  const handler=c.req.method==='POST' && /^\/api\/trees\/[a-z0-9_-]{1,70}\/settings$/.test(c.req.path)
    ? settingsBody : standardBody
  return handler(c,next)
})
api.onError((error, c) => {
  console.error('WishTree API failure:', error.name)
  if (c.env.PUBLIC_ORIGIN?.startsWith('http://127.0.0.1:')) console.error(error.message)
  return c.json({error:'temporarily_unavailable'}, 503)
})

api.route('/',wishReports)
api.route('/',administration)
api.route('/',accounts)
api.route('/',campaigns)
api.route('/',campaignPublication)
api.route('/',vouchers)

api.get('/api/health', c => c.json({status:'ok'}))

api.get('/api/trees/:slug', async c => {
  const slug = c.req.param('slug')
  if (!slugPattern.test(slug)) return c.json({error:'not_found'}, 404)
  const sessionHash = await ownerSessionHash(getCookie(c,cookie))
  const result = await c.env.DB.query(
    `select t.kind,t.theme,t.backdrop,t.garland,t.music,t.tree_size as size,t.background_version as "backgroundVersion",a.display_name as "ownerName", c.brand_name as "brandName",c.brand_color as "brandColor",c.logo_url as "logoUrl",
      c.participation_terms as terms,c.publication_state as "campaignState",c.starts_at as "campaignStartsAt",
      (c.publication_state='legacy' or (c.publication_state='scheduled' and c.starts_at<=now() and t.opens_at>now())) as "campaignAccepting",
      case when c.reward_mode='draw' and c.vouchers_enabled and $3 then c.draw_odds end as "drawOdds", exists(
      select 1 from wishtree.sessions s join wishtree.accounts a
      on a.id=s.account_id and a.password_version=s.password_version
      where a.id=t.owner_id and s.token_hash=$2 and s.expires_at>now() and a.suspended_at is null
    ) as "ownsTree", (t.ceremony_event_at=t.opens_at) is true as "ceremonySeen", t.title, t.opens_at as "opensAt", now() as now,
      (select count(*)::integer from wishtree.gifts g where g.tree_slug=t.slug and g.hidden_at is null) as "giftCount"
      from wishtree.trees t left join wishtree.accounts a on a.id=t.owner_id left join wishtree.campaigns c on c.tree_slug=t.slug where t.slug=$1 and t.kind<>'guest'
        and (c.publication_state is null or c.publication_state in ('legacy','scheduled','paused') or exists(
          select 1 from wishtree.active_sessions owner where owner.account_id=t.owner_id and owner.token_hash=$2
        ))`, [slug,sessionHash,c.env.LUCKY_DRAW_APPROVED==='1' && c.env.VOUCHERS_APPROVED==='1'])
  if (!result.rows[0]) return c.json({error:'not_found'}, 404)
  return c.json({...result.rows[0] as object, turnstileSiteKey:c.env.TURNSTILE_SITE_KEY})
})

api.get('/api/trees/:slug/background',async c=>{
  const slug=c.req.param('slug')
  const version=c.req.query('v')
  if(!slugPattern.test(slug) || !version || !uuid.test(version))return c.json({error:'not_found'},404)
  const result=await c.env.DB.query<{photo:string}>(
    `select t.background_photo as photo from wishtree.trees t left join wishtree.campaigns c on c.tree_slug=t.slug
     where t.slug=$1 and t.background_version=$2 and t.kind in ('personal','campaign')
       and (c.publication_state is null or c.publication_state in ('legacy','scheduled','paused') or exists(
         select 1 from wishtree.active_sessions s where s.account_id=t.owner_id and s.token_hash=$3
       ))`,[slug,version,await ownerSessionHash(getCookie(c,cookie))])
  const photo=result.rows[0]?.photo
  if(!photo)return c.json({error:'not_found'},404)
  const bytes=Uint8Array.from(atob(photo.slice(23)),character=>character.charCodeAt(0))
  c.header('Content-Type','image/jpeg')
  c.header('Content-Security-Policy',"default-src 'none'; sandbox")
  return c.body(bytes)
})

function isTreePhoto(value:unknown):value is string {
  if(typeof value!=='string' || value.length>1_200_000 ||
     !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(value) ||
     (value.length-23)%4!==0)return false
  const tail=atob(value.slice(-8))
  return tail.endsWith('\xff\xd9')
}

api.post('/api/trees/:slug/gifts', async c => {
  const slug = c.req.param('slug')
  if (!slugPattern.test(slug)) return c.json({error:'not_found'}, 404)
  const ip = c.req.header('CF-Connecting-IP') ?? 'local'
  if (c.env.WRITE_LIMIT && !(await c.env.WRITE_LIMIT.limit({key:'send:' + ip})).success) {
    return c.json({error:'rate_limit'}, 429)
  }

  const data = await c.req.json().catch(() => null)
  if (!data || (data.anonymous!==true && typeof data.name!=='string') ||
      (data.anonymous!==undefined && typeof data.anonymous!=='boolean') || typeof data.wish !== 'string' ||
      typeof data.requestId !== 'string' || !uuid.test(data.requestId) ||
      typeof data.guestKey !== 'string' || !uuid.test(data.guestKey) ||
      !validGiftStyle(data.style)) return c.json({error:'validation'}, 400)
  const art=data.cardArt ?? null
  const music=data.cardMusic ?? null
  if((art!==null && !['gold','forest','tet'].includes(art)) || (music!==null && !['gentle','celebration'].includes(music)))
    return c.json({error:'validation'},400)
  const anonymous=data.anonymous===true
  const name=anonymous?'Ẩn danh':data.name.trim()
  const wish = data.wish.trim()
  if (!name || name.length > 60 || !validWish(wish) || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(name + wish)) {
    return c.json({error:'validation'}, 400)
  }
  const guestHash = await hash(data.guestKey.toLowerCase())
  const contact=typeof data.contactEmail==='string' ? data.contactEmail.trim().toLowerCase() : ''
  if(contact && (data.contactConsent!==true || contact.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact))) {
    return c.json({error:'contact_validation'},400)
  }

  if (c.env.TURNSTILE_SECRET) {
    const params = new URLSearchParams({secret:c.env.TURNSTILE_SECRET,response:String(data.turnstileToken ?? ''),remoteip:ip})
    const verification = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {method:'POST',body:params})
    const result = await verification.json() as {success: boolean; hostname?: string; action?: string}
    if (!result.success || result.hostname !== new URL(c.req.url).hostname || result.action !== 'send_wish') {
      return c.json({error:'verification_required'}, 403)
    }
  }

  const senderSession=await ownerSessionHash(getCookie(c,cookie))
  const location = typeof data.location === 'string' && uuid.test(data.location) ? data.location : null
  const result = await c.env.DB.query<{id:string;returnGift:boolean;guestTree:string|null}>(
    `with gift_result as (
      insert into wishtree.gifts as gift (tree_slug,request_id,guest_hash,sender,wish,style,location_id,sender_account_id,anonymous,card_art,card_music)
      select t.slug,$2,$3,$4,$5,$6,l.id,session.account_id,$10,$11,$12 from wishtree.trees t
      left join wishtree.active_sessions session on session.token_hash=$9
      left join wishtree.campaign_locations l on l.id=$7 and l.campaign_slug=t.slug
      where t.slug=$1 and t.kind<>'guest' and (
        t.kind<>'campaign' or exists(select 1 from wishtree.campaigns allowed where allowed.tree_slug=t.slug
          and (allowed.publication_state='legacy' or
            (allowed.publication_state='scheduled' and allowed.starts_at<=now() and t.opens_at>now())) for share)
        or exists(select 1 from wishtree.gifts prior where prior.tree_slug=t.slug and prior.request_id=$2 and prior.guest_hash=$3)
      )
      on conflict (tree_slug,request_id) do update set request_id=excluded.request_id
        where gift.guest_hash=excluded.guest_hash and gift.sender=excluded.sender
        and gift.wish=excluded.wish and gift.style=excluded.style and gift.anonymous=excluded.anonymous
        and gift.location_id is not distinct from excluded.location_id
        and gift.card_art is not distinct from excluded.card_art
        and gift.card_music is not distinct from excluded.card_music
      returning id,tree_slug,guest_hash
    ), campaign_gift as (
      select g.*,t.title,t.opens_at,t.theme,c.return_wish
      from gift_result g join wishtree.campaigns c on c.tree_slug=g.tree_slug
      join wishtree.trees t on t.slug=g.tree_slug
    ), guest_tree as (
      insert into wishtree.trees(slug,title,opens_at,theme,kind)
      select 'tam-'||g.id,'Cây điều ước của '||$4,g.opens_at,g.theme,'guest'
      from campaign_gift g
      where not exists(select 1 from wishtree.return_claims r where r.original_gift=g.id)
      on conflict do nothing returning slug
    ), returned as (
      insert into wishtree.gifts(tree_slug,request_id,guest_hash,sender,wish,style,opens_at)
      select t.slug,g.id,'owner-only',g.title,g.return_wish,1,g.opens_at
      from campaign_gift g join guest_tree t on t.slug='tam-'||g.id returning id,request_id,tree_slug
    ), claim as (
      insert into wishtree.return_claims(original_gift,token_hash,guest_tree_slug,return_gift_id)
      select g.id,g.guest_hash,r.tree_slug,r.id from campaign_gift g join returned r on r.request_id=g.id
      on conflict do nothing
    ), consent as (
      insert into wishtree.campaign_contacts(gift_id,campaign_slug,email)
      select g.id,g.tree_slug,$8 from campaign_gift g join returned r on r.request_id=g.id
      where $8::text is not null on conflict do nothing
    )
    select g.id,exists(select 1 from campaign_gift) as "returnGift",
      (select coalesce(r.guest_tree_slug,'tam-'||c.id)
       from campaign_gift c left join wishtree.return_claims r on r.original_gift=c.id) as "guestTree"
    from gift_result g`, [slug,data.requestId,guestHash,name,wish,data.style,location,contact || null,senderSession,anonymous,art,music])
  if (!result.rows[0]) return c.json({error:'not_found_or_conflict'}, 409)
  const {id,returnGift,guestTree} = result.rows[0]
  const assigned=await c.env.DB.query<{slot:number|null}>('select scene_slot as slot from wishtree.gifts where id=$1',[id])
  const slot=assigned.rows[0]?.slot ?? null
  return c.json(returnGift ? {id,slot,returnGift,guestTree} : {id,slot},201)
})

api.post('/api/trees/:slug/ceremony',async c=>{
  const slug=c.req.param('slug')
  const session=await ownerSessionHash(getCookie(c,cookie))
  if(!session || !slugPattern.test(slug))return c.json({error:'not_found'},404)
  const data=await c.req.json().catch(()=>null)
  if(!data || typeof data.replay!=='boolean')return c.json({error:'validation'},400)
  const result=await c.env.DB.query<{state:'play'|'seen'|'locked'}>(
    `with owned as (
       select t.slug,t.opens_at,t.ceremony_event_at,
         exists(select 1 from wishtree.gifts g where g.tree_slug=t.slug and g.hidden_at is null
           and coalesce(g.opens_at,t.opens_at)<=now()) as has_ready
       from wishtree.trees t join wishtree.active_sessions s on s.account_id=t.owner_id
       where t.slug=$1 and s.token_hash=$2 and t.kind in ('personal','campaign')
     ), marked as (
       update wishtree.trees t set ceremony_event_at=t.opens_at from owned o
       where t.slug=o.slug and t.opens_at=o.opens_at and o.has_ready and t.opens_at<=now()
         and t.ceremony_event_at is distinct from t.opens_at
       returning t.slug
     )
     select case
       when not o.has_ready or o.opens_at>now() then 'locked'
       when exists(select 1 from marked) or ($3::boolean and o.ceremony_event_at=o.opens_at) then 'play'
       else 'seen'
     end as state from owned o`,[slug,session,data.replay])
  return result.rows[0]?c.json(result.rows[0]):c.json({error:'not_found'},404)
})

api.get('/api/trees/:slug/inbox', async c => {
  const sessionHash = await ownerSessionHash(getCookie(c,cookie))
  if (!sessionHash || !slugPattern.test(c.req.param('slug'))) return c.json({error:'not_found'},404)
  const after = c.req.query('after') ?? null
  const state=c.req.query('state') ?? 'all'
  if(!['all','locked','ready','opened'].includes(state))return c.json({error:'validation'},400)
  const slotValue=c.req.query('slot')
  if(slotValue!==undefined && (!/^\d{1,3}$/.test(slotValue) || after))return c.json({error:'validation'},400)
  const slot=slotValue===undefined?null:Number(slotValue)
  if (after && !uuid.test(after)) return c.json({error:'validation'},400)
  const result = await c.env.DB.query(
    `select t.opens_at<=now() as open, coalesce((
       select json_agg(gift) from (
         select g.id,g.style,coalesce(g.opens_at,t.opens_at) as "opensAt",g.opened_at as "openedAt"
         from wishtree.gifts g where g.tree_slug=t.slug and g.hidden_at is null
         and ($4::integer is null or g.scene_slot=$4)
         and ($5='all'
           or ($5='locked' and coalesce(g.opens_at,t.opens_at)>now())
           or ($5='ready' and g.opened_at is null and coalesce(g.opens_at,t.opens_at)<=now())
           or ($5='opened' and g.opened_at is not null))
         and ($3::uuid is null or (g.created_at,g.id) > (
           select created_at,id from wishtree.gifts where id=$3 and tree_slug=t.slug
         ))
         order by g.created_at,g.id limit 50
       ) gift
     ),'[]'::json) as gifts
     from wishtree.trees t join wishtree.accounts a on a.id=t.owner_id
     join wishtree.sessions s on s.account_id=a.id and s.password_version=a.password_version
     where t.slug=$1 and s.token_hash=$2 and s.expires_at>now() and a.suspended_at is null`,
    [c.req.param('slug'),sessionHash,after,slot,state])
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
  const result = await c.env.DB.query<{wish:string;sender:string;style:number;slot:number|null;canReply:boolean;art:string|null;music:string|null;source:string}>(
    `update wishtree.gifts g set opened_at=coalesce(g.opened_at,now())
      from wishtree.trees t
      where t.slug=g.tree_slug and g.id=$1 and t.slug=$2
      and coalesce(g.opens_at,t.opens_at)<=now() and g.hidden_at is null and t.kind<>'guest'
      and ((t.owner_id is null and t.kind='personal' and g.guest_hash=$3) or exists (
        select 1 from wishtree.active_sessions s where s.account_id=t.owner_id and s.token_hash=$4
      ))
      returning g.wish,g.sender,g.style,g.scene_slot as slot,g.card_art as art,g.card_music as music,
        coalesce(
          (select coalesce(nullif(c.brand_name,''),source.title) from wishtree.return_claims r
           join wishtree.gifts original on original.id=r.original_gift
           join wishtree.trees source on source.slug=original.tree_slug
           left join wishtree.campaigns c on c.tree_slug=source.slug where r.return_gift_id=g.id),
          (select source.title from wishtree.gifts original join wishtree.trees source on source.slug=original.tree_slug
           where original.id=g.reply_to),
          (select label from wishtree.campaign_locations where id=g.location_id),
          'Lời chúc gửi trực tiếp'
        ) as source,
        (t.kind='personal' and not g.anonymous and t.owner_id is not null and g.sender_account_id is not null and
          g.sender_account_id<>t.owner_id and g.reply_to is null and not exists(
            select 1 from wishtree.gifts response where response.reply_to=g.id
          )) as "canReply"`,
    [id,slug,guestHash,sessionHash])
  if (!result.rows[0]) return c.json({error:'not_found_or_sealed'}, 404)
  const {wish,sender,canReply,style,slot,art,music,source}=result.rows[0]
  return c.json({wish,sender,...(canReply?{canReply}:{}),...(c.req.query('scene')==='1'?{style,slot,art,music,source}:{})})
})

api.post('/api/trees/:slug/gifts/:id/link-sender',async c=>{
  const session=await ownerSessionHash(getCookie(c,cookie))
  const {slug,id}=c.req.param()
  const data=await c.req.json().catch(()=>null)
  if(!session || !slugPattern.test(slug) || !uuid.test(id) ||
     typeof data?.guestKey!=='string' || !uuid.test(data.guestKey))return c.json({error:'not_found'},404)
  const result=await c.env.DB.query(
    `update wishtree.gifts g set sender_account_id=s.account_id from wishtree.active_sessions s,wishtree.trees t
     where s.token_hash=$4 and t.slug=g.tree_slug and t.kind='personal'
     and g.tree_slug=$1 and g.id=$2 and g.guest_hash=$3 and not g.anonymous
     and (g.sender_account_id is null or g.sender_account_id=s.account_id) returning g.id`,
    [slug,id,await hash(data.guestKey.toLowerCase()),session])
  return result.rows[0] ? c.json({ok:true}) : c.json({error:'not_found'},404)
})

api.post('/api/trees/:slug/gifts/:id/reply',async c=>{
  const session=await ownerSessionHash(getCookie(c,cookie))
  const {slug,id}=c.req.param()
  const data=await c.req.json().catch(()=>null)
  const wish=typeof data?.wish==='string'?data.wish.trim():''
  if(!session || !slugPattern.test(slug) || !uuid.test(id))return c.json({error:'not_found'},404)
  if(!validWish(wish) || !validGiftStyle(data.style))return c.json({error:'validation'},400)
  const result=await c.env.DB.query(
    `insert into wishtree.gifts(tree_slug,request_id,guest_hash,sender,wish,style,sender_account_id,reply_to)
     select sender_tree.slug,gen_random_uuid(),'owner-only',a.display_name,$4,$5,a.id,g.id
     from wishtree.gifts g join wishtree.trees target on target.slug=g.tree_slug
     join wishtree.active_sessions s on s.account_id=target.owner_id
     join wishtree.accounts a on a.id=s.account_id
     join wishtree.trees sender_tree on sender_tree.owner_id=g.sender_account_id and sender_tree.kind='personal'
     where g.id=$1 and g.tree_slug=$2 and s.token_hash=$3 and target.kind='personal'
       and not g.anonymous and g.opened_at is not null and g.hidden_at is null and g.reply_to is null and target.owner_id<>sender_tree.owner_id
     on conflict(reply_to) do nothing returning id`,[id,slug,session,wish,data.style])
  return result.rows[0] ? c.json({ok:true},201) : c.json({error:'unavailable'},409)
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
       and s.token_hash=$3 and s.expires_at>now() and a.suspended_at is null
       returning g.id,a.id as actor
     )
     insert into wishtree.audit_log (actor,gift_id,action)
     select actor,id,'hide_wish' from hidden returning id`,[slug,id,sessionHash])
  if (!result.rows[0]) return c.json({error:'not_found'},404)
  return c.json({ok:true})
})

api.get('/api/trees/:slug/scene',async c=>{
  const slug=c.req.param('slug')
  if(!slugPattern.test(slug))return c.json({error:'not_found'},404)
  const result=await c.env.DB.query(
    `select coalesce((select json_agg(slot order by slot.s) from (
       select scene_slot as s,style as v from wishtree.gifts
       where tree_slug=t.slug and scene_slot is not null and hidden_at is null
     ) slot),'[]'::json) as gifts
     from wishtree.trees t where t.slug=$1 and t.kind<>'guest'`,[slug])
  return result.rows[0] ? c.json(result.rows[0]) : c.json({error:'not_found'},404)
})

api.post('/api/trees/:slug/settings',async c=>{
  const session=await ownerSessionHash(getCookie(c,cookie))
  const slug=c.req.param('slug')
  const data=await c.req.json().catch(()=>null)
  const title=typeof data?.title==='string' ? data.title.trim() : ''
  const opensAt=Date.parse(data?.opensAt ?? '')
  const backdrop=data?.backdrop ?? 'outdoor'
  const garland=data?.garland ?? 'gold'
  const music=data?.music ?? 'gentle'
  const size=data?.size
  const photo=data?.photo
  if(!session || !slugPattern.test(slug)) return c.json({error:'not_found'},404)
  if(!title || title.length>60 || !Number.isFinite(opensAt) || !['christmas','tet'].includes(data.theme) || !['outdoor','lodge','studio'].includes(backdrop) ||
     !['gold','rainbow','off'].includes(garland) || !['gentle','celebration','off'].includes(music) ||
     (size!==undefined && !['small','medium','large'].includes(size)) ||
     (photo!==undefined && photo!==null && !isTreePhoto(photo))) {
    return c.json({error:'validation'},400)
  }
  const result=await c.env.DB.query(
    `update wishtree.trees t set title=$2,theme=$3,backdrop=$6,garland=$7,music=$8,
       tree_size=coalesce($9,t.tree_size),
       background_photo=case when $10 then $11 else t.background_photo end,
       background_version=case when $10 then $12::uuid else t.background_version end,
       opens_at=case when t.opens_at<=now() or (t.kind='campaign' and exists(
         select 1 from wishtree.gifts g where g.tree_slug=t.slug
       )) then t.opens_at else $4::timestamptz end
     from wishtree.active_sessions s where s.token_hash=$5 and s.account_id=t.owner_id
     and t.slug=$1 and (t.kind='personal' or (t.kind='campaign' and exists(
       select 1 from wishtree.campaigns publication where publication.tree_slug=t.slug
       and publication.publication_state in ('legacy','draft') for no key update
     ))) returning t.opens_at as "opensAt", t.tree_size as size, t.background_version as "backgroundVersion"`,
    [slug,title,data.theme,new Date(opensAt).toISOString(),session,backdrop,garland,music,size ?? null,photo!==undefined,photo ?? null,photo?crypto.randomUUID():null])
  if(!result.rows[0])return c.json({error:'not_found'},404)
  return c.json(result.rows[0])
})

api.notFound(c => c.json({error:'not_found'}, 404))
export default api
