import type {PoolClient} from 'pg'
import {isDeepStrictEqual} from 'node:util'
import {check,Snapshot} from './content'

export type Project=Snapshot['cases'][number]
type Settings=Omit<Snapshot,'cases'>

// Snapshot views preserve the existing document format for export and recovery.
const schema=`
 CREATE TABLE directions(id text PRIMARY KEY,position int NOT NULL,content jsonb NOT NULL);
 CREATE TABLE categories(id text PRIMARY KEY,zone text NOT NULL,position int NOT NULL,
  name text NOT NULL,UNIQUE(id,zone));
 CREATE INDEX categories_zone ON categories(zone,position);
 CREATE TABLE project_blocks(project_id text REFERENCES projects ON DELETE CASCADE,
  position int NOT NULL,content jsonb NOT NULL,PRIMARY KEY(project_id,position));
 CREATE TABLE project_tags(project_id text REFERENCES projects ON DELETE CASCADE,
  tag text NOT NULL,PRIMARY KEY(project_id,tag));
 CREATE INDEX tags_lookup ON project_tags(tag,project_id);
 CREATE TABLE project_media(project_id text REFERENCES projects ON DELETE CASCADE,
  media_id uuid REFERENCES media,PRIMARY KEY(project_id,media_id));
 CREATE INDEX media_usage ON project_media(media_id,project_id);
 ALTER TABLE projects
  ADD COLUMN version int NOT NULL DEFAULT 1,
  ADD COLUMN status text GENERATED ALWAYS AS (content->>'status') STORED NOT NULL,
  ADD COLUMN zone text GENERATED ALWAYS AS (content->>'zone') STORED,
  ADD COLUMN category text GENERATED ALWAYS AS (nullif(content->>'category','')) STORED,
  ADD COLUMN featured boolean GENERATED ALWAYS AS ((content->>'featured')::boolean) STORED NOT NULL,
  ADD COLUMN updated text GENERATED ALWAYS AS (content->>'updated') STORED NOT NULL,
  ADD CONSTRAINT project_status CHECK(status IN ('draft','published')),
  ADD CONSTRAINT project_id CHECK(content->>'id'=id);
 CREATE INDEX projects_order ON projects(position);
 CREATE INDEX projects_status ON projects(status,updated DESC,id);
 CREATE INDEX projects_zone ON projects(zone,status,updated DESC,id);
 CREATE INDEX projects_category ON projects(category,zone);
 CREATE INDEX projects_featured ON projects(position) WHERE featured AND status='published';
 CREATE VIEW project_documents AS SELECT p.id,p.position,p.version,p.status,
  p.content || jsonb_build_object('blocks',coalesce(
   (SELECT jsonb_agg(b.content ORDER BY b.position) FROM project_blocks b WHERE b.project_id=p.id),'[]')) AS content
  FROM projects p;
 CREATE VIEW site_settings AS SELECT revision,settings || jsonb_build_object(
  'zones',(SELECT jsonb_agg(content ORDER BY position) FROM directions),
  'categories',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'zone',zone) ORDER BY position) FROM categories),'[]')
 ) AS settings FROM site WHERE id=1;
`

export async function writeSettings(db:PoolClient,data:Settings){
 const {zones,categories,...rest}=data
 await db.query('UPDATE site SET settings=$1 WHERE id=1',[rest])
 await db.query('DELETE FROM categories; DELETE FROM directions')
 await db.query(`INSERT INTO directions SELECT item->>'id',pos,item
  FROM jsonb_array_elements($1::jsonb) WITH ORDINALITY AS t(item,pos)`,[JSON.stringify(zones)])
 await db.query(`INSERT INTO categories SELECT item->>'id',item->>'zone',pos,item->>'name'
  FROM jsonb_array_elements($1::jsonb) WITH ORDINALITY AS t(item,pos)`,[JSON.stringify(categories)])
}

