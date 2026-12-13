import {useState,type ReactNode} from 'react'
import type {Case} from '../prototype/model'
import {api,type Snapshot} from './api'
import {useConfirmation} from './Confirm'

type Props={
 rows:Case[]
 snap:Snapshot
 overview:boolean
 commit:(write:()=>Promise<Snapshot>)=>Promise<void>
 children:(row:Case,checkbox:ReactNode)=>ReactNode
}

// Parent keys by list query and revision: navigating never selects hidden rows.
export function BulkProjects({rows,snap,overview,commit,children}:Props){
 const [selected,set]=useState<string[]>([])
 const {ask,modal}=useConfirmation()
 if(overview||!rows.length)return <>{rows.map(row=>children(row,null))}</>
 const chosen=rows.filter(row=>selected.includes(row.id))
 const all=chosen.length===rows.length
 const targets=(status:Case['status'])=>chosen.filter(row=>row.status!==status)
 async function apply(status:Case['status']){
  const pending=targets(status)
  if(!pending.length)return
  const publish=status==='published',action=publish?'发布':'撤下'
  const titles=pending.slice(0,3).map(row=>'「'+row.title.slice(0,24)+(row.title.length>24?'…':'')+'」').join('、')
  const effect=publish?'将在官网公开。':'将转为草稿，官网不再展示。'
  if(!await ask('确认'+action+' '+pending.length+' 个项目？',titles+(pending.length>3?'等':'')+effect,'确认'+action))return
  const items=pending.map(({id})=>({id,version:snap.versions?.[id]}))
  await commit(async()=>{
   const {revision}=await api<{revision:number}>('admin/projects/status',{items,status},'PATCH')
   set([])
   return {...snap,revision}
  })
 }
 return <>
  <div className="yc-inline" role="group" aria-label="批量管理项目">
   <label className="yc-inline">
    <input type="checkbox" checked={all} ref={el=>{if(el)el.indeterminate=!all&&chosen.length>0}}
     onChange={()=>set(all?[]:rows.map(row=>row.id))}/>全选本页
   </label>
   <small aria-live="polite">已选 {chosen.length} 项</small>
   <button type="button" disabled={!targets('published').length} onClick={()=>apply('published')}>批量发布</button>
   <button type="button" disabled={!targets('draft').length} onClick={()=>apply('draft')}>批量撤下</button>
  </div>
  {rows.map(row=>children(row,<input type="checkbox" aria-label={'选择项目：'+row.title}
   checked={selected.includes(row.id)} onChange={e=>set(e.target.checked?[...selected,row.id]:selected.filter(id=>id!==row.id))}/>))}
  {modal}
 </>
}
