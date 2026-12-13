// Build both packages first. No database or production credentials are needed.
const test=require('node:test')
const assert=require('node:assert/strict')
const express=require('express')
const {once}=require('node:events')
const {readFileSync,readdirSync}=require('node:fs')
const {join}=require('node:path')
const {createPublicSite,root}=require('./dist/server/renderSite.js')

test('production shell: public URLs, published content, safe head, HTTP status',async t=>{
 const app=express()
 const origin='https://site.test'
 const row={id:'demo-1',title:'项目 $& </title><script>bad()</script>',summary:'测试 "</script> 结果'}
 app.use(createPublicSite(origin,readFileSync(join(root,'index.html'),'utf8'),async()=>[row.id],async id=>id===row.id?row:undefined))
 app.get('/api/check',(_,res)=>res.send('passed through'))
 const server=app.listen(0,'127.0.0.1')
 t.after(()=>server.close())
 await once(server,'listening')
 const request=(path,method='GET')=>fetch('http://127.0.0.1:'+server.address().port+path,{method,redirect:'manual'})
 const titles=new Set()
 for(const url of ['/','/cases','/cases?view=all','/directions/software','/directions/mechanical','/directions/management','/directions/embedded','/other','/cases/demo-1']){
  const res=await request(url)
  assert.equal(res.status,200,url)
  const html=await res.text()
  assert.ok(html.includes('rel="canonical" href="'+origin+url+'"'))
  assert.ok(html.includes('property="og:url" content="'+origin+url+'"'))
  assert.ok(!html.includes('<script>bad()'))
  const data=JSON.parse(html.match(/type="application\/ld\+json">([^<]+)<\/script>/)[1])
  assert.equal(data.url,origin+url)
  assert.ok(!titles.has(data.name))
  titles.add(data.name)
  if(url==='/cases/demo-1')assert.ok(data.name.startsWith(row.title))
 }
 for(const bad of ['/cases/missing','/cases/demo-1/extra','/directions/software/x','/directions/xxx','/ocean-preview','/obol-preview','/admin/fake','/index.html','/server/main.ts','/assets/bad.map','/shipcraft-footer.html']){
  const res=await request(bad)
  assert.equal(res.status,404,bad)
  const html=await res.text()
  assert.match(html,/noindex/)
  assert.doesNotMatch(html,/canonical|application\/ld\+json/)
 }
 assert.equal((await request('/cases/missing','HEAD')).status,404)
 assert.equal((await request('/cases/demo-1','HEAD')).status,200)
 assert.equal((await request('/about')).headers.get('location'),'/#about')
 assert.match(await (await request('/computer')).text(),/canonical" href="https:\/\/site.test\/directions\/software"/)
 for(const url of ['/admin/analytics','/admin/inquiries']){
  const page=await request(url)
  assert.equal(page.status,200,url)
  assert.match(await page.text(),/noindex/)
 }
 assert.equal(await (await request('/api/check')).text(),'passed through')
 assert.ok((await (await request('/robots.txt')).text()).includes('Sitemap: '+origin+'/sitemap.xml'))
 const xml=await (await request('/sitemap.xml')).text()
 assert.match(xml,/\/cases\/demo-1<\/loc>/)
 assert.doesNotMatch(xml,/admin|preview|missing|computer/)
 const assets=readdirSync(root,{recursive:true,withFileTypes:true}).filter(file=>file.isFile()&&file.name!=='index.html')
 const {relative}=require('node:path')
 for(const file of assets){
  const path='/'+relative(root,join(file.parentPath,file.name)).replaceAll('\\','/')
  assert.equal((await request(path,'HEAD')).status,200,path)
 }
 assert.equal((await request('/media/ocean/douyin-ocean-plate-surface-clarity.webp','HEAD')).status,200)
})
