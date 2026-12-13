import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {config,pool} from './store'
import {createPublicSite,root} from './renderSite'

export const publicSite=config.production?createPublicSite(config.origins[0],readFileSync(resolve(root,'index.html'),'utf8'),
 async()=> (await pool.query("SELECT id FROM project_documents WHERE status='published' ORDER BY id")).rows.map(row=>row.id),
 async id=> (await pool.query("SELECT id,content->>'title' AS title,content->>'summary' AS summary FROM project_documents WHERE id=$1 AND status='published'",[id])).rows[0]
):((_req,_res,next)=>next()) as ReturnType<typeof createPublicSite>
