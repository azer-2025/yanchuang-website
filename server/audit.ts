import type {Pool,PoolClient} from 'pg'
import type {Request} from 'express'
import type {Snapshot} from './content'
import {isDeepStrictEqual} from 'node:util'

export type Actor={account:string,ip:string,device:string}
export type Group='auth'|'content'|'media'|'backup'
export const system:Actor={account:'系统',ip:'',device:'服务端'}
export function actor(req:Request,account='admin'):Actor{
 const ua=req.get('user-agent')||''
 const browser=/Edg\//.test(ua)?'Edge':/Firefox|FxiOS/.test(ua)?'Firefox':/Chrome|CriOS/.test(ua)?'Chrome':/Safari/.test(ua)?'Safari':'其他客户端'
 const os=/iPhone|iPad/.test(ua)?'iOS':/Android/.test(ua)?'Android':/Windows/.test(ua)?'Windows':/Macintosh/.test(ua)?'macOS':/Linux/.test(ua)?'Linux':''
 return {account,ip:req.ip||req.socket.remoteAddress||'',device:[browser,os].filter(Boolean).join(' · ')}
}
export async function installAudit(db:PoolClient){
 await db.query(`
  ALTER TABLE sessions ADD COLUMN IF NOT EXISTS id uuid DEFAULT gen_random_uuid(),
    ADD COLUMN IF NOT EXISTS started timestamptz,
    ADD COLUMN IF NOT EXISTS device text DEFAULT '旧版会话',
    ADD COLUMN IF NOT EXISTS ip text DEFAULT '';
  CREATE UNIQUE INDEX IF NOT EXISTS session_public_id ON sessions(id);
  CREATE TABLE IF NOT EXISTS login_limits (
    bucket text PRIMARY KEY, hits integer NOT NULL, until_at timestamptz NOT NULL);
  CREATE TABLE IF NOT EXISTS audit_events (
    id bigserial PRIMARY KEY, created timestamptz NOT NULL DEFAULT clock_timestamp(),
    account text NOT NULL, ip text NOT NULL, device text NOT NULL,
    category text NOT NULL, action text NOT NULL, detail text NOT NULL, ok boolean NOT NULL);
  CREATE INDEX IF NOT EXISTS audit_category ON audit_events(category,id DESC);
  CREATE INDEX IF NOT EXISTS audit_time ON audit_events(created);
 `)
}
export async function audit(db:PoolClient|Pool,who:Actor,category:Group,action:string,detail='',ok=true){
 await db.query('INSERT INTO audit_events(account,ip,device,category,action,detail,ok) VALUES($1,$2,$3,$4,$5,$6,$7)',
  [who.account,who.ip,who.device,category,action,detail.slice(0,500),ok])
}

export async function changes(db:PoolClient,who:Actor,before:Snapshot,after:Snapshot,revision:number){
 const old=new Map(before.cases.map(c=>[c.id,c]))
 const events=new Map<string,string[]>()
 function add(action:string,title:string){
  if(!events.has(action))events.set(action,[])
  events.get(action)!.push(title)
 }
 for(const c of after.cases){
  const last=old.get(c.id)
  old.delete(c.id)
  if(!last)add(c.status==='published'?'新增并发布项目':'新增草稿',c.title)
  else if(last.status!==c.status)add(c.status==='published'?'发布项目':'撤下项目',c.title)
  else if(!isDeepStrictEqual(last,c))add('编辑项目',c.title)
 }
 for(const c of old.values())add('删除项目',c.title)
 for(const key of ['zones','categories','home','company','contact'] as const){
  if(!isDeepStrictEqual(before[key],after[key]))add('更新配置',{zones:'专业方向',categories:'项目分类',home:'首页',company:'公司简介',contact:'联系方式'}[key])
 }
 if(!events.size)add('保存内容','')
 for(const [action,names] of events){
  await audit(db,who,'content',action,'版本 '+revision+' · '+(names.length>1?'共 '+names.length+' 项 · ':'')+names.join('、'))
 }
}
