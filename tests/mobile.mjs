import vm from 'node:vm'
import fs from 'node:fs'
import assert from 'node:assert/strict'
for(const provider of ['apple','android']){
 const sent=[],window=provider==='apple'?{webkit:{messageHandlers:{steps:{postMessage:m=>sent.push(m)}}}}:{StepzyDevice:{send:s=>sent.push(JSON.parse(s))}}
 const snapshot={registered:true,profile:{code:'SZ-TEST'},syncConnected:true,syncProvider:provider}
 const ctx=vm.createContext({window,snapshot,esc:String,action:(a,b)=>{assert.equal(a,'sync-connect');assert.equal(b.provider,provider);assert.equal(b.consent,true);sent.push(a)}})
 vm.runInContext(fs.readFileSync('docs/mobile.js','utf8'),ctx)
 window.deviceInit(snapshot)
 assert.equal(sent.shift().op,'check')
 ctx.deviceReady('wrong')
 assert.equal(sent.length,0)
 ctx.deviceReady('SZ-TEST')
 assert.equal(sent.shift(),'sync-connect')
 window.deviceSave('test-token')
 assert.equal(sent.shift().token,'test-token')
 assert.ok(!window.nativePanel('test').includes('test-token'))
 window.deviceInit({blocked:true})
 assert.equal(sent.shift().op,'stop')
 console.log('OK bridge',provider)
}
