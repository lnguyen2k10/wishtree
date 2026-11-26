import test from 'node:test'
import { strict as assert } from 'node:assert'
import { readFile, readdir } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import api from '../worker/api.ts'

const migrations = new URL('../supabase/migrations/',import.meta.url)

async function database() {
  const db=new PGlite()
  for(const file of (await readdir(migrations)).filter(file=>file.endsWith('.sql')).sort()){
    await db.exec(await readFile(new URL(file,migrations),'utf8'))
  }
  return db
}

test('one tree supports 1,000 unique persistent visual positions and two overflow gifts',async ()=>{
  const db=await database()
  try{
    await db.exec(`insert into wishtree.gifts(tree_slug,request_id,guest_hash,sender,wish,style)
      select 'giang-sinh',gen_random_uuid(),'integration',x::text,'Happy holidays',x%3
      from generate_series(1,1002) x`)
    const capacity=await db.query(`select count(*)::int as total,count(scene_slot)::int as placed,
      count(distinct scene_slot)::int as distinct,min(scene_slot) as first,max(scene_slot) as last
      from wishtree.gifts where tree_slug='giang-sinh'`)
    assert.deepEqual(capacity.rows[0],{total:1002,placed:1000,distinct:1000,first:0,last:999})
    const marker=await db.query('select id from wishtree.gifts where tree_slug=$1 and scene_slot=0',['giang-sinh'])
    await db.query('update wishtree.gifts set hidden_at=now() where id=$1',[marker.rows[0].id])
    const scene=await api.request('http://localhost/api/trees/giang-sinh/scene',{}, {DB:db})
    assert.equal(scene.status,200)
    const {gifts}=await scene.json()
    assert.equal(gifts.length,999)
    assert.deepEqual(gifts[0],{s:1,v:2})
    assert.equal(gifts.at(-1).s,999)
  }finally{await db.close()}
})

test('verified recovery email can reset a password once and rotates offline recovery',async ()=>{
  const db=await database()
  const delivery=[]
  const env={DB:db,SEND_RECOVERY_EMAIL:async(to,code,purpose)=>delivery.push({to,code,purpose})}
  const post=(path,data,cookie)=>api.request('http://localhost'+path,{
    method:'POST',headers:{Origin:'http://localhost','Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},
    body:JSON.stringify(data)
  },env)
  const username='test_email_user'
  const password='testing-email-password'
  try{
    const response=await post('/api/account/register',{username,password,displayName:'Email test'})
    assert.equal(response.status,200)
    const oldRecovery=(await response.json()).recoveryCode
    const cookie=response.headers.get('set-cookie').split(';')[0]
    const email='wishtree@example.test'
    assert.equal((await post('/api/account/recovery-email/setup',{email,password},cookie)).status,200)
    assert.equal(delivery[0].purpose,'verify')
    await post('/api/account/recovery-email/request',{username})
    assert.equal(delivery.length,1)
    assert.equal((await post('/api/account/recovery-email/confirm',{code:delivery[0].code},cookie)).status,200)
    await post('/api/account/recovery-email/request',{username})
    assert.equal(delivery[1].purpose,'reset')
    const payload={username,password:'testing-email-password-new',method:'email',recoveryCode:delivery[1].code}
    const recovery=await post('/api/account/recover',payload)
    assert.equal(recovery.status,200)
    assert.notEqual((await recovery.json()).recoveryCode,oldRecovery)
    assert.equal((await post('/api/account/recover',payload)).status,403)
    assert.equal((await post('/api/account/recover',{...payload,method:'code',recoveryCode:oldRecovery})).status,403)
    assert.equal((await api.request('http://localhost/api/account/me',{headers:{Cookie:cookie}},env)).status,401)
  }finally{await db.close()}
})
