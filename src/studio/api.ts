import type {Database} from '../prototype/model'
import {ApiError,requestJson} from '../request'
export {ApiError}
export type Snapshot={revision:number;data:Database;versions?:Record<string,number>}

const unavailable='服务暂时不可用，请稍后重试。'
const uncertain='暂时无法确认操作结果。请先刷新核对，避免重复提交。'
// Only these fixed business messages are displayable. In particular, do not
// reflect exception text, uploaded file names, object keys or reverse-proxy HTML.
const known=new Set([
 '文件格式与内容不符','图片不能超过 12 MB','请选择 PNG、JPEG、WebP、MP4 或 WebM 文件','无法读取图片尺寸',
 '图片无法解码','图片无法解码或超过 2500 万像素','素材类型不匹配','素材不存在或已移入回收站，请恢复或重新上传',
 '素材仍在使用，请先移除项目或官网中的引用','保存历史仍需此文件，暂时不能永久删除','文件缺失，请从完整备份恢复',
 '备份或恢复正在运行，请稍后重试','正在备份或恢复，请稍后重试。','备份不完整或未通过校验，请检查文件后再试。',
 '恢复未完成，请检查备份完整性、素材和磁盘空间。网站内容未改动。','账号已存在或不可修改',
 '请设置不同的新密码，去除首尾空格后至少 12 位','案例、分类或方向标识重复','二维码必须是图片',
 '不能移除仍有项目使用的分类','发布前请补全分类、专业、简介及媒体文件','请勿重复选择项目','该项目编号已存在',
 '该项目已被其他窗口修改，请刷新后核对再保存。','记录已变更或过期，请刷新'
])
const sheetRowError=/^第 [0-9]{1,5} 行：(?:项目标题重复|已有同名项目，未导入原表。|分类编号不存在，请参考模板的「分类」工作表。)$/
function message(path:string,read:boolean,status:number,detail:unknown){
 if(path==='admin/projects/import'&&status===400&&typeof detail==='string'&&sheetRowError.test(detail))return detail
 if((status===400||status===409)&&typeof detail==='string'&&known.has(detail))return detail
 if(status===401)return path==='login'?'账号或密码错误。':'登录已过期，请重新登录。'
 if(status===403)return path==='admin/password'?'请检查当前密码及操作权限。':'没有权限执行此操作，请核对账号和访问地址。'
 if(status===404)return '未找到对应内容，请刷新后检查。'
 if(status===409)return '内容或状态已变化，请刷新核对后再操作。'
 if(status===413)return '提交内容过大，请减小文件或数据量。'
 if(status===429)return '操作过于频繁，请稍后重试。'
 if(!read&&(!status||status===408||status>=500))return uncertain
 if(status===408)return '请求超时，请稍后重试。'
 if(!status)return '无法连接服务器，请检查网络后重试。'
 if(status>=400&&status<500)return '请求未通过校验，请检查填写的内容。'
 return unavailable
}

const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const list=(x:unknown):x is Record<string,unknown>[]=>Array.isArray(x)&&x.every(record)
const snapshot=(x:Record<string,unknown>)=>Number.isSafeInteger(x.revision)&&record(x.data)&&
 list(x.data.cases)&&list(x.data.categories)&&x.data.cases.every(item=>typeof item.id==='string'&&typeof item.updated==='string')

// Check the response envelope before rendering it or clearing an editor draft.
// HTTP 200 alone (e.g. a login page or an error JSON from a proxy) is not success.
function validResult(path:string,read:boolean,x:unknown){
 const route=path.split('?')[0]
 if(read&&(route==='admin/accounts'||route==='admin/sessions'||route.endsWith('/links')))return list(x)
 if(!record(x)||!Object.keys(x).length||x.ok===false||x.error)return false
 if(route==='admin/session')return x.ok===true&&typeof x.name==='string'&&(x.role==='owner'||x.role==='analyst')
 if(['login','logout','admin/password','admin/accounts','admin/revoke'].includes(route))return x.ok===true
 if(route==='admin/content'||route==='admin/restore')return snapshot(x)
 if(route==='admin/settings')return Number.isSafeInteger(x.revision)&&record(x.settings)
 if(read){
  if(route==='admin/projects')return snapshot(x)&&(!path.includes('?')||
   (record(x.counts)&&record(x.byZone)&&record(x.byCategory)&&Number.isSafeInteger(x.page)&&Number.isSafeInteger(x.pages)))
  if(route.startsWith('admin/projects/'))return record(x.project)&&Array.isArray(x.project.blocks)&&Number.isSafeInteger(x.version)
  if(route==='admin/analytics')return list(x.daily)&&list(x.pages)&&list(x.terms)
  if(route==='admin/events')return list(x.rows)
  if(route==='admin/backups')return list(x.copies)&&list(x.history)
  if(route==='admin/media')return record(x.stats)&&list(x.items)&&x.items.every(item=>typeof item.mime==='string')
  if(route==='admin/inquiries')return list(x.items)&&typeof x.more==='boolean'&&(!x.more||x.items.length>0)
 }else{
  if(route==='admin/projects'||route.startsWith('admin/projects/'))return Number.isSafeInteger(x.revision)
  if(route==='admin/media')return typeof x.id==='string'&&typeof x.name==='string'&&typeof x.src==='string'&&
   (x.kind==='image'||x.kind==='video')
  if(route.startsWith('admin/media/'))return typeof x.pending==='boolean'
  if(route==='admin/backups')return typeof x.id==='string'
  if(route.startsWith('admin/inquiries/'))return x.status==='closed'||x.status==='contacted'
 }
 return true
}

export async function api<T>(path:string,body?:unknown,method=body===undefined?'GET':'POST',signal?:AbortSignal):Promise<T>{
 const file=body instanceof FormData,read=method==='GET'
 // The 200 MB media limit and full backups need a longer but still bounded window.
 const large=file||path==='admin/restore'||(!read&&path==='admin/backups')
 try{
  return await requestJson<T>(path,{
   method,signal,headers:{'X-YC-Client':'studio',...(!file&&body!==undefined?{'Content-Type':'application/json'}:{})},
   body:file?body:JSON.stringify(body)
  },{
   timeout:large?300000:read?10000:30000,
   valid:(x):x is T=>validResult(path,read,x),
   message:(status,detail)=>message(path,read,status,detail)
  })
 }catch(error){
  if(error instanceof ApiError&&error.status===401&&path.startsWith('admin/'))window.dispatchEvent(new Event('yc-expired'))
  throw error
 }
}
export const readable=(error:unknown)=>error instanceof ApiError?error.message:unavailable
export const notify=()=>{
 try{
  const channel=new BroadcastChannel('yc-content')
  channel.postMessage('refresh')
  channel.close()
 }catch{/* Optional tab sync must not turn a confirmed save into a reported failure. */}
}
