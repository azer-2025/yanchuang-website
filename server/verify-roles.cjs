// Only called inside scripts/regression.cjs against an empty temporary PostgreSQL cluster.
const assert=require('node:assert/strict')
const {randomBytes,createHash}=require('node:crypto')
const {dirname,basename,resolve}=require('node:path')
const random=()=>randomBytes(32).toString('hex')

module.exports=async function prepareRoles(cfg){
 assert.ok(cfg.embedded&&dirname(cfg.root)===resolve(require('node:os').tmpdir())&&/^yc-regression-[a-zA-Z0-9]{6}$/.test(basename(cfg.root)))
 const {pool,hash}=require('./dist/server/store.js')
 const {installRoles}=require('./dist/server/roles.js')
 const owner=random(),password=random(),next=random(),name='reporter'
 try{
  await pool.query(`CREATE TABLE admins(name text PRIMARY KEY,digest text NOT NULL);
   CREATE TABLE sessions(token text PRIMARY KEY,account text REFERENCES admins(name),expires timestamptz NOT NULL)`)
  await pool.query('INSERT INTO admins VALUES ($1,$2)',['admin',await hash(random())])
  await pool.query("INSERT INTO sessions VALUES($1,'admin',now()+interval '1 hour')",[createHash('sha256').update(owner).digest('hex')])
  await installRoles(pool)
  await installRoles(pool)
 }finally{await pool.end()}
 return async function check(){
  const request=async(token,path,status,body,method=body?'POST':'GET')=>{
   const r=await fetch('http://127.0.0.1:'+cfg.apiPort+'/api/'+path,{method,
    headers:{origin:cfg.origins[0],'x-yc-client':'studio','content-type':'application/json',...(token?{cookie:'yc_session='+token}:{})},
    body:JSON.stringify(body)})
   assert.equal(r.status,status,path)
   if(path==='admin/draft-key')assert.match(r.headers.get('cache-control'),/no-store/)
   return path==='login'&&r.ok?r.headers.get('set-cookie').split(';')[0].split('=')[1]:r.json()
  }
  const manage=(change,status=201)=>request(owner,'admin/accounts',status,change)
  const login=(value,status=201)=>request(null,'login',status,{username:name,password:value})
  assert.equal((await request(owner,'admin/session',200)).role,'owner')
  await request(null,'admin/draft-key',401)
  const key=await request(owner,'admin/draft-key',200)
  assert.equal(key.draftScope,(await request(owner,'admin/session',200)).draftScope)
  assert.equal(Buffer.from(key.secret,'base64').length,32)
  assert.ok(key.expires>Date.now())
  assert.equal(key.secret,(await request(owner,'admin/draft-key',200)).secret)
  assert.notEqual(Buffer.from(key.secret,'base64').toString('hex'),createHash('sha256').update(owner).digest('hex'))
  await request(null,'admin/inquiries',401)
  assert.deepEqual(await request(owner,'admin/inquiries',200),{items:[],more:false,enabled:false})
  await request(null,'admin/accounts',401,{action:'create',name,password})
  await manage({action:'disable',name:'admin'},400)
  await manage({action:'create',name,password,role:'owner'},400)
  await manage({action:'create',name,password})
  const list=await request(owner,'admin/accounts',200)
  assert.equal(list.length,2)
  assert.ok(list.every(item=>!('digest' in item)))
  const staff=await login(password)
  assert.equal((await request(staff,'admin/session',200)).role,'analyst')
  await request(staff,'admin/analytics?days=7',200)
  for(const page of ['accounts','projects','content','backups','media','events','sessions','inquiries','draft-key'])
   await request(staff,'admin/'+page,403)
  for(const page of ['password','revoke','restore','accounts','projects','projects/import','media'])
   await request(staff,'admin/'+page,403,{})
  await request(staff,'admin/inquiries/1',403,{from:'new',status:'closed'},'PATCH')
  await manage({action:'reset',name,password:next})
  await request(staff,'admin/session',401)
  await login(password,401)
  const second=await login(next)
  await request(second,'logout',201,{})
  await request(second,'admin/session',401)
  const third=await login(next)
  await manage({action:'disable',name})
  await request(third,'admin/session',401)
  await login(next,401)
  assert.equal((await request(owner,'admin/session',200)).role,'owner')
  await request(owner,'logout',201,{})
  await request(owner,'admin/draft-key',401)
  console.log('PASS legacy owner, report-only access, account lifecycle and session invalidation')
 }
}
