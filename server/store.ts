import {installSearch,migrateCatalog,replaceCatalog} from './catalog'
import {changes,installAudit,system,type Actor} from './audit'
import {Pool,PoolClient} from 'pg'
import {join} from 'node:path'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {randomBytes,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {BadRequestException,ConflictException} from '@nestjs/common'
import {initial,check,referenced,Snapshot} from './content'

import {localStorage,hashFile} from './storage'
import {loadConfig} from './config.cjs'

export const config=loadConfig()
export const {root,uploads:files}=config
mkdirSync(files,{recursive:true,mode:0o700})
export const storage=localStorage(files)
export const pool=new Pool({...config.db,
 password:config.db.password??readFileSync(join(root,'app.key'),'utf8').trim(),connectionTimeoutMillis:5000})
const derive=promisify(scrypt)
export async function hash(password:string,salt=randomBytes(16).toString('hex')){
 const bytes=await derive(password,salt,64) as Buffer
 return salt+':'+bytes.toString('hex')
}
export async function verify(password:string,digest:string){
 return timingSafeEqual(Buffer.from(await hash(password,digest.split(':')[0])),Buffer.from(digest))
}
export async function transaction<T>(work:(db:PoolClient)=>Promise<T>){
 const db=await pool.connect()
 try{
  await db.query('BEGIN')
  const value=await work(db)
  await db.query('COMMIT')
  return value
 }catch(e){await db.query('ROLLBACK');throw e}
 finally{db.release()}
}
export async function init(){
 await transaction(async db=>{
  await db.query("SELECT pg_advisory_xact_lock(763211,2)")
  await db.query(`
   CREATE TABLE IF NOT EXISTS admins (name text PRIMARY KEY, digest text NOT NULL);
   CREATE TABLE IF NOT EXISTS sessions (token text PRIMARY KEY,account text REFERENCES admins(name),expires timestamptz NOT NULL);
   CREATE TABLE IF NOT EXISTS site (id int PRIMARY KEY CHECK(id=1),revision int NOT NULL,settings jsonb NOT NULL);
   CREATE TABLE IF NOT EXISTS projects (id text PRIMARY KEY,position int NOT NULL,content jsonb NOT NULL);
   CREATE TABLE IF NOT EXISTS media (id uuid PRIMARY KEY,name text NOT NULL,mime text NOT NULL,bytes integer NOT NULL,created timestamptz DEFAULT now());
   CREATE TABLE IF NOT EXISTS history (revision int PRIMARY KEY,content jsonb NOT NULL,saved timestamptz DEFAULT now());
  `)
  await installAudit(db)
  if(!(await db.query('SELECT 1 FROM admins')).rowCount){
   const pass=config.production?config.initialPassword:randomBytes(18).toString('base64url')
   if(!pass||pass.trim().length<12||pass.length>128)throw Error('首次初始化生产库需要 YC_INITIAL_ADMIN_PASSWORD（12–128 位）')
   if(!config.production)writeFileSync(join(root,'初始登录.txt'),'admin\n'+pass+'\n',{flag:'w'})
   await db.query('INSERT INTO admins VALUES ($1,$2)',['admin',await hash(pass)])
  }
  if(!(await db.query('SELECT 1 FROM site')).rowCount){
   const data=initial()
   if(config.production){data.cases=[];data.contact={wechat:'',note:''}}
   check(data)
   const {cases,...settings}=data
   await db.query('INSERT INTO site VALUES (1,1,$1)',[settings])
   await db.query(`INSERT INTO projects(id,position,content)
    SELECT item->>'id',pos,item FROM jsonb_array_elements($1::jsonb) WITH ORDINALITY AS t(item,pos)`,[JSON.stringify(cases)])
  }
  await migrateCatalog(db)
  await db.query('SET CONSTRAINTS ALL IMMEDIATE')
  await installSearch(db)
  await db.query(`
   ALTER TABLE media ADD COLUMN IF NOT EXISTS sha256 text, ADD COLUMN IF NOT EXISTS trashed_at timestamptz,
   ADD COLUMN IF NOT EXISTS width integer, ADD COLUMN IF NOT EXISTS height integer;
   CREATE INDEX IF NOT EXISTS media_digest ON media(sha256);
   CREATE INDEX IF NOT EXISTS media_recent ON media(created DESC,id);
   CREATE TABLE IF NOT EXISTS media_cleanup(id uuid PRIMARY KEY);
   CREATE OR REPLACE VIEW media_links AS
    SELECT pm.media_id,p.id AS project_id,p.content->>'title' AS title,p.status
     FROM project_media pm JOIN projects p ON p.id=pm.project_id
    UNION ALL
    SELECT m.id,NULL,'官网微信二维码','published' FROM media m JOIN site s
     ON s.settings#>>'{contact,qr,src}'='/api/files/'||m.id::text;
  `)
  for(const {id} of (await db.query('SELECT id FROM media WHERE sha256 IS NULL')).rows){
   if(await storage.exists(id))await db.query('UPDATE media SET sha256=$2 WHERE id=$1',[id,await hashFile(join(files,id))])
  }
  await db.query('DELETE FROM sessions WHERE expires<=now()')
 })
}
export async function read(admin=false,db:PoolClient|Pool=pool){
 const {rows}=await db.query(`SELECT revision,settings,
  CASE WHEN $1 THEN (SELECT jsonb_object_agg(id,version) FROM projects) END AS versions,
  COALESCE((SELECT jsonb_agg(content ORDER BY position) FROM project_documents
   WHERE $1 OR status='published'),'[]') AS cases FROM site_settings`,[admin])
 const {settings,cases,revision,versions}=rows[0]
 return {revision:revision as number,data:{...settings,cases} as Snapshot,...(admin?{versions:versions??{}}:{})}
}
export async function save(data:Snapshot,version:number,who:Actor=system){
 return transaction(db=>saveWithin(db,data,version,who))
}
export async function saveWithin(db:PoolClient,data:Snapshot,version:number,who?:Actor){
  check(data)
  await db.query('SELECT id FROM site WHERE id=1 FOR UPDATE')
  const before=await read(true,db)
  if(before.revision!==version)throw new ConflictException('数据已在另一个窗口更新，请先刷新。')
  await validateFiles(db,data)
  await remember(db,version,before.data)
  await replaceCatalog(db,data,version+1)
  if(who)await changes(db,who,before.data,data,version+1)
  return read(true,db)
}
export async function remember(db:PoolClient,version:number,content:unknown){
 await db.query('INSERT INTO history(revision,content) VALUES($1,$2)',[version,content])
 await db.query('DELETE FROM history WHERE revision<=$1',[version-50])
 await db.query('UPDATE site SET revision=revision+1 WHERE id=1')
}
export async function validateFiles(db:PoolClient,data:Snapshot){
  const refs=referenced(data)
  if(!refs.length)return
  if(refs.some(m=>!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/.test(m.id)))throw new BadRequestException('素材编号错误')
  const records=(await db.query('SELECT id,mime FROM media WHERE trashed_at IS NULL AND id=ANY($1::uuid[])',[refs.map(m=>m.id)])).rows
  for(const m of refs){
   if(m.src!=='/api/files/'+m.id||!records.some(f=>f.id===m.id&&f.mime.startsWith(m.kind+'/'))||!await storage.exists(m.id))
    throw new BadRequestException('素材不存在或已移入回收站，请恢复或重新上传')
  }
}
