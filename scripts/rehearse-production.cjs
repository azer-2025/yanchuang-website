// Loopback-only production entry rehearsal. Never accepts a database, host or credentials.
'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {tmpdir}=require('node:os')
const {randomBytes,randomInt,randomUUID}=require('node:crypto')
const {spawn,execFileSync}=require('node:child_process')
const {once}=require('node:events')
const {setTimeout:sleep}=require('node:timers/promises')
const net=require('node:net')
const http=require('node:http')
const https=require('node:https')
const {probe}=require('./monitor.cjs')
const loopback='127.0.0.1'
const host='yc-'+randomUUID()+'.test'
const origin='https://'+host
const clientIp='192.0.2.25',secondIp='2001:db8::8' // Documentation-only client addresses.

async function freePort(){
 for(let n=0;n<20;n++){
  const socket=net.createServer()
  try{
   await once(socket.listen(randomInt(18000,34000),loopback),'listening')
   const port=socket.address().port
   await new Promise(done=>socket.close(done))
   return String(port)
  }catch(error){if(!['EADDRINUSE','EACCES'].includes(error.code))throw error}
 }
 throw Error('No spare loopback port')
}

function certificate(root,env){
 const cfg=path.join(root,'test.cnf'),key=path.join(root,'test.key'),cert=path.join(root,'test.crt')
 fs.writeFileSync(cfg,'[req]\nprompt=no\ndistinguished_name=dn\nx509_extensions=ext\n[dn]\nCN='+host+
  '\n[ext]\nsubjectAltName=DNS:'+host+'\nextendedKeyUsage=serverAuth\n')
 execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-sha256',
  '-config',cfg,'-keyout',key,'-out',cert],{env,windowsHide:true,timeout:30000,stdio:'pipe'})
 return {key:fs.readFileSync(key),cert:fs.readFileSync(cert),minVersion:'TLSv1.2'}
}

function proxyFor(tls,apiPort,visitor){
 return https.createServer(tls,(req,res)=>{
  if(req.headers.host!==host){res.writeHead(400).end();return}
  const upstream=http.request({hostname:loopback,port:apiPort,path:req.url,method:req.method,agent:false,
   headers:{...req.headers,'x-forwarded-for':visitor,'x-forwarded-proto':'https',connection:'close'},
   signal:AbortSignal.timeout(8000)},response=>{
    res.writeHead(response.statusCode,response.headers)
    response.on('error',()=>res.destroy()).pipe(res)
   })
  upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end()})
  req.on('error',()=>upstream.destroy()).pipe(upstream)
 })
}

function httpsClient(port,ca){
 // Only the ephemeral transport port differs from a public HTTPS deployment.
 // No system DNS, trust-store changes, redirect following or disabled verification.
 return (url,status=200,{method='GET',cookie,body,sendOrigin=true}={})=>new Promise((resolve,reject)=>{
  const headers={host,'accept-encoding':'identity'}
  if(cookie)headers.cookie=cookie
  if(body){
   headers['content-type']='application/json'
   headers['x-yc-client']='studio'
   if(sendOrigin)headers.origin=origin
  }
  const request=https.request({hostname:loopback,port,servername:host,ca,rejectUnauthorized:true,
   minVersion:'TLSv1.2',method,path:url,headers,agent:false,signal:AbortSignal.timeout(10000)},response=>{
    response.setEncoding('utf8')
    let text=''
    response.on('error',reject)
    response.on('data',part=>{text+=part})
    response.on('end',()=>{
     if(!response.complete||response.statusCode!==status)
      return reject(Error(method+' '+url+': expected '+status+', received '+response.statusCode))
     resolve({text,headers:response.headers,json:()=>JSON.parse(text)})
    })
   })
  request.on('error',reject)
  request.end(body?JSON.stringify(body):undefined)
 })
}

async function verifyAttribution(first,second,cookie,login){
 // Both clients reach the same backend from the same trusted loopback peer.
 const signedIn=await second('/api/login',201,login)
 const other=signedIn.headers['set-cookie'][0].split(';')[0]
 const sessions=(await second('/api/admin/sessions',200,{cookie:other})).json()
 assert.equal(sessions.find(s=>s.current)?.ip,secondIp)
 const events=(await first('/api/admin/events?filter=auth',200,{cookie})).json()
 for(const ip of [clientIp,secondIp])
  assert.ok(events.rows.some(row=>row.ip===ip&&row.action==='登录成功'&&row.ok))
 await second('/api/logout',201,{method:'POST',cookie:other,body:{}})
 const form={method:'POST',body:{topic:'其他问题',wechat:'yc_fixture',consent:true}}
 for(let n=0;n<5;n++)await first('/api/inquiries',201,form)
 await first('/api/inquiries',429,form)
 await second('/api/inquiries',201,form)
 console.log('PASS two HTTPS visitor IPs: distinct sessions, login audit and independent inquiry limits')
}

