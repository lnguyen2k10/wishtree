import { Hono } from 'hono'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import type { Bindings } from './api'
import { hash } from './security.ts'
import { recoveryEmailAvailable, sendRecoveryEmail } from './mail.ts'

const routes = new Hono<{Bindings:Bindings}>()
const cookie = 'wishtree_session'
const sessionSeconds = 60 * 60 * 24 * 7
const usernameRule = /^[a-z0-9_]{3,24}$/
const tokenRule = /^[a-f0-9]{64}$/

function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve,reject) => {
    scrypt(password,salt,32,{N:32768,r:8,p:3,maxmem:64*1024*1024},(error,key) =>
      error ? reject(error) : resolve(key))
  })
}
async function passwordHash(password: string) {
  const salt = randomBytes(16).toString('hex')
  return salt + ':' + (await derive(password,salt)).toString('hex')
}

routes.use('/api/account/*', async (c,next) => {
  const ip = c.req.header('CF-Connecting-IP') ?? 'local'
  if (c.req.method === 'POST' && c.env.WRITE_LIMIT &&
      !(await c.env.WRITE_LIMIT.limit({key:'account:' + ip})).success) return c.json({error:'rate_limit'},429)
  await next()
})

routes.post('/api/account/:action', async c => {
  const action = c.req.param('action')
  if (action === 'logout') {
    const token = getCookie(c,cookie)
    if (token && tokenRule.test(token)) {
      await c.env.DB.query('delete from wishtree.sessions where token_hash=$1',[await hash(token)])
    }
    deleteCookie(c,cookie,{path:'/'})
    return c.json({ok:true})
  }

  if (!['register','login','recover'].includes(action)) return c.json({error:'not_found'},404)
  const data = await c.req.json().catch(() => null)
  if (typeof data?.username !== 'string' || !usernameRule.test(data.username) ||
      typeof data.password !== 'string' || data.password.length < 12 || data.password.length > 128) {
    return c.json({error:'validation'},400)
  }
  const {username,password} = data as {username:string;password:string}

  if (action === 'recover') {
    if (typeof data.recoveryCode !== 'string' || !tokenRule.test(data.recoveryCode)) {
      return c.json({error:'validation'},400)
    }
    const recoveryCode = randomBytes(32).toString('hex')
    const emailMethod=data.method==='email'
    const result = await c.env.DB.query(
      `with candidate as materialized (
         select id,password_version from wishtree.accounts where username=$2 and suspended_at is null for update
       ), consumed as (
         delete from wishtree.recovery_codes r using candidate a
         where not $5 and r.code_hash=$1 and r.account_id=a.id returning r.account_id
       ), email_consumed as (
         update wishtree.account_emails e set reset_hash=null,reset_expires_at=null from candidate a
         where $5 and e.account_id=a.id and e.reset_hash=$1 and e.reset_expires_at>now()
         and e.verified_email is not null returning e.account_id
       ), updated as (
         update wishtree.accounts a set password_hash=$3,password_version=gen_random_uuid() from candidate
         where a.id=candidate.id and a.password_version=candidate.password_version and
         (exists(select 1 from consumed) or exists(select 1 from email_consumed)) returning a.id
       ), expired as (
         update wishtree.account_emails e set reset_hash=null,reset_expires_at=null from updated
         where not $5 and e.account_id=updated.id
       ), revoked as (
         delete from wishtree.sessions s using updated where s.account_id=updated.id
       )
       , removed as (
         delete from wishtree.recovery_codes r using updated
         where r.account_id=updated.id and ($5 or r.code_hash<>$1)
       ), rotated as (
         insert into wishtree.recovery_codes(account_id,code_hash) select id,$4 from updated
       )
       select id from updated`,
      [await hash(data.recoveryCode),username,await passwordHash(password),await hash(recoveryCode),emailMethod])
    if (!result.rows[0]) return c.json({error:'invalid_recovery'},403)
    return c.json({ok:true,slug:'ca-nhan-'+username,recoveryCode})
  }

  const sessionToken = randomBytes(32).toString('hex')
  const sessionHash = await hash(sessionToken)
  let recoveryCode: string | undefined
  if (action === 'register') {
    const displayName = typeof data.displayName === 'string' ? data.displayName.trim() : ''
    if (!displayName || displayName.length > 60) return c.json({error:'validation'},400)
    recoveryCode = randomBytes(32).toString('hex')
    const result = await c.env.DB.query(
      `with account as (
         insert into wishtree.accounts (username,display_name,password_hash)
         values ($1,$2,$3) on conflict (username) do nothing returning id,password_version
       ), tree as (
         insert into wishtree.trees (slug,title,opens_at,owner_id)
         select $4,$5,opens_at,id from account cross join wishtree.trees where slug='giang-sinh'
       ), recovery as (
         insert into wishtree.recovery_codes (account_id,code_hash) select id,$6 from account
       )
       insert into wishtree.sessions(token_hash,account_id,expires_at,password_version)
       select $7,id,now()+interval '7 days',password_version from account returning account_id`,
      [username,displayName,await passwordHash(password),'ca-nhan-' + username,
        'Cây Giáng sinh của ' + displayName,await hash(recoveryCode),sessionHash])
    if (!result.rows[0]) return c.json({error:'username_taken'},409)
  } else {
    const result = await c.env.DB.query<{id:string; password_hash:string; display_name:string}>(
      'select id,password_hash,display_name from wishtree.accounts where username=$1 and suspended_at is null',[username])
    const account = result.rows[0]
    const [salt,stored] = (account?.password_hash ?? '0'.repeat(32) + ':' + '0'.repeat(64)).split(':')
    const derived = await derive(password,salt)
    if (!timingSafeEqual(derived,Buffer.from(stored,'hex')) || !account) return c.json({error:'invalid_credentials'},403)
    const inserted = await c.env.DB.query(
      `insert into wishtree.sessions(token_hash,account_id,expires_at,password_version)
       select $1,id,now()+interval '7 days',password_version from wishtree.accounts where id=$2 and password_hash=$3 and suspended_at is null for update
       returning account_id`,[sessionHash,account.id,account.password_hash])
    if (!inserted.rows[0]) return c.json({error:'invalid_credentials'},403)
  }

  setCookie(c,cookie,sessionToken,{httpOnly:true,sameSite:'Lax',secure:(c.env.PUBLIC_ORIGIN ?? c.req.url).startsWith('https://'),path:'/',maxAge:sessionSeconds})
  return c.json({slug:'ca-nhan-' + username,recoveryCode})
})

