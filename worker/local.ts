import { scryptSync } from 'node:crypto'
import { serve } from '@hono/node-server'
import { PGlite } from '@electric-sql/pglite'
import { readFile, readdir } from 'node:fs/promises'
import api from './api.ts'

const database = new PGlite(process.env.WISHTREE_DB_DIR || undefined)
const migrations = new URL('../supabase/migrations/', import.meta.url)
for (const name of (await readdir(migrations)).filter(name => name.endsWith('.sql')).sort()) {
  await database.exec(await readFile(new URL(name, migrations), 'utf8'))
}
const fixtures=process.env.WISHTREE_TEST_FIXTURES==='1'
const fixtureAdmin='10000000-0000-4000-8000-000000000001'
if(fixtures){
  const salt='0123456789abcdef0123456789abcdef'
  const hash=scryptSync('fixture-review-password',salt,32,{N:32768,r:8,p:3,maxmem:64*1024*1024}).toString('hex')
  await database.query(`insert into wishtree.accounts(id,username,display_name,password_hash)
    values ($1,'review_admin','Quản trị thử nghiệm',$2) on conflict(id) do nothing`,[fixtureAdmin,salt+':'+hash])
  await database.exec(`insert into wishtree.trees (slug,title,opens_at) values ('da-mo','Cây kiểm thử',now()-interval '1 hour') on conflict do nothing`)
}
serve({fetch:request => api.fetch(request,{DB:database,ADMIN_ACCOUNT_IDS:fixtures?fixtureAdmin:process.env.WISHTREE_ADMIN_ACCOUNT_IDS,VOUCHERS_APPROVED:process.env.WISHTREE_TEST_FIXTURES==='1' ? '1' : undefined,LUCKY_DRAW_APPROVED:process.env.WISHTREE_TEST_FIXTURES==='1' ? '1' : undefined,PUBLIC_ORIGIN:process.env.WISHTREE_PUBLIC_ORIGIN || 'http://127.0.0.1:5173'}), port:Number(process.env.WISHTREE_API_PORT ?? 8787), hostname:'127.0.0.1'})
