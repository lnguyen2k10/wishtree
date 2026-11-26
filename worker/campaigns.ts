import { Hono } from 'hono'
import { getCookie } from 'hono/cookie'
import type { Bindings } from './api.ts'
import { cookie, ownerSessionHash } from './accounts.ts'
import { hash, uuid } from './security.ts'

const routes = new Hono<{Bindings:Bindings}>()

export function validCampaign(slug:string) {
  return slug.startsWith('thuong-hieu-') && uuid.test(slug.slice(12))
}

function validLogo(value:string) {
  if(value.length>500)return false
  try {
    const url=new URL(value)
    return url.protocol==='https:' && !url.username && !url.password
  } catch {return false}
}

routes.get('/api/campaigns', async c => {
  const sessionHash = await ownerSessionHash(getCookie(c,cookie))
  if (!sessionHash) return c.json({error:'unauthorized'},401)
  const result = await c.env.DB.query(
    `select t.slug,t.title,t.theme,t.opens_at as "opensAt",c.return_wish as "returnWish",
       c.brand_color as "brandColor",c.brand_name as "brandName",c.logo_url as "logoUrl",
       c.participation_terms as terms,c.publication_state as state,c.starts_at as "startsAt",c.vouchers_enabled as "vouchersEnabled",stats.gifts,stats.claimed,
       stats.opened,stats.hidden
     from wishtree.active_sessions s
     join wishtree.trees t on t.owner_id=s.account_id and t.kind='campaign'
     join wishtree.campaigns c on c.tree_slug=t.slug
     cross join lateral (
        select count(*)::int as gifts,count(r.claimed_at)::int as claimed,
          count(returned.opened_at)::int as opened,count(g.hidden_at)::int as hidden
        from wishtree.gifts g left join wishtree.return_claims r on r.original_gift=g.id
        left join wishtree.gifts returned on returned.id=r.return_gift_id where g.tree_slug=t.slug
     ) stats where s.token_hash=$1 order by t.slug`,[sessionHash])
  return c.json(result.rows)
})

