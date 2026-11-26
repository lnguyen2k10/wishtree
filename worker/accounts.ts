import { Hono } from 'hono'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import type { Bindings } from './api'
import { hash } from './security.ts'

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
    const result = await c.env.DB.query(
      `with consumed as (
         delete from wishtree.recovery_codes r using wishtree.accounts a
         where r.code_hash=$1 and r.account_id=a.id and a.username=$2 returning r.account_id
       ), updated as (
         update wishtree.accounts a set password_hash=$3,password_version=gen_random_uuid() from consumed
         where a.id=consumed.account_id returning a.id
       ), revoked as (
         delete from wishtree.sessions s using updated where s.account_id=updated.id
       )
       select id from updated`,
      [await hash(data.recoveryCode),username,await passwordHash(password)])
    if (!result.rows[0]) return c.json({error:'invalid_recovery'},403)
    return c.json({ok:true})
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
      'select id,password_hash,display_name from wishtree.accounts where username=$1',[username])
    const account = result.rows[0]
    const [salt,stored] = (account?.password_hash ?? '0'.repeat(32) + ':' + '0'.repeat(64)).split(':')
    const derived = await derive(password,salt)
    if (!timingSafeEqual(derived,Buffer.from(stored,'hex')) || !account) return c.json({error:'invalid_credentials'},403)
    const inserted = await c.env.DB.query(
      `insert into wishtree.sessions(token_hash,account_id,expires_at,password_version)
       select $1,id,now()+interval '7 days',password_version from wishtree.accounts where id=$2 and password_hash=$3 for update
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
    `select a.display_name as "displayName",t.slug
     from wishtree.sessions s join wishtree.accounts a on a.id=s.account_id and a.password_version=s.password_version
     join wishtree.trees t on t.owner_id=a.id and t.kind='personal'
     where s.token_hash=$1 and s.expires_at>now()`,[await hash(token)])
  if (!result.rows[0]) return c.json({error:'unauthorized'},401)
  return c.json(result.rows[0])
})

export async function ownerSessionHash(value?: string) {
  return value && tokenRule.test(value) ? hash(value) : null
}

export { cookie }
export default routes
