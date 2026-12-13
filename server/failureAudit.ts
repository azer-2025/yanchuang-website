import type {Request,Response} from 'express'
import type {Pool} from 'pg'
import {isIP} from 'node:net'
import {actor,audit,type Group} from './audit'

// Use the matched server route, not the raw URL, params, form or error message.
const actions:Record<string,[Group,string]>={
 'POST /api/admin/accounts':['auth','账号管理'],
 'PATCH /api/admin/inquiries/:id':['content','咨询跟进'],
 'POST /api/admin/password':['auth','修改密码'],
 'POST /api/admin/revoke':['auth','撤销会话'],
 'POST /api/admin/projects':['content','项目变更'],
 'POST /api/admin/projects/import':['content','项目变更'],
 'PUT /api/admin/projects/:id':['content','项目变更'],
 'PATCH /api/admin/projects/status':['content','项目变更'],
 'PATCH /api/admin/projects/:id/status':['content','项目变更'],
 'DELETE /api/admin/projects/:id':['content','项目变更'],
 'PUT /api/admin/settings':['content','保存设置'],
 'PUT /api/admin/content':['content','保存内容'],
 'POST /api/admin/media':['media','素材操作'],
 'PATCH /api/admin/media/:id':['media','素材操作'],
 'POST /api/admin/backups':['backup','手动备份'],
 'POST /api/admin/restore':['backup','恢复数据']
}

export function failureAudit(db:Pool){
 // Keep best-effort failures from filling the connection pool or logging raw
 // database errors. No retries or queued requests when the database stalls.
 let pending=0,nextWarning=0
 const warn=()=>{
  if(Date.now()<nextWarning)return
  nextWarning=Date.now()+60_000
  console.error('部分管理操作失败记录未能写入')
 }
 return (req:Request,res:Response)=>{
  res.once('finish',()=>{
   const user=res.locals.auditPrincipal
   const status=res.statusCode
   if(!user||typeof user.name!=='string'||!user.name||!['owner','analyst'].includes(user.role))return
   if(!Number.isInteger(status)||status<400||status>599)return
   const route=req.method+' '+req.route?.path
   if(!Object.hasOwn(actions,route))return
   // The owner's current-password rejection and rate limiter audit themselves.
   // An analyst is refused by the guard before reaching either of those.
   if(user.role==='owner'&&route==='POST /api/admin/password'&&(status===403||status===429))return
   if(pending>=4)return warn()
   const who=actor(req,user.name)
   if(!isIP(who.ip)||who.ip.includes('%'))who.ip=''
   const [category,action]=actions[route]
   const role=user.role==='owner'?'管理员':'统计员'
   pending++
   // A 503 can mean that the commit acknowledgement was lost.
   void audit(db,who,category,action+(status===503?'结果待核对':'失败'),'HTTP '+status+' · '+role,false)
    .catch(warn).finally(()=>{pending--})
  })
 }
}
