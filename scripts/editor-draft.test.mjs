import test from 'node:test'
import {openDraftStore} from '../src/studio/draftDevice.ts'
import assert from 'node:assert/strict'
import {draftKey,readDraft,scheduleDraft,clearEditorDrafts} from '../src/studio/editorDraft.ts'

const data={id:'abc',title:'',major:'',category:'',summary:'work',stack:'',tags:'',features:'',
 visual:'system',updated:'',featured:false,status:'draft',blocks:[{id:'a',type:'text',text:'in progress'}]}
const raw=JSON.stringify({version:4,when:10,data})
const scope='a'.repeat(64)
test('tab storage separates projects, creation, and login sessions',()=>{
 assert.equal(new Set([draftKey(scope),draftKey(scope,'new'),draftKey(scope,'abc'),
  draftKey('b'.repeat(64),'abc')]).size,4)
 assert.throws(()=>draftKey(undefined))
})
test('partial work is recoverable only against the same version and project',()=>{
 assert.deepEqual(readDraft(raw,4,'abc'),{kind:'ready',saved:{version:4,when:10,data}})
 assert.equal(readDraft(raw,5,'abc').kind,'conflict')
 assert.equal(readDraft(raw,4,'xyz').kind,'invalid')
 assert.equal(readDraft(null,4,'abc'),null)
 assert.equal(readDraft(JSON.stringify({version:0,when:10,data}),0).kind,'ready')
})
test('malformed drafts never enter the editor',()=>{
 for(const bad of ['{','null',raw.replace('"work"','{}'),raw.replace('"text":"in progress"','"text":0'),
  JSON.stringify({version:4,when:10,data:{...data,cover:{id:'m',kind:'image',name:'pic',src:'https://example.org'}}})])
  assert.equal(readDraft(bad,4,'abc').kind,'invalid')
})
test('debounce, page exit flush and successful manual save cancellation',t=>{
 t.mock.timers.enable({apis:['setTimeout']})
 const events=[]
 const a=scheduleDraft(()=>events.push('a'))
 t.mock.timers.tick(500)
 a.cancel()
 scheduleDraft(()=>events.push('b'))
 t.mock.timers.tick(599)
 assert.deepEqual(events,[])
 t.mock.timers.tick(1)
 const c=scheduleDraft(()=>events.push('c'))
 c.flush();c.flush()
 const d=scheduleDraft(()=>events.push('d'))
 d.cancel();d.flush()
 t.mock.timers.tick(1000)
 assert.deepEqual(events,['b','c'])
})
test('logout clears only editor data and tolerates unavailable storage',()=>{
 const keys=[draftKey(scope),draftKey(scope,'abc'),'other']
 globalThis.sessionStorage={get length(){return keys.length},key:i=>keys[i],removeItem:k=>keys.splice(keys.indexOf(k),1)}
 try{clearEditorDrafts();assert.deepEqual(keys,['other'])}
 finally{delete globalThis.sessionStorage}
 assert.doesNotThrow(clearEditorDrafts)
})

const session={draftScope:scope,secret:Buffer.alloc(32,7).toString('base64'),expires:Date.now()+400000}
function memory(){
 const values=new Map()
 return {get length(){return values.size},key:i=>[...values.keys()][i]??null,
  getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k),values}
}
function stores(t){
 const device=memory(),tab=memory()
 globalThis.localStorage=device
 globalThis.sessionStorage=tab
 t.after(()=>{delete globalThis.localStorage;delete globalThis.sessionStorage})
 return {device,tab}
}
const open=(config=session,version=4,id='abc')=>openDraftStore(config,version,id)
const write=async(store,title)=>{
 const staged=store.stage({...data,title})
 await staged.ready
 return staged.flush()
}
test('close and reopen recovers ciphertext only within the same authenticated session',async t=>{
 const {device}=stores(t)
 const vault=await open()
 assert.equal(await write(vault,'private-name'),'device')
 const raw=JSON.stringify([...device.values.entries()])
 assert.ok(!raw.includes('private-name')&&!raw.includes(session.secret)&&!raw.includes(scope))
 globalThis.sessionStorage=memory() // new tab
 assert.equal((await open()).copies[0].recovery.saved.data.title,'private-name')
 assert.equal((await open(session,5)).copies[0].recovery.kind,'conflict')
 assert.equal((await open(session,4,'def')).copies.length,0)
 assert.equal((await open({...session,draftScope:'b'.repeat(64)})).copies.length,0)
 const wrong=await open({...session,secret:Buffer.alloc(32,8).toString('base64')})
 assert.equal(wrong.copies[0].recovery.kind,'invalid')
 assert.equal(device.length,1)
 await assert.rejects(open({...session,expires:Date.now()-1}))
})
test('two tabs do not overwrite each other, and only a confirmed snapshot is cleared',async t=>{
 stores(t)
 const first=await open(),second=await open()
 await Promise.all([write(first,'First'),write(second,'Second')])
 const third=await open()
 assert.deepEqual(third.copies.map(c=>c.recovery.saved.data.title).sort(),['First','Second'])
 const restored=third.copies.find(c=>c.recovery.saved.data.title==='First')
 await write(first,'Changed after recovery')
 await write(third,'Third')
 third.saved(restored)
 assert.deepEqual((await open()).copies.map(c=>c.recovery.saved.data.title).sort(),['Changed after recovery','Second'])
 second.saved()
 assert.equal((await open()).copies.length,1)
})
test('late encryption, new edits, successful save and cross-tab logout cannot resurrect drafts',async t=>{
 const {device,tab}=stores(t)
 const store=await open()
 const late=store.stage(data)
 assert.equal(late.flush(),'tab')
 await write(store,'newer')
 await late.ready
 assert.equal(late.flush(),'stopped')
 assert.equal(tab.length,0)
 const pending=store.stage(data)
 store.saved()
 await pending.ready
 assert.equal(pending.flush(),'stopped')
 assert.equal(device.length,0)
 const other=await open()
 const after=other.stage(data)
 clearEditorDrafts()
 await after.ready
 assert.equal(after.flush(),'stopped')
 assert.equal((await open()).copies.length,0)
})
test('quota fallback never writes plaintext to persistent storage or destroys a prior copy',async t=>{
 const {device,tab}=stores(t)
 const vault=await open()
 await write(vault,'first')
 device.setItem=()=>{throw Error('full')}
 assert.equal(await write(vault,'temporary only'),'tab')
 assert.equal(device.length,1)
 assert.equal(tab.length,1)
 tab.values.clear()
 tab.setItem=()=>{throw Error('full')}
 await assert.rejects(write(vault,'lost'))
 assert.equal((await open()).copies[0].recovery.saved.data.title,'first')
 globalThis.sessionStorage=memory()
 const alternate=await open()
 assert.equal(await write(alternate,'new in-tab'),'tab')
 assert.ok(!JSON.stringify([...device.values]).includes('new in-tab'))
 assert.equal((await open()).copies.length,2)
})
test('old tab drafts remain recoverable and corrupted persistent data is not replaced silently',async t=>{
 const {device,tab}=stores(t)
 tab.setItem(draftKey(scope,'abc'),raw)
 const vault=await open()
 assert.equal(vault.copies[0].recovery.kind,'ready')
 await write(vault,'valid')
 const key=device.key(0)
 device.setItem(key,'corrupt')
 const next=await open()
 assert.ok(next.copies.some(c=>c.recovery.kind==='invalid'))
 await write(next,'other')
 assert.equal(device.getItem(key),'corrupt')
})
