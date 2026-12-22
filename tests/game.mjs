import {PGlite} from '@electric-sql/pglite'
import {game} from '../supabase/functions/stepzy/game.mjs'
import {day} from '../supabase/functions/stepzy/stepzy-game.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const db=new PGlite()
const a=crypto.randomUUID(),b=crypto.randomUUID()
await db.exec('create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);')
await db.exec(fs.readFileSync('supabase/migrations/20261221000000_stepzy.sql','utf8'))
await db.exec("insert into auth.users values ('"+a+"'),('"+b+"');insert into stepzy.admins values ('"+a+"');")
async function call(id,action,params={},token=''){
const req=new Request('https://test.local/?admin=1',action?{method:'POST',headers:{'Content-Type':'application/json',authorization:'Bearer '+token},body:JSON.stringify({action,...params})}:{})
return db.transaction(async tx=>{
await tx.exec('set local search_path=pg_catalog,stepzy')
const result=await game(req,id,async(q,args)=>{let r=await tx.query(q,args);return Object.assign(r.rows,{count:r.affectedRows})})
return result.json()
})
}
const x=await call(a,'register',{name:'Alex',gender:'boy'}),y=await call(b,'register',{name:'Léa',gender:'girl'})
assert(x.admin&&!y.admin)
await assert.rejects(call(b,'admin-edit',{player:a,coins:900}),{status:403})
await call(b,'friend-request',{code:x.profile.code})
await call(a,'friend-respond',{friendship:(await call(a)).requests[0].id,accept:true})
await call(a,'admin-mission-send',{title:'Le parc',player:'all',target:100,reward:50})
await call(a,'duel-send',{code:y.profile.code,target:500})
const duel=(await call(b)).duels[0].id
await call(b,'duel-respond',{duel,accept:true})
const key=(await call(b,'sync-connect',{consent:true,provider:'android'})).syncToken
const sync=()=>call(null,'android-sync',{total:500,date:day()},key)
assert.equal((await sync()).newSteps,500)
assert.equal((await sync()).newSteps,0)
assert.equal((await call(a)).friends[0].steps,500)
const mission=(await call(b)).missions[0].id
await call(b,'mission-claim',{mission})
await assert.rejects(call(b,'mission-claim',{mission}))
await call(b,'duel-claim',{duel})
assert.equal((await call(b)).profile.coins,225)
await call(b,'sync-disconnect')
await assert.rejects(sync(),{status:401})
console.log('OK PostgreSQL • comptes, admin, amis, missions, duel, pas, récompenses et révocation')
await db.close()