routes.get('/api/account/me', async c => {
  const token = getCookie(c,cookie)
  if (!token || !tokenRule.test(token)) return c.json({error:'unauthorized'},401)
  const result = await c.env.DB.query(
    `select a.display_name as "displayName",t.slug,e.verified_email as "recoveryEmail"
     from wishtree.sessions s join wishtree.accounts a on a.id=s.account_id and a.password_version=s.password_version
     join wishtree.trees t on t.owner_id=a.id and t.kind='personal'
     left join wishtree.account_emails e on e.account_id=a.id
     where s.token_hash=$1 and s.expires_at>now() and a.suspended_at is null`,[await hash(token)])
  if (!result.rows[0]) return c.json({error:'unauthorized'},401)
  return c.json({...result.rows[0] as object,emailAvailable:recoveryEmailAvailable(c.env)})
})

routes.get('/api/account/recovery-email/status',c=>c.json({available:recoveryEmailAvailable(c.env)}))

routes.post('/api/account/recovery-email/:action',async c=>{
  if(!recoveryEmailAvailable(c.env))return c.json({error:'email_unavailable'},503)
  const action=c.req.param('action')
  const data=await c.req.json().catch(()=>null)
  if(action==='request'){
    if(typeof data?.username!=='string' || !usernameRule.test(data.username))return c.json({ok:true})
    const code=randomBytes(32).toString('hex')
    const issued=await c.env.DB.query<{email:string}>(
      `update wishtree.account_emails e set reset_hash=$2,reset_expires_at=now()+interval '20 minutes',reset_sent_at=now()
       from wishtree.accounts a where a.id=e.account_id and a.username=$1 and a.suspended_at is null and e.verified_email is not null
       and (e.reset_sent_at is null or e.reset_sent_at<now()-interval '60 seconds') returning e.verified_email as email`,
      [data.username,await hash(code)])
    const email=issued.rows[0]?.email
    if(email){
      const job=sendRecoveryEmail(c.env,email,code,'reset').catch(()=>console.error('Recovery email delivery failed'))
      if(c.env.DEFER)c.env.DEFER(job)
      else await job
    }
    return c.json({ok:true})
  }

  const session=await ownerSessionHash(getCookie(c,cookie))
  if(!session)return c.json({error:'unauthorized'},401)
  if(action==='confirm'){
    if(typeof data?.code!=='string' || !tokenRule.test(data.code))return c.json({error:'validation'},400)
    const confirmed=await c.env.DB.query(
      `update wishtree.account_emails e set verified_email=pending_email,pending_email=null,
       verify_hash=null,verify_expires_at=null,reset_hash=null,reset_expires_at=null,reset_sent_at=null
       from wishtree.active_sessions s where s.account_id=e.account_id and s.token_hash=$1
       and e.verify_hash=$2 and e.verify_expires_at>now() returning verified_email as email`,
      [session,await hash(data.code)])
    return confirmed.rows[0] ? c.json(confirmed.rows[0]) : c.json({error:'invalid_code'},403)
  }
  if(action!=='setup')return c.json({error:'not_found'},404)
  const email=typeof data?.email==='string' ? data.email.trim().toLowerCase() : ''
  if(email.length>254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email) ||
     typeof data?.password!=='string' || data.password.length>128) return c.json({error:'validation'},400)
  const account=await c.env.DB.query<{id:string;password_hash:string;password_version:string}>(
    `select a.id,a.password_hash,a.password_version from wishtree.active_sessions s
     join wishtree.accounts a on a.id=s.account_id where s.token_hash=$1`,[session])
  const row=account.rows[0]
  if(!row)return c.json({error:'unauthorized'},401)
  const [salt,stored]=row.password_hash.split(':')
  if(!timingSafeEqual(await derive(data.password,salt),Buffer.from(stored,'hex')))return c.json({error:'invalid_credentials'},403)
  const code=randomBytes(32).toString('hex')
  const storedCode=await c.env.DB.query(
    `insert into wishtree.account_emails(account_id,pending_email,verify_hash,verify_expires_at)
     select id,$2,$3,now()+interval '20 minutes' from wishtree.accounts where id=$1 and password_version=$4
     on conflict(account_id) do update set pending_email=excluded.pending_email,
       verify_hash=excluded.verify_hash,verify_expires_at=excluded.verify_expires_at returning account_id`,
    [row.id,email,await hash(code),row.password_version])
  if(!storedCode.rows[0])return c.json({error:'unauthorized'},401)
  await sendRecoveryEmail(c.env,email,code,'verify')
  return c.json({ok:true})
})

export async function ownerSessionHash(value?: string) {
  return value && tokenRule.test(value) ? hash(value) : null
}

export { cookie }
export default routes
