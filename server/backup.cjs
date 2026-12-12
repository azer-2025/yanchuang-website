const {createBackup}=require('./dist/server/backups')
const {pool,root}=require('./dist/server/store')
const {join}=require('node:path')

createBackup('manual').then(result=>{
 console.log(join(root,'backups',result.id),result.projects+' projects, '+result.files+' files')
}).catch(error=>{console.error(error);process.exitCode=1}).finally(()=>pool.end())
