// Invoked within verify.cjs against the same temporary stack and session.
const assert=require('node:assert/strict')

module.exports=async function verifySheet(call){
 const before=await call('admin/content')
 const category=before.data.categories[0]
 const entry={row:2,title:'Excel '+crypto.randomUUID(),major:'示例',category:category.id,summary:'中文\n第二行',stack:'C++,Go',tags:'标签',features:''}
 const next={...entry,row:3,title:'Excel '+crypto.randomUUID()}
 const input={revision:before.revision,action:'preview',rows:[entry,next]}
 const send=(body,status=201,signIn=true)=>call('admin/projects/import',body,status,signIn)
 await send(input,401,false)
 await send({...input,rows:[entry,entry]},400)
 await send({...input,rows:[{...entry,status:'published'}]},400)
 await send({...input,rows:[{...entry,id:'existing'}]},400)
 await send({...input,rows:Array(101).fill(entry)},400)
 await send({...input,rows:[{...entry,title:before.data.cases[0].title}]},400)
 await send({...input,action:'create-drafts',rows:[entry,{...next,category:'absent-'+crypto.randomUUID()}]},400)
 const preview=await send(input)
 assert.deepEqual(preview,{revision:before.revision,rows:input.rows})
 assert.deepEqual(await call('admin/content'),before)
 const confirm={...preview,action:'create-drafts'}
 const added=await send(confirm)
 assert.deepEqual(added,{revision:before.revision+1,created:2})
 await send(confirm,409)
 await send({...confirm,revision:added.revision},400)
 const after=await call('admin/content')
 assert.deepEqual(after.data.cases.slice(2),before.data.cases)
 assert.deepEqual(after.data.cases.slice(0,2).map(c=>c.title),[entry.title,next.title])
 for(const item of after.data.cases.slice(0,2)){
  assert.equal(item.status,'draft')
  assert.equal(item.zone,category.zone)
  assert.equal(item.summary,entry.summary)
  assert.equal(item.featured,false)
  assert.equal(after.versions[item.id],added.revision)
  await call('projects/'+item.id,undefined,404,false)
 }
 assert.ok((await call('admin/events?filter=content')).rows.some(event=>event.action==='Excel 导入草稿'))
 const restored=await call('admin/restore',{id:'history-'+before.revision,revision:added.revision},201)
 assert.deepEqual(restored.data,before.data)
 console.log('PASS Excel preview, constraints, owner-only import, atomic draft insertion and rollback')
 return restored
}
