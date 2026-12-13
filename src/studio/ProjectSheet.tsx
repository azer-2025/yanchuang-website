import {useEffect,useRef,useState} from 'react'
import {api,ApiError,readable,type Snapshot} from './api'
import {useConfirmation} from './Confirm'
import type {SheetRow} from './projectWorkbook'
import type {Case} from '../prototype/model'

type Props={
 snap:Snapshot&{listKey:string;total:number}
 commit:(write:()=>Promise<Snapshot>)=>Promise<void>
 pending:boolean
}
type Preview={revision:number;rows:SheetRow[]}

export function ProjectSheet({snap,commit,pending}:Props){
 const [busy,setBusy]=useState(false)
 const [problem,report]=useState('')
 const [preview,show]=useState<Preview>()
 const input=useRef<HTMLInputElement>(null)
 const {ask,modal}=useConfirmation()
 const active=useRef<AbortController|null>(null)
 useEffect(()=>()=>active.current?.abort(),[])
 const {categories}=snap.data
 async function run(work:(signal:AbortSignal)=>Promise<void>){
  if(active.current||pending)return
  const controller=new AbortController()
  active.current=controller
  setBusy(true);report('')
  try{await work(controller.signal)}
  catch(e){if(!controller.signal.aborted)report(readable(e))}
  finally{active.current=null;setBusy(false)}
 }
 async function download(template:boolean){
  await run(async signal=>{
   const {downloadProjects}=await import('./projectWorkbook')
   if(signal.aborted)return
   if(template)return downloadProjects(categories)
   if(snap.total>500)throw new ApiError('单次最多导出 500 个项目，请缩小筛选范围。',400)
   const query=new URLSearchParams(snap.listKey.split('?')[1])
   query.set('limit','25')
   const projects:Case[]=[]
   let size=0
   for(let n=1;n<=Math.ceil(snap.total/25);n++){
    query.set('page',String(n))
    const page=await api<Snapshot&{page:number;total:number}>('admin/projects?'+query,undefined,'GET',signal)
    if(page.revision!==snap.revision||page.page!==n||page.total!==snap.total)throw new ApiError('项目已变化，请刷新后重新导出。',400)
    if((size+=JSON.stringify(page.data.cases).length)>4*1024*1024)throw new ApiError('导出内容过大，请缩小筛选范围。',400)
    projects.push(...page.data.cases)
   }
   if(projects.length!==snap.total||new Set(projects.map(p=>p.id)).size!==snap.total)
    throw new ApiError('项目清单不完整，请刷新后重试。',400)
   if(!signal.aborted)downloadProjects(categories,projects)
  })
 }
 async function inspect(file:File){
  show(undefined)
  await run(async signal=>{
   const {readProjects}=await import('./projectWorkbook')
   const rows=await readProjects(file)
   if(signal.aborted)return
   const result=await api<Preview>('admin/projects/import',{action:'preview',rows,revision:snap.revision},'POST',signal)
   if(!signal.aborted)show(result)
  })
 }
 async function save(){
  if(!preview||busy||pending||!await ask('新增 '+preview.rows.length+' 个草稿？','只创建草稿，不会发布或覆盖已有项目。','确认导入'))return
  await commit(async()=>{
   const result=await api<{revision:number;created:number}>('admin/projects/import',{...preview,action:'create-drafts'})
   show(undefined)
   return {...snap,revision:result.revision}
  })
 }
 return <details className="yc-sheet" style={{marginBlock:12}}>
  <summary style={{cursor:'pointer'}}>Excel 批量导入与导出</summary>
  <p>导出当前筛选的全部项目清单，最多 500 条，不含正文模块和媒体。导入只新增草稿，请先下载模板。</p>
  <p>填写「项目」表的标题和分类编号（见「分类」表），其余可选。限纯文本、100 行、2 MB，不能重名。</p>
  <div className="yc-inline" style={{flexWrap:'wrap'}}>
   <button type="button" disabled={busy||pending||!snap.total} onClick={()=>download(false)}>导出清单（{snap.total}）</button>
   <button type="button" disabled={busy||pending} onClick={()=>download(true)}>下载导入模板</button>
   <input hidden type="file" ref={input} accept=".xlsx" aria-label="项目导入文件" onChange={event=>{
    const file=event.target.files?.[0]
    event.target.value=''
    if(file)void inspect(file)
   }}/>
   <button type="button" disabled={busy||pending} onClick={()=>input.current?.click()}>选择 Excel 预览</button>
  </div>
  {busy&&<p role="status">正在处理表格…</p>}
  {problem&&<p role="alert">{problem}</p>}
  {preview&&<>
   <p>待新增 {preview.rows.length} 个草稿，请检查后再导入：</p>
   <div style={{maxHeight:240,overflow:'auto',overflowWrap:'anywhere'}}>
    {preview.rows.map(row=><details key={row.row}>
     <summary>第 {row.row} 行 · {row.title} · {categories.find(k=>k.id===row.category)?.name}</summary>
     <p style={{whiteSpace:'pre-wrap'}}>专业：{row.major}{'\n'}简介：{row.summary}{'\n'}技术栈：{row.stack}{'\n'}标签：{row.tags}{'\n'}亮点：{row.features}</p>
    </details>)}
   </div>
   <div className="yc-inline">
    <button type="button" onClick={()=>show(undefined)}>取消预览</button>
    <button type="button" disabled={busy||pending} onClick={save}>导入为草稿</button>
   </div>
  </>}
  {modal}
 </details>
}
