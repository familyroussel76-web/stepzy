import vm from 'node:vm'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {fresh,catalog} from '../supabase/functions/stepzy/stepzy-game.mjs'
for(const logged of [false,true]){
const nodes={},view={registered:true,admin:false,profile:{...fresh('Alex','boy'),code:'SZ-TEST'},friends:[],requests:[],duels:[],missions:[],catalog,economy:{rate:100}}
const ctx=vm.createContext({navigator:{userAgent:'Android'},location:{href:'https://abc.github.io/stepzy/',hash:''},history:{replaceState(){}},document:{querySelector:s=>nodes[s]??={innerHTML:'',showModal(){}},addEventListener(){}},setInterval(){},URL,console,fetch:async(url)=>{assert.equal(url,'https://test.supabase.co/functions/v1/stepzy');return Response.json(view)},window:{STEPZY:{url:'https://test.supabase.co',key:'sb_publishable_test'},supabase:{createClient:()=>({auth:{getSession:async()=>({data:{session:logged?{access_token:'test'}:null}})}})}}})
for(const p of ['mobile.js','auth.js','game/app.js'])vm.runInContext(fs.readFileSync('docs/'+p,'utf8'),ctx)
await new Promise(r=>setTimeout(r,25))
assert.match(nodes['#app'].innerHTML,logged?/Mon objectif/:/Créer mon compte/)
if(logged){vm.runInContext('androidGuide()',ctx);assert.match(nodes['#modal'].innerHTML,/Connecter Android/)}
}
console.log('OK interface • inscription, accueil, configuration Android')
