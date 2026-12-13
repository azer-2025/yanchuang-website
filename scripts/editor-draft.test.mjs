import test from 'node:test'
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