// Only the supplied rows and their dependent records are replaced.
export async function writeProjects(db:PoolClient,items:Project[],version:number,position=1){
 if(!items.length)return
 const ids=items.map(c=>c.id)
 await db.query(`INSERT INTO projects(id,position,content,version)
  SELECT item->>'id',pos+$2::int-1,item-'blocks',$3 FROM jsonb_array_elements($1::jsonb) WITH ORDINALITY AS t(item,pos)
  ON CONFLICT(id) DO UPDATE SET position=excluded.position,content=excluded.content,version=excluded.version`,
 [JSON.stringify(items),position,version])
 for(const table of ['project_blocks','project_tags','project_media'])
  await db.query('DELETE FROM '+table+' WHERE project_id=ANY($1::text[])',[ids])
 await db.query(`INSERT INTO project_blocks SELECT item->>'id',pos,block
  FROM jsonb_array_elements($1::jsonb) item,
   jsonb_array_elements(item->'blocks') WITH ORDINALITY AS b(block,pos)`,[JSON.stringify(items)])
 await db.query(`INSERT INTO project_tags SELECT DISTINCT p.id,left(trim(tag),160)
  FROM projects p,regexp_split_to_table(p.content->>'tags','[,，、;；]') tag
  WHERE p.id=ANY($1::text[]) AND trim(tag)<>''`,[ids])
 await db.query(`INSERT INTO project_media
  SELECT DISTINCT id,(asset->>'id')::uuid FROM (
   SELECT id,content->'cover' asset FROM projects WHERE id=ANY($1::text[])
   UNION ALL SELECT project_id,content->'media' FROM project_blocks WHERE project_id=ANY($1::text[])
  ) refs WHERE asset->>'src' LIKE '/api/files/%'`,[ids])
}

export async function replaceCatalog(db:PoolClient,data:Snapshot,version:number){
 const {cases,...settings}=data
 await writeSettings(db,settings)
 await db.query('DELETE FROM projects WHERE NOT(id=ANY($1::text[]))',[cases.map(c=>c.id)])
 await writeProjects(db,cases,version)
}

export async function migrateCatalog(db:PoolClient){
 await db.query('CREATE TABLE IF NOT EXISTS schema_migrations(name text PRIMARY KEY,installed timestamptz DEFAULT now())')
 if((await db.query("SELECT 1 FROM schema_migrations WHERE name='project-catalog-v1'")).rowCount)return
 const {settings,revision}=(await db.query('SELECT settings,revision FROM site WHERE id=1 FOR UPDATE')).rows[0]
 const cases=(await db.query('SELECT content FROM projects ORDER BY position')).rows.map(row=>row.content)
 check({...settings,cases})
 await db.query(schema)
 await writeSettings(db,settings)
 await writeProjects(db,cases,revision)
 await db.query('ALTER TABLE projects ADD CONSTRAINT project_category FOREIGN KEY(category,zone) REFERENCES categories(id,zone) DEFERRABLE INITIALLY DEFERRED')
 const after=(await db.query('SELECT settings FROM site_settings')).rows[0].settings
 const projects=(await db.query('SELECT content FROM project_documents ORDER BY position')).rows.map(row=>row.content)
 if(!isDeepStrictEqual(settings,after)||!isDeepStrictEqual(cases,projects))throw Error('迁移校验失败，已取消项目结构变更')
 await db.query("INSERT INTO schema_migrations(name) VALUES ('project-catalog-v1')")
}

export async function installSearch(db:PoolClient){
 if((await db.query("SELECT 1 FROM schema_migrations WHERE name='project-search-v1'")).rowCount)return
 await db.query(`
  ALTER TABLE projects ADD COLUMN technologies text[] GENERATED ALWAYS AS
    (regexp_split_to_array(trim(content->>'stack'),'[[:space:]]*[,，、\\n][[:space:]]*')) STORED,
   ADD COLUMN search_text text GENERATED ALWAYS AS
    (lower((content->>'title')||' '||(content->>'summary')||' '||(content->>'major')||' '||
      (content->>'stack')||' '||(content->>'tags'))) STORED;
  CREATE INDEX projects_tech ON projects USING gin(technologies);
  CREATE INDEX projects_recent ON projects(updated DESC,position,id);
  CREATE INDEX projects_public ON projects(position,id) WHERE status='published';
  CREATE INDEX projects_zone_order ON projects(zone,position) WHERE status='published';
  INSERT INTO schema_migrations(name) VALUES ('project-search-v1')
 `)
}