async function verify(request,second,password,uploads){
 const healthy={ok:true,database:true,storage:true}
 const health=await request('/api/health')
 assert.deepEqual(health.json(),healthy)
 assert.match(health.headers['cache-control'],/\bno-store\b/)
 const {text:home}=await request('/')
 assert.ok(home.includes('<meta name="yc-origin" content="'+origin+'">'))
 assert.ok(home.includes('rel="canonical" href="'+origin+'/"')&&home.includes('<div id="root"><main>'))
 const bundle=home.match(/src="(\/assets\/[\w.-]+\.js)"/)?.[1]
 assert.ok(bundle)
 assert.match((await request(bundle)).headers['cache-control'],/\bimmutable\b/)
 assert.ok((await request('/robots.txt')).text.includes('Sitemap: '+origin+'/sitemap.xml'))
 assert.match((await request('/admin')).headers['x-robots-tag'],/noindex/)
 console.log('PASS HTTPS health, production HTML, canonical, JS cache, robots and admin noindex')

 await request('/api/admin/content',401)
 const login={method:'POST',body:{username:'admin',password}}
 await request('/api/login',403,{...login,sendOrigin:false})
 const signedIn=await request('/api/login',201,login)
 const session=signedIn.headers['set-cookie']?.[0]||''
 for(const attr of ['Secure','HttpOnly','SameSite=Strict','Path=/api'])
  assert.ok(session.split('; ').includes(attr),'Missing session cookie attribute '+attr)
 const cookie=session.split(';')[0]
 assert.ok(/^yc_session=[a-f0-9]{64}$/.test(cookie))
 const sessions=(await request('/api/admin/sessions',200,{cookie})).json()
 assert.equal(sessions.find(s=>s.current)?.ip,clientIp)
 const {data}=(await request('/api/admin/content',200,{cookie})).json()
 assert.equal(data.cases.length,0)
 assert.equal(data.contact.wechat,'')
 console.log('PASS anonymous guard, origin requirement, owner login, secure cookie, proxy IP and clean production seed')

 await verifyAttribution(request,second,cookie,login)
 const category=data.categories.find(c=>c.zone==='software')
 const id='rehearsal-'+randomUUID(),url='/cases/'+id
 const project={id,status:'draft',title:'临时合成案例',major:'软件',category:category.id,zone:category.zone,
  summary:'仅作隔离测试',stack:'',tags:'',features:'',visual:'',updated:'',featured:false,
  blocks:[{type:'text',id:'body',text:'测试正文 & 回归'}]}
 const created=(await request('/api/admin/projects',201,{method:'POST',body:{project},cookie})).json()
 const hidden=async()=>{
  await request('/api/projects/'+id,404)
  assert.match((await request(url,404)).headers['x-robots-tag'],/noindex/)
  for(const route of ['/','/sitemap.xml'])assert.ok(!(await request(route)).text.includes(id))
 }
 await hidden()
 const change=async(version,status)=>(await request('/api/admin/projects/'+id+'/status',200,
  {method:'PATCH',cookie,body:{version,status}})).json()
 const published=await change(created.version,'published')
 assert.equal((await request('/api/projects/'+id)).json().project.title,project.title)
 assert.ok((await request('/')).text.includes('href="'+url+'"'))
 assert.ok((await request('/sitemap.xml')).text.includes('<loc>'+origin+url+'</loc>'))
 const detail=(await request(url)).text
 assert.ok(detail.includes('rel="canonical" href="'+origin+url+'"')&&detail.includes('<p>测试正文 &amp; 回归</p>'))
 await change(published.version,'draft')
 await hidden()
 await request('/api/logout',201,{method:'POST',cookie,body:{}})
 await request('/api/admin/content',401,{cookie})
 console.log('PASS draft -> publish -> unpublish across API, SSR and sitemap; logout invalidated session')

 fs.renameSync(uploads,uploads+'.offline')
 try{
  assert.deepEqual((await request('/api/health',503)).json(),{ok:false,database:true,storage:false})
 }finally{fs.renameSync(uploads+'.offline',uploads)}
 assert.deepEqual((await request('/api/health')).json(),healthy)
 console.log('PASS temporary storage outage and recovery: HTTPS 200 -> 503 -> 200')
}

