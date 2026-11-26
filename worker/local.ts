import { serve } from '@hono/node-server'
import { PGlite } from '@electric-sql/pglite'
import { readFile, readdir } from 'node:fs/promises'
import api from './api.ts'

const database = new PGlite(process.env.WISHTREE_DB_DIR || undefined)
const migrations = new URL('../supabase/migrations/', import.meta.url)
for (const name of (await readdir(migrations)).filter(name => name.endsWith('.sql')).sort()) {
  await database.exec(await readFile(new URL(name, migrations), 'utf8'))
}
if (process.env.WISHTREE_TEST_FIXTURES === '1') {
  await database.exec(`insert into wishtree.trees (slug,title,opens_at) values ('da-mo','Cây kiểm thử',now()-interval '1 hour') on conflict do nothing`)
}
serve({fetch:request => api.fetch(request,{DB:database,VOUCHERS_APPROVED:process.env.WISHTREE_TEST_FIXTURES==='1' ? '1' : undefined,LUCKY_DRAW_APPROVED:process.env.WISHTREE_TEST_FIXTURES==='1' ? '1' : undefined,PUBLIC_ORIGIN:process.env.WISHTREE_PUBLIC_ORIGIN || 'http://127.0.0.1:5173'}), port:Number(process.env.WISHTREE_API_PORT ?? 8787), hostname:'127.0.0.1'})
