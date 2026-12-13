import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {config,pool} from './store'
import {createPublicSite,root} from './renderSite'

export const publicSite=config.production?createPublicSite(config.origins[0],readFileSync(resolve(root,'index.html'),'utf8'),
 async()=> (await pool.query("SELECT id FROM project_documents WHERE status='published' ORDER BY id")).rows.map(row=>row.id),
 async id=> (await pool.query(`SELECT p.id,p.content->>'title' AS title,p.content->>'summary' AS summary,
  ARRAY(SELECT left(b.content->>'text',1200) FROM project_blocks b
   WHERE b.project_id=p.id AND b.content->>'type' IN ('text','list')
   ORDER BY b.position LIMIT 6) AS paragraphs
  FROM projects p WHERE p.id=$1 AND p.status='published'`,[id])).rows[0],
 async zone=> (await pool.query(`SELECT id,content->>'title' AS title,left(content->>'summary',240) AS summary
  FROM projects WHERE status='published' AND ($1::text IS NULL OR zone=$1)
  ORDER BY position,id LIMIT 12`,[zone??null])).rows
):((_req,_res,next)=>next()) as ReturnType<typeof createPublicSite>
