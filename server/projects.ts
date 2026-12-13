import {BadRequestException,ConflictException,NotFoundException} from '@nestjs/common'
import {z} from 'zod'
import {type Actor,changes} from './audit'
import {type Project,writeProjects,writeSettings} from './catalog'
import {check,parse,project,settings,type Snapshot} from './content'
import {transaction,pool,remember,validateFiles} from './store'

const version=z.number().int().positive()
const missing=()=>new NotFoundException('项目不存在或尚未发布')
const conflict=()=>new ConflictException('该项目已被其他窗口修改，请刷新后核对再保存。')

export async function detail(id:string,admin=false){
 const result=await pool.query(`SELECT content AS project,version FROM project_documents
  WHERE id=$1 AND ($2 OR status='published')`,[id,admin])
 const row=result.rows[0]
 if(!row)throw missing()
 return admin?row:{project:row.project}
}

export async function mutate(action:'create'|'update'|'delete'|'status',id:string,body:unknown,who:Actor){
 const create=action==='create'
 const input=parse(z.object({
  version:create?version.optional():version,
  project:action==='update'||create?project:z.never().optional(),
  status:action==='status'?z.enum(['published','draft']):z.never().optional()
 }),body)
 if(create)id=input.project!.id
 if(input.project&&input.project.id!==id)throw new BadRequestException('项目编号与地址不一致')
 return transaction(async db=>{
  // Serialize the short revision/history commit, not the user's editing session.
  await db.query('SELECT revision FROM site WHERE id=1 FOR UPDATE')
  const {revision,settings}=(await db.query('SELECT * FROM site_settings')).rows[0]
  const existing=(await db.query('SELECT * FROM project_documents WHERE id=$1',[id])).rows[0]
  if(create&&existing)throw new ConflictException('该项目编号已存在')
  if(!create&&!existing)throw missing()
  if(!create&&existing.version!==input.version)throw conflict()
  const previous:Project|undefined=existing?.content
  const candidate=input.project??previous
  const next:Project|null=action==='delete'||!candidate?null:{
   ...candidate,status:input.status??candidate.status,updated:new Date().toISOString()
  }
  const before:Snapshot={...settings,cases:previous?[previous]:[]}
  const after:Snapshot={...settings,cases:next?[next]:[]}
  if(next){
   check(after)
   checkPublishable(next)
   await validateFiles(db,after)
  }
  const position=existing?.position??(await db.query('SELECT coalesce(min(position),1)-1 AS pos FROM projects')).rows[0].pos
  const {count,index}=(await db.query('SELECT count(*)::int,count(*) FILTER(WHERE position<$1)::int AS index FROM projects',[position])).rows[0]
  await remember(db,revision,{delta:'project',id,previous:previous??null,index,count})
  if(next)await writeProjects(db,[next],revision+1,position)
  else await db.query('DELETE FROM projects WHERE id=$1',[id])
  await changes(db,who,before,after,revision+1)
  return {revision:revision+1,version:revision+1,project:next}
 })
}

export async function updateSettings(body:unknown,who:Actor){
 const input=parse(z.object({revision:version,settings}),body)
 return transaction(async db=>{
  await db.query('SELECT revision FROM site WHERE id=1 FOR UPDATE')
  const {revision,settings:previous}=(await db.query('SELECT * FROM site_settings')).rows[0]
  if(revision!==input.revision)throw new ConflictException('网站内容已更新，请刷新后重新保存设置。')
  const after={...input.settings,cases:[]}
  check(after)
  await validateFiles(db,after)
  const used=await db.query('SELECT DISTINCT category,zone FROM projects WHERE category IS NOT NULL')
  if(used.rows.some(r=>!after.categories.some(k=>k.id===r.category&&k.zone===r.zone)))
   throw new BadRequestException('不能移除仍有项目使用的分类')
  const count=(await db.query('SELECT count(*)::int FROM projects')).rows[0].count
  await remember(db,revision,{delta:'settings',previous,count})
  await writeSettings(db,input.settings)
  await changes(db,who,{...previous,cases:[]},after,revision+1)
  return {revision:revision+1,settings:input.settings}
 })
}

function checkPublishable(next:Project){
 if(next.status==='published'&&(!next.category||!next.major.trim()||!next.summary.trim()||
    next.blocks.some(b=>['video','image'].includes(b.type)&&!b.media?.src)))
    throw new BadRequestException('发布前请补全分类、专业、简介及媒体文件')
}

// One revision and inverse delta for the entire selection. Only the status
// and timestamp change, so positions, blocks and media links remain intact.
const batch=z.object({
 status:project.shape.status,
 items:z.array(z.object({id:project.shape.id,version}).strict()).min(1).max(50)
}).strict()

export async function batchStatus(body:unknown,who:Actor){
 const {items,status}=parse(batch,body)
 const versions=new Map(items.map(item=>[item.id,item.version]))
 if(versions.size!==items.length)throw new BadRequestException('请勿重复选择项目')
 return transaction(async db=>{
  await db.query('SELECT revision FROM site WHERE id=1 FOR UPDATE')
  const {revision,settings}=(await db.query('SELECT * FROM site_settings')).rows[0]
  const {rows}=await db.query<{content:Project;version:number}>(
   'SELECT content,version FROM project_documents WHERE id=ANY($1::text[])',[[...versions.keys()]])
  if(rows.length!==items.length)throw missing()
  if(rows.some(row=>row.version!==versions.get(row.content.id)))throw conflict()
  const previous=rows.map(row=>row.content).filter(item=>item.status!==status)
  if(!previous.length)return {revision,changed:0}
  const updated=new Date().toISOString()
  const after:Snapshot={...settings,cases:previous.map(item=>({...item,status,updated}))}
  check(after)
  after.cases.forEach(checkPublishable)
  await validateFiles(db,after)
  const {count}=(await db.query('SELECT count(*)::int FROM projects')).rows[0]
  await remember(db,revision,{delta:'statuses',count,previous:previous.map(({id,status,updated})=>({id,status,updated}))})
  await db.query('UPDATE projects SET content=content || $1::jsonb,version=$2 WHERE id=ANY($3::text[])',
   [{status,updated},revision+1,previous.map(item=>item.id)])
  await changes(db,who,{...settings,cases:previous},after,revision+1)
  return {revision:revision+1,changed:previous.length}
 })
}
