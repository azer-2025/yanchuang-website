import {z} from 'zod'
import {parse} from './content'
import {transaction} from './store'

const options=z.object({
 page:z.coerce.number().int().min(1).max(10000000).default(1),
 limit:z.coerce.number().int().min(1).max(50).optional(),
 q:z.string().trim().max(240).default(''),
 zone:z.string().max(120).default(''),category:z.string().max(120).default(''),
 tech:z.string().max(60000).default(''),
 status:z.enum(['all','published','draft','featured']).default('all')
})

// Only hydrate previews after selecting the page. Public lists never include drafts.
const preview=`p.content || jsonb_build_object('blocks',coalesce(
 (SELECT jsonb_agg(b.content ORDER BY b.position) FROM project_blocks b
 WHERE b.project_id=p.id AND b.content->>'type' IN ('image','video')),'[]'))`
const zones=`SELECT coalesce(jsonb_object_agg(zone,n),'{}') AS counts FROM
 (SELECT zone,count(*)::int n FROM projects WHERE status='published' AND zone IS NOT NULL GROUP BY zone) z`

// Existing pages without query parameters still consume the complete preview set.
export function listProjects(raw:unknown,admin=false){
 if(raw&&typeof raw==='object'&&!Object.keys(raw).length){
  return transaction(async db=>{
   const {rows:[row]}=await db.query(`SELECT revision,settings,
    CASE WHEN $1 THEN (SELECT jsonb_object_agg(id,version) FROM projects) END AS versions,
    (SELECT jsonb_agg(${preview} ORDER BY p.position) FROM projects p WHERE $1 OR p.status='published') AS cases
    FROM site_settings`,[admin])
   return {revision:row.revision,data:{...row.settings,cases:row.cases??[]},...(admin?{versions:row.versions??{}}:{})}
  })
 }
 const filter=parse(options,raw)
 const limit=filter.limit??(admin?8:6)
 return transaction(async db=>{
  await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
  const {settings,revision}=(await db.query('SELECT * FROM site_settings')).rows[0]
  const args:string[]=[]
  const conditions:string[]=admin?[]:["p.status='published'"]
  function bind(value:string){args.push(value);return '$'+args.length}
  function where(){return conditions.length?' WHERE '+conditions.join(' AND '):''}
  if(filter.zone)conditions.push('p.zone='+bind(filter.zone))
  const categories=admin?[]:(await db.query('SELECT DISTINCT p.category FROM projects p'+where(),args)).rows.map(row=>row.category).filter(Boolean)
  if(filter.category)conditions.push('p.category='+bind(filter.category))
  const tags=admin?[]:(await db.query(`SELECT DISTINCT tag FROM projects p,
    unnest(p.technologies) tag${where()} ORDER BY tag`,args)).rows.map(row=>row.tag).filter(Boolean)
  if(filter.tech)conditions.push('p.technologies @> ARRAY['+bind(filter.tech)+']::text[]')
  if(filter.q){
   const keyword='lower('+bind(filter.q)+'::text)'
   conditions.push(`(strpos(p.search_text,${keyword})>0 OR
    p.category IN (SELECT id FROM categories WHERE strpos(lower(name),${keyword})>0) OR
    p.zone IN (SELECT id FROM directions WHERE strpos(lower(content->>'name'),${keyword})>0))`)
  }
  const counts=(await db.query(`SELECT count(*)::int AS total,
   count(*) FILTER (WHERE status='published')::int AS published,
   count(*) FILTER (WHERE status='draft')::int AS draft,
   count(*) FILTER (WHERE status='published' AND featured)::int AS featured
   FROM projects p${where()}`,args)).rows[0]
  const status=admin?filter.status:'all'
  if(status==='featured')conditions.push("p.featured AND p.status='published'")
  else if(status!=='all')conditions.push('p.status='+bind(status))
  const total:number=status==='all'?counts.total:counts[status]
  const pages=Math.max(1,Math.ceil(total/limit))
  const page=Math.min(filter.page,pages)
  const order=admin?'p.updated DESC,p.position,p.id':'p.position,p.id'
  const {rows}=await db.query(`SELECT p.id,p.version,${admin?"p.content || '{\"blocks\":[]}'::jsonb":preview} AS item
   FROM projects p${where()} ORDER BY ${order}
   LIMIT $${args.length+1} OFFSET $${args.length+2}`,[...args,limit,(page-1)*limit])
  const result={revision,page,pages,limit,total,data:{...settings,cases:rows.map(row=>row.item)}}
  if(!admin)return {...result,categories,tags}
  const byZone=(await db.query(zones)).rows[0].counts
  const byCategory=(await db.query(`SELECT coalesce(jsonb_object_agg(category,n),'{}') AS counts FROM
    (SELECT category,count(*)::int n FROM projects WHERE category IS NOT NULL GROUP BY category) c`)).rows[0].counts
  return {...result,counts,byZone,byCategory,versions:Object.fromEntries(rows.map(r=>[r.id,r.version]))}
 })
}

// Bound the shared preview set independently of pagination. Four per direction
// also leave three related items when the current project is among the first four.
export function showcase(){
 return transaction(async db=>{
  await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
  const {settings,revision}=(await db.query('SELECT * FROM site_settings')).rows[0]
  const {rows}=await db.query(`WITH chosen AS (
    (SELECT id FROM projects WHERE status='published' ORDER BY position LIMIT 5)
    UNION (SELECT id FROM projects WHERE status='published' AND featured ORDER BY position LIMIT 5)
    UNION (SELECT id FROM projects WHERE status='published' AND zone='software' ORDER BY featured DESC,position LIMIT 6)
    UNION SELECT id FROM projects WHERE id IN ('campus','demo-stm32','machine','jobs','finance')
    UNION SELECT picks.id FROM directions d CROSS JOIN LATERAL
      (SELECT id FROM projects WHERE zone=d.id AND status='published' ORDER BY position LIMIT 4) picks
    UNION SELECT picks.id FROM directions d CROSS JOIN LATERAL
      (SELECT id FROM projects WHERE zone=d.id AND status='published' AND featured ORDER BY position LIMIT 1) picks
   ) SELECT ${preview} AS item FROM projects p JOIN chosen USING(id)
     WHERE p.status='published' ORDER BY p.position,p.id`)
  const publishedByZone=(await db.query(zones)).rows[0].counts
  return {revision,data:{...settings,publishedByZone,cases:rows.map(r=>r.item)}}
 })
}
