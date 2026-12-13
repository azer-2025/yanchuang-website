const test=require('node:test')
const assert=require('node:assert/strict')
const express=require('express')
const {once}=require('node:events')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {createPublicSite,root}=require('./dist/server/renderSite.js')

test('initial HTML has navigable published text without JS, never admin or draft data',async t=>{
 const app=express()
 const project={id:'one',title:'$& <img src=x>',summary:'"A" & B',paragraphs:['</p><script>bad()</script>'],private:'not-for-public'}
 const zones=[]
 app.use(createPublicSite('https://site.test',readFileSync(join(root,'index.html'),'utf8'),
  async()=>[project.id],async id=>id==='one'?project:undefined,
  async zone=>{
   zones.push(zone)
   return zone&&zone!=='software'?[]:[project,{...project,id:'../admin',title:'invalid-route'}]
  }))
 const server=app.listen(0,'127.0.0.1')
 t.after(()=>server.close())
 await once(server,'listening')
 async function body(path,status=200){
  const res=await fetch('http://127.0.0.1:'+server.address().port+path)
  assert.equal(res.status,status)
  const html=await res.text()
  assert.doesNotMatch(html,/not-for-public|invalid-route|<script>bad|<img src=x>/)
  return html.split('<body>')[1].split('</body>')[0]
 }
 for(const path of ['/','/cases','/cases?view=all','/other','/directions/software']){
  const markup=await body(path)
  assert.match(markup,/<h1>[^<]+<\/h1>/)
  assert.ok(markup.includes('href="/directions/software"'))
  assert.ok(markup.includes('href="/cases/one">$&amp; &lt;img src=x&gt;</a>'))
  assert.ok(markup.includes('<p>&quot;A&quot; &amp; B</p>'))
 }
 assert.doesNotMatch(await body('/directions/mechanical'),/cases\/one/)
 const detail=await body('/cases/one')
 assert.ok(detail.includes('<h1>$&amp; &lt;img src=x&gt;</h1>'))
 assert.ok(detail.includes('&lt;/p&gt;&lt;script&gt;bad()&lt;/script&gt;'))
 assert.doesNotMatch(await body('/cases/draft',404),/cases\/one|&lt;img/)
 assert.doesNotMatch(await body('/admin'),/<main>|cases\/one/)
 assert.deepEqual(zones,[undefined,undefined,undefined,undefined,'software','mechanical'])
})