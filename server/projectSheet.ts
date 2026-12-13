import {BadRequestException,ConflictException} from '@nestjs/common'
import {randomUUID} from 'node:crypto'
import {z} from 'zod'
import {audit,type Actor} from './audit'
import {writeProjects} from './catalog'
import {check,parse,project,type Snapshot} from './content'
import {remember,transaction} from './store'

// Only plain metadata from the template crosses the network. Never accept an
// existing project id, publication flag, history, media or site settings.
const cell=z.string().max(32767).refine(value=>!/[\0\ud800-\udfff]/u.test(value))
const metadata=z.object({
 row:z.number().int().min(2).max(10001),
 title:cell.pipe(project.shape.title),major:cell,category:cell.pipe(z.string().trim().min(1).max(120)),
 summary:cell,stack:cell,tags:cell,features:cell
}).strict()
const batch=z.object({
 revision:z.number().int().positive(),action:z.enum(['preview','create-drafts']),
 rows:z.array(metadata).min(1).max(100)
}).strict()
const bad=(row:number,reason:string)=>new BadRequestException('第 '+row+' 行：'+reason)

export async function importProjects(raw:unknown,who:Actor){
 const {rows,revision,action}=parse(batch,raw)
 if(Buffer.byteLength(JSON.stringify(rows))>2*1024*1024)throw new BadRequestException('项目数据超过 2 MB，请分批导入。')
 const names=new Set<string>()
 for(const {title,row} of rows){
  if(names.has(title))throw bad(row,'项目标题重复')
  names.add(title)
 }
 const preview=action==='preview'
 return transaction(async db=>{
  if(preview)await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
  else await db.query('SELECT revision FROM site WHERE id=1 FOR UPDATE')
  const site=(await db.query('SELECT revision,settings FROM site_settings')).rows[0]
  if(site.revision!==revision)throw new ConflictException('项目或分类已更新，请刷新后重新预览。')
  const settings:Omit<Snapshot,'cases'>=site.settings
  const categories=new Map(settings.categories.map(category=>[category.id,category]))
  const existing=await db.query("SELECT DISTINCT trim(content->>'title') AS title FROM projects WHERE trim(content->>'title')=ANY($1::text[])",[[...names]])
  const taken=new Set(existing.rows.map(item=>item.title))
  const updated=new Date().toISOString()
  const items=rows.map(({row,...fields})=>{
   if(taken.has(fields.title))throw bad(row,'已有同名项目，未覆盖原内容')
   const category=categories.get(fields.category)
   if(!category)throw bad(row,'分类编号不存在，请参考模板的「分类」工作表')
   return project.parse({...fields,id:randomUUID(),zone:category.zone,updated,
    visual:'system',blocks:[],featured:false,status:'draft'})
  })
  check({...settings,cases:items})
  if(preview)return {revision,rows}
  const {count,position}=(await db.query('SELECT count(*)::int,coalesce(min(position),1)-$1::int AS position FROM projects',[items.length])).rows[0]
  await remember(db,revision,{delta:'inserted',count,ids:items.map(item=>item.id)})
  await writeProjects(db,items,revision+1,position)
  await audit(db,who,'content','Excel 导入草稿','版本 '+(revision+1)+' · 共 '+items.length+' 项')
  return {revision:revision+1,created:items.length}
 })
}
