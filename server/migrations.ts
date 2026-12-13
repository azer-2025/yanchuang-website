import type {PoolClient} from 'pg'
import {installAudit} from './audit'
import {installSearch,migrateCatalog} from './catalog'
import {installInquiries} from './inquirySchema'
import {installRoles} from './roles'

type Step=(db:PoolClient)=>Promise<void>
export type Revision={name:string,up:Step}

async function core(db:PoolClient){
  await db.query(`
   CREATE TABLE IF NOT EXISTS admins (name text PRIMARY KEY, digest text NOT NULL);
   CREATE TABLE IF NOT EXISTS sessions (token text PRIMARY KEY,account text REFERENCES admins(name),expires timestamptz NOT NULL);
   CREATE TABLE IF NOT EXISTS site (id int PRIMARY KEY CHECK(id=1),revision int NOT NULL,settings jsonb NOT NULL);
   CREATE TABLE IF NOT EXISTS projects (id text PRIMARY KEY,position int NOT NULL,content jsonb NOT NULL);
   CREATE TABLE IF NOT EXISTS media (id uuid PRIMARY KEY,name text NOT NULL,mime text NOT NULL,bytes integer NOT NULL,created timestamptz DEFAULT now());
   CREATE TABLE IF NOT EXISTS history (revision int PRIMARY KEY,content jsonb NOT NULL,saved timestamptz DEFAULT now());
  `)
  await installAudit(db)
}

async function media(db:PoolClient){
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
}

async function analytics(db:PoolClient){
 await db.query(`CREATE TABLE IF NOT EXISTS analytics_daily(
  day date NOT NULL, browser bytea NOT NULL, page text NOT NULL, project text NOT NULL, topic text NOT NULL,
  views int NOT NULL, clicks int NOT NULL, qr int NOT NULL, searches int NOT NULL, empty int NOT NULL,
  PRIMARY KEY(day,browser,page,project,topic))`)
}

// Append only. The two project-* names and timestamps come from pre-ledger databases.
export const revisions:readonly Revision[]=[
 {name:'001-core',up:core},
 {name:'project-catalog-v1',up:migrateCatalog},
 {name:'project-search-v1',up:installSearch},
 {name:'004-media',up:media},
 {name:'005-analytics',up:analytics},
 {name:'006-roles',up:installRoles},
 {name:'007-inquiries',up:installInquiries},
]

export async function migrationStatus(db:PoolClient,plan=revisions){
 const exists=(await db.query("SELECT to_regclass('schema_migrations') IS NOT NULL AS present")).rows[0].present
 const rows=exists?(await db.query('SELECT name,installed FROM schema_migrations')).rows:[]
 const installed=new Map<string,Date|null>(rows.map(r=>[r.name,r.installed]))
 const names=new Set(plan.map(r=>r.name))
 if(names.size!==plan.length)throw Error('Duplicate migration name')
 for(const name of installed.keys())if(!names.has(name))throw Error('Unknown database revision: '+name)
 // Legacy databases may have catalog alone, or catalog and search, before 001-core.
 const legacy=!installed.has('001-core')
 let gap=false
 return plan.map(({name})=>{
  const applied=installed.has(name)
  if(applied&&(gap||(legacy&&!['project-catalog-v1','project-search-v1'].includes(name))))
   throw Error('Out-of-order database revision: '+name)
  if(!applied&&!(legacy&&name==='001-core'))gap=true
  return {name,applied,installed:installed.get(name)??null}
 })
}

// Caller owns a single transaction covering migration, seed and startup work.
export async function migrate(db:PoolClient,seed:Step,plan=revisions){
 await db.query('SELECT pg_advisory_xact_lock(763211,2)')
 await db.query('CREATE TABLE IF NOT EXISTS schema_migrations(name text PRIMARY KEY,installed timestamptz DEFAULT now())')
 const status=await migrationStatus(db,plan)
 for(const [i,revision] of plan.entries()){
  if(status[i].applied)continue
  await revision.up(db)
  if(revision.name==='001-core')await seed(db)
  // Flush deferred catalog FKs before subsequent ALTER TABLE operations.
  await db.query('SET CONSTRAINTS ALL IMMEDIATE')
  await db.query('INSERT INTO schema_migrations(name) VALUES ($1)',[revision.name])
 }
}