routes.get('/api/campaigns/:slug/report', async c=>{
  const slug=c.req.param('slug')
  const session=await ownerSessionHash(getCookie(c,cookie))
  if(!session || !validCampaign(slug))return c.json({error:'not_found'},404)
  const result=await c.env.DB.query(
    `with owned as (
       select t.slug from wishtree.trees t join wishtree.active_sessions s on s.account_id=t.owner_id
       where t.slug=$1 and t.kind='campaign' and s.token_hash=$2
     ), per_location as (
       select g.location_id,count(*)::int as sent,count(r.claimed_at)::int as claimed,
         count(returned.opened_at)::int as opened,count(v.allocated_at)::int as allocated,
         count(v.redeemed_at)::int as redeemed
       from owned join wishtree.gifts g on g.tree_slug=owned.slug
       left join wishtree.return_claims r on r.original_gift=g.id
       left join wishtree.gifts returned on returned.id=r.return_gift_id
       left join wishtree.vouchers v on v.allocated_gift=returned.id and v.campaign_slug=owned.slug
       group by g.location_id
     ), report as (
       select l.id,l.label,l.visits::int as visits,coalesce(p.sent,0) as sent,coalesce(p.claimed,0) as claimed,
         coalesce(p.opened,0) as opened,coalesce(p.allocated,0) as allocated,coalesce(p.redeemed,0) as redeemed
       from owned join wishtree.campaign_locations l on l.campaign_slug=owned.slug
       left join per_location p on p.location_id=l.id
       union all
       select null,'Không qua QR',null,p.sent,p.claimed,p.opened,p.allocated,p.redeemed
       from per_location p where p.location_id is null
     )
     select owned.slug,
       (select coalesce(sum(visits),0)::int from report) as "qrVisits",
       (select coalesce(sum(sent),0)::int from report where id is not null) as "qrSent",
       (select coalesce(json_agg(report order by label,id),'[]'::json) from report) as rows
     from owned`,[slug,session])
  return result.rows[0] ? c.json(result.rows[0]) : c.json({error:'not_found'},404)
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
  const theme = data?.theme ?? 'christmas'
  const brandName = typeof data?.brandName === 'string' ? data.brandName.trim() : ''
  const brandColor = data?.brandColor ?? '#e9c580'
  const terms = typeof data?.terms === 'string' ? data.terms.trim() : ''
  const logoUrl = typeof data?.logoUrl === 'string' && data.logoUrl.trim() ? data.logoUrl.trim() : null
  const edit = data?.slug !== undefined
  if (!title || title.length > 60 || !wish || wish.length > 300 || !Number.isFinite(opensAt) ||
      (!edit && opensAt <= Date.now()) || !['christmas','tet'].includes(theme) ||
      brandName.length>60 || !/^#[0-9a-fA-F]{6}$/.test(brandColor) || terms.length>1200 ||
      (logoUrl!==null && !validLogo(logoUrl)) ||
      (edit && (typeof data.slug !== 'string' || !validCampaign(data.slug)))) {
    return c.json({error:'validation'},400)
  }
  const slug = edit ? data.slug : 'thuong-hieu-' + crypto.randomUUID()
  const schedule=new Date(opensAt).toISOString()
  if(edit){
    const optimized = await c.env.DB.query(
      `with tree as (
         update wishtree.trees t set title=$3,theme=$4,
           opens_at=case when t.opens_at<=now() or exists(select 1 from wishtree.gifts g where g.tree_slug=t.slug)
             then t.opens_at else $5::timestamptz end
         from wishtree.active_sessions s where t.slug=$2 and s.token_hash=$1 and s.account_id=t.owner_id
         and t.kind='campaign' and exists(select 1 from wishtree.campaigns publication where publication.tree_slug=t.slug
           and publication.publication_state in ('legacy','draft') for no key update) returning t.slug
       )
       update wishtree.campaigns c set return_wish=$6,brand_name=$7,brand_color=$8,logo_url=$9,
         participation_terms=case when exists(select 1 from wishtree.gifts g where g.tree_slug=c.tree_slug)
           or c.vouchers_enabled then c.participation_terms else $10 end
       from tree where c.tree_slug=tree.slug returning c.tree_slug as slug`,
       [sessionHash,slug,title,theme,schedule,wish,brandName,brandColor,logoUrl,terms])
    if(!optimized.rows[0])return c.json({error:'not_found'},404)
    return c.json(optimized.rows[0])
  }
  const result = await c.env.DB.query(
    `with tree as (
       insert into wishtree.trees(slug,title,opens_at,owner_id,kind,theme)
       select $2,$3,$4,s.account_id,'campaign',$5 from wishtree.active_sessions s
       where s.token_hash=$1 returning slug
     ) insert into wishtree.campaigns(tree_slug,return_wish,brand_name,brand_color,logo_url,participation_terms)
       select slug,$6,$7,$8,$9,$10 from tree returning tree_slug as slug`,
    [sessionHash,slug,title,schedule,theme,wish,brandName,brandColor,logoUrl,terms])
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
       where s.token_hash=$1 and s.expires_at>now() and a.suspended_at is null
     ), claimed as (
       update wishtree.return_claims r set claimed_at=now(),claimed_by=owner.id
       from owner where r.original_gift=$2 and r.token_hash=$3 and r.claimed_at is null
       returning r.original_gift,r.return_gift_id,owner.slug
     ), moved as (
       update wishtree.gifts g set tree_slug=claimed.slug,scene_slot=null
       from claimed where g.id=claimed.return_gift_id returning g.id
     ), legacy as (
       insert into wishtree.gifts(tree_slug,request_id,guest_hash,sender,wish,style,opens_at)
       select claimed.slug,gen_random_uuid(),'owner-only',t.title,c.return_wish,1,t.opens_at
       from claimed join wishtree.gifts original on original.id=claimed.original_gift
       join wishtree.campaigns c on c.tree_slug=original.tree_slug
       join wishtree.trees t on t.slug=c.tree_slug where claimed.return_gift_id is null returning id
     )
     select id from moved union all select id from legacy`,
    [sessionHash,data.id,await hash(data.guestKey.toLowerCase())])
  if (!result.rows[0]) return c.json({error:'not_found_or_claimed'},409)
  return c.json(result.rows[0],201)
})

routes.get('/api/campaigns/:slug/locations', async c=>{
  const session=await ownerSessionHash(getCookie(c,cookie))
  const slug=c.req.param('slug')
  if(!session || !validCampaign(slug))return c.json({error:'not_found'},404)
  const result=await c.env.DB.query(
    `select t.slug,coalesce((select json_agg(loc) from (
      select l.id,l.label,l.visits::int,count(g.id)::int as gifts
      from wishtree.campaign_locations l left join wishtree.gifts g on g.location_id=l.id
      where l.campaign_slug=t.slug group by l.id order by l.label
    ) loc),'[]'::json) as locations
    from wishtree.trees t join wishtree.active_sessions s on s.account_id=t.owner_id
    where t.slug=$1 and s.token_hash=$2 and t.kind='campaign'`,[slug,session])
  return result.rows[0] ? c.json(result.rows[0]) : c.json({error:'not_found'},404)
})

routes.post('/api/campaigns/:slug/locations',async c=>{
  const session=await ownerSessionHash(getCookie(c,cookie))
  const slug=c.req.param('slug')
  if(!session || !validCampaign(slug))return c.json({error:'not_found'},404)
  const data=await c.req.json().catch(()=>null)
  const label=typeof data?.label==='string' ? data.label.trim() : ''
  if(!label || label.length>80)return c.json({error:'validation'},400)
  const result=await c.env.DB.query(
    `insert into wishtree.campaign_locations(campaign_slug,label)
     select t.slug,$3 from wishtree.trees t join wishtree.active_sessions s on s.account_id=t.owner_id
     where t.slug=$1 and s.token_hash=$2 and t.kind='campaign'
     on conflict(campaign_slug,label) do update set label=excluded.label
     returning id,label`,[slug,session,label])
  return result.rows[0] ? c.json(result.rows[0],201) : c.json({error:'not_found'},404)
})

routes.post('/api/campaigns/:slug/visit',async c=>{
  const slug=c.req.param('slug')
  const data=await c.req.json().catch(()=>null)
  if(!validCampaign(slug) || typeof data?.location!=='string' || !uuid.test(data.location))return c.body(null,204)
  const ip=c.req.header('CF-Connecting-IP') ?? 'local'
  if(c.env.WRITE_LIMIT && !(await c.env.WRITE_LIMIT.limit({key:'visit:'+ip})).success)return c.body(null,204)
  await c.env.DB.query(
    `update wishtree.campaign_locations l set visits=l.visits+1
     from wishtree.campaigns c join wishtree.trees t on t.slug=c.tree_slug
     where l.campaign_slug=$1 and l.id=$2 and c.tree_slug=l.campaign_slug
       and (c.publication_state='legacy' or
         (c.publication_state='scheduled' and c.starts_at<=now() and t.opens_at>now()))`,[slug,data.location])
  return c.body(null,204)
})

routes.post('/api/guest-trees/:slug/:action',async c=>{
  const {slug,action}=c.req.param()
  const data=await c.req.json().catch(()=>null)
  if(!slug.startsWith('tam-') || !uuid.test(slug.slice(4)) || typeof data?.guestKey!=='string' ||
     !uuid.test(data.guestKey) || !['read','open'].includes(action))return c.json({error:'not_found'},404)
  const params=[slug,await hash(data.guestKey.toLowerCase())]
  if(action==='open'){
    const result=await c.env.DB.query(
      `update wishtree.gifts g set opened_at=coalesce(g.opened_at,now())
       from wishtree.return_claims r
       where r.return_gift_id=g.id and r.guest_tree_slug=$1 and r.token_hash=$2
       and r.claimed_at is null and g.tree_slug=$1 and g.hidden_at is null and g.opens_at<=now()
       returning g.id,g.wish,g.sender`,params)
    return result.rows[0] ? c.json(result.rows[0]) : c.json({error:'not_found_or_sealed'},404)
  }
  const result=await c.env.DB.query(
    `select t.title,t.theme,t.opens_at as "opensAt",g.opened_at as "openedAt",now() as now,
       json_build_array(json_build_object('s',g.scene_slot,'v',g.style)) as "sceneGifts"
     from wishtree.return_claims r join wishtree.trees t on t.slug=r.guest_tree_slug
     join wishtree.gifts g on g.id=r.return_gift_id and g.tree_slug=t.slug
     where t.slug=$1 and r.token_hash=$2 and r.claimed_at is null and g.hidden_at is null`,params)
  return result.rows[0] ? c.json(result.rows[0]) : c.json({error:'not_found'},404)
})

routes.get('/api/campaigns/:slug/contacts',async c=>{
  const session=await ownerSessionHash(getCookie(c,cookie))
  const slug=c.req.param('slug')
  const previous=c.req.query('after') ?? null
  if(!session || !validCampaign(slug) || (previous && !uuid.test(previous)))return c.json({error:'not_found'},404)
  const result=await c.env.DB.query(
    `select t.slug,coalesce((select json_agg(item) from (
      select gift_id as id,email,consented_at as "consentedAt"
      from wishtree.campaign_contacts where campaign_slug=t.slug and revoked_at is null
      and ($3::uuid is null or gift_id>$3) order by gift_id limit 100
    ) item),'[]'::json) as contacts
    from wishtree.trees t join wishtree.active_sessions s on s.account_id=t.owner_id
    where t.slug=$1 and s.token_hash=$2 and t.kind='campaign'`,[slug,session,previous])
  return result.rows[0] ? c.json(result.rows[0]) : c.json({error:'not_found'},404)
})

routes.post('/api/campaigns/:slug/contacts/revoke',async c=>{
  const slug=c.req.param('slug')
  const data=await c.req.json().catch(()=>null)
  if(!validCampaign(slug) || typeof data?.id!=='string' || !uuid.test(data.id) ||
     typeof data?.guestKey!=='string' || !uuid.test(data.guestKey))return c.json({error:'not_found'},404)
  await c.env.DB.query(
    `update wishtree.campaign_contacts contact set email=null,revoked_at=now()
     from wishtree.gifts g where g.id=$2 and g.tree_slug=$1 and g.guest_hash=$3
     and contact.gift_id=g.id and contact.revoked_at is null`,[slug,data.id,await hash(data.guestKey.toLowerCase())])
  return c.json({ok:true})
})

export default routes