async function main(){
 if(process.platform!=='win32'||process.argv.length!==2)throw Error('Windows only. No arguments accepted.')
 process.chdir(path.resolve(__dirname,'..'))
 for(const file of ['server/.env.development','server/.env.production'])
  if(fs.existsSync(file))throw Error('Use a clean test checkout without '+file)
 const {reviewFingerprint}=await import('./release-plan.mjs')
 console.log('Local rehearsal only. Candidate SHA-256:',reviewFingerprint('.'))
 const env=Object.fromEntries(Object.entries(process.env).filter(([name])=>
  /^(PATH|PATHEXT|SYSTEMROOT|SYSTEMDRIVE|WINDIR|COMSPEC|TEMP|TMP|USERPROFILE|APPDATA|LOCALAPPDATA)$/i.test(name)))
 const temp=fs.realpathSync(tmpdir())
 const root=fs.mkdtempSync(path.join(temp,'yc-https-drill-'))
 const cluster=path.join(root,'cluster'),data=path.join(root,'app'),uploads=path.join(data,'uploads')
 const pid=path.join(cluster,'postgres17','postmaster.pid')
 let server,dev
 const proxies=[]
 const stop=new AbortController()
 const cancel=()=>stop.abort()
 process.once('SIGINT',cancel)
 process.once('SIGTERM',cancel)
 const postgres=action=>execFileSync(process.execPath,['server/postgres.cjs',action],
  {env:dev,windowsHide:true,timeout:120000,stdio:'inherit'})
 try{
  const tls=certificate(root,env)
  dev={...env,YC_ENV:'development',YC_DATA_DIR:cluster,YC_DB_MODE:'embedded',YC_DB_PORT:await freePort()}
  postgres('start')
  stop.signal.throwIfAborted()
  assert.equal(fs.readFileSync(path.join(cluster,'postgres17','PG_VERSION'),'utf8').trim(),'17')
  const prod={...env,YC_ENV:'production',YC_INQUIRIES:'true',YC_DATA_DIR:data,YC_UPLOAD_DIR:uploads,YC_ORIGIN:origin,
   YC_API_HOST:loopback,YC_API_PORT:await freePort(),YC_TRUSTED_PROXY:loopback,YC_DB_MODE:'external',
   YC_DB_HOST:loopback,YC_DB_PORT:dev.YC_DB_PORT,YC_DB_NAME:'yanchuang',YC_DB_USER:'yc_app',YC_DB_SSL:'false',
   YC_DB_PASSWORD:fs.readFileSync(path.join(cluster,'app.key'),'utf8').trim(),
   YC_INITIAL_ADMIN_PASSWORD:randomBytes(32).toString('hex')}
  const cfg=require('../server/dist/server/config.cjs').loadConfig('production',prod)
  assert.ok(cfg.production&&!cfg.embedded&&cfg.root===data&&cfg.uploads===uploads&&cfg.db.host===loopback&&
   cfg.db.port===Number(dev.YC_DB_PORT)&&cfg.apiHost===loopback&&cfg.hosts[0]===host)
  server=spawn(process.execPath,['server/production.cjs'],{env:prod,windowsHide:true,stdio:['ignore','ignore','inherit']})
  await once(server,'spawn')
  const deadline=Date.now()+30000
  while(!(await probe(cfg,1000)).ok){
   stop.signal.throwIfAborted()
   if(server.exitCode!==null||server.signalCode||Date.now()>deadline)throw Error('Production entry failed to start')
   await sleep(250)
  }
  console.log('PASS direct local health probe without forwarding headers')
  async function visitor(ip){
   const proxy=proxyFor(tls,cfg.apiPort,ip)
   proxies.push(proxy)
   await once(proxy.listen(0,loopback),'listening')
   const port=proxy.address().port
   await assert.rejects(httpsClient(port,[])('/'),{code:'DEPTH_ZERO_SELF_SIGNED_CERT'})
   const request=httpsClient(port,tls.cert)
   return (...args)=>{stop.signal.throwIfAborted();return request(...args)}
  }
  await verify(await visitor(clientIp),await visitor(secondIp),prod.YC_INITIAL_ADMIN_PASSWORD,uploads)
 }finally{
  for(const proxy of proxies)if(proxy.listening){
   proxy.closeAllConnections()
   await new Promise(done=>proxy.close(done))
  }
  if(server?.pid&&server.exitCode===null&&!server.signalCode){
   const exit=once(server,'exit')
   server.kill()
   await exit
  }
  if(fs.existsSync(pid))postgres('stop')
  assert.ok(!fs.existsSync(pid)&&path.dirname(root)===temp&&fs.realpathSync(root)===root&&
   /^yc-https-drill-[a-z0-9]{6}$/i.test(path.basename(root)))
  fs.rmSync(root,{recursive:true,maxRetries:5,retryDelay:250})
  process.removeListener('SIGINT',cancel)
  process.removeListener('SIGTERM',cancel)
 }
 stop.signal.throwIfAborted()
 console.log('PASS local production-mode rehearsal; isolated Nest, proxy and PG17 stopped, temporary data removed')
}
main().catch(error=>{console.error(error);process.exitCode=1})
