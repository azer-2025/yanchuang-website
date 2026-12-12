// Exports business content and media. Intentionally excludes credentials and sessions.
const {pool,files,root}=require('./dist/server/store')
const {join}=require('node:path')
const {mkdir,copyFile,writeFile,stat}=require('node:fs/promises')
async function backup(){
 const client=await pool.connect()
 const date=new Date().toISOString().replace(/[:.]/g,'-')
 const folder=join(root,'backups',date)
 try{
  await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
  const {revision,settings}= (await client.query('SELECT revision,settings FROM site WHERE id=1')).rows[0]
  const cases=(await client.query('SELECT content FROM projects ORDER BY position')).rows.map(p=>p.content)
  const media=(await client.query('SELECT * FROM media ORDER BY created')).rows
  await client.query('COMMIT')
  await mkdir(join(folder,'uploads'),{recursive:true})
  for(const item of media){
   const path=join(folder,'uploads',item.id)
   await copyFile(join(files,item.id),path)
   if((await stat(path)).size!==item.bytes)throw Error('Incomplete media copy')
  }
  await writeFile(join(folder,'content.json'),JSON.stringify({revision,data:{...settings,cases},media},null,2))
  console.log(folder,cases.length+' projects, '+media.length+' files')
 }finally{client.release()}
}
backup().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>pool.end())
