const {test}=require('node:test')
const assert=require('node:assert/strict')
const {join}=require('node:path')
const {tmpdir}=require('node:os')
const {loadConfig}=require('./config.cjs')
const dev={LOCALAPPDATA:tmpdir()}
const prod={...dev,YC_TRUSTED_PROXY:'127.0.0.1',YC_ORIGIN:'https://site.example',YC_DATA_DIR:join(tmpdir(),'test-prod'),
 YC_DB_HOST:'db.example',YC_DB_NAME:'site',YC_DB_USER:'site',YC_DB_PASSWORD:'dummy'}
test('default development settings keep the existing installation',()=>{
 const c=loadConfig('development',dev)
 assert.equal(c.root,join(tmpdir(),'YanchuangStudio'))
 assert.equal(c.embedded,true)
 assert.deepEqual([c.webPort,c.apiPort,c.db.port],[5173,3519,55439])
})
test('local port changes update host and origin lists',()=>{
 const c=loadConfig('development',{...dev,YC_WEB_PORT:'5200',YC_API_PORT:'3520'})
 assert.ok(c.hosts.includes('localhost:3520'))
 assert.ok(c.origins.includes('http://127.0.0.1:5200'))
 assert.ok(!c.hosts.includes('localhost:5173'))
})
test('production uses only the intended host, storage and external database',()=>{
 const c=loadConfig('production',{...prod,YC_DB_SSL:'true'})
 assert.deepEqual(c.hosts,['site.example'])
 assert.deepEqual(c.origins,['https://site.example'])
 assert.equal(c.embedded,false)
 assert.deepEqual(c.db.ssl,{rejectUnauthorized:true})
 assert.equal(c.uploads,join(prod.YC_DATA_DIR,'uploads'))
})
test('development rejects production environment variables',()=>{
 assert.throws(()=>loadConfig('development',prod))
})
test('production requires one specific proxy IP; local preview ignores proxy settings',()=>{
 for(const value of [undefined,'',' ','proxy.example','0.0.0.0','::0','::ffff:0.0.0.0','fe80::1%2',
  '1','true','192.0.2.0/24','192.0.2.5, 192.0.2.6']){
  assert.throws(()=>loadConfig('production',{...prod,YC_TRUSTED_PROXY:value}),/YC_TRUSTED_PROXY/)
 }
 const config=value=>loadConfig('production',{...prod,YC_TRUSTED_PROXY:value})
 assert.equal(config('::ffff:192.0.2.8').proxy,'192.0.2.8')
 assert.equal(config('2001:DB8:0::3').proxy,'2001:db8::3')
 assert.equal(loadConfig('development',{...dev,YC_TRUSTED_PROXY:'192.0.2.8'}).proxy,undefined)
})
test('invalid production settings fail closed',()=>{
 for(const patch of [{YC_DB_PASSWORD:''},{YC_DB_HOST:''},{YC_DB_MODE:'embedded'},
  {YC_DATA_DIR:''},{YC_UPLOAD_DIR:__dirname},{YC_ORIGIN:'http://site.example'},
  {YC_DATA_DIR:join(tmpdir(),'YanchuangStudio')},{YC_API_PORT:'70000'},
  {YC_DB_HOST:'localhost',YC_DB_PORT:'55439',YC_DB_NAME:'yanchuang'},
  {YC_STORAGE:'oss'},{YC_DB_SSL:'unknown'}]){
  assert.throws(()=>loadConfig('production',{...prod,...patch}),undefined,Object.keys(patch).join(','))
 }
})
