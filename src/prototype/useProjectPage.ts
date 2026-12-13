import {useEffect,useState} from 'react'
import {loadProjectPage,pageQuery,type ProjectPage} from '../publicApi'
import {useSearchAnalytics} from '../analytics'
import type {Database} from './model'

type Filters=Parameters<typeof pageQuery>[0]
type Result={query:string;source:Database;page?:ProjectPage}

export function useProjectPage(db:Database,filters:Filters){
 const query=pageQuery(filters)
 const [state,setState]=useState<Result>()
 const [attempt,retry]=useState(0)
 const current=state?.query===query&&state.source===db?state:undefined
 const searching=!!filters.q.trim()
 useEffect(()=>{
  const controller=new AbortController()
  const timer=setTimeout(async()=>{
   try{
    const page=await loadProjectPage(query,controller.signal)
    if(!controller.signal.aborted)setState({query,source:db,page})
   }catch{
    if(!controller.signal.aborted)setState({query,source:db})
   }
  },searching?220:0)
  return ()=>{clearTimeout(timer);controller.abort()}
 },[query,db,attempt,searching])
 const result=current?.page
 useSearchAnalytics(result?filters.q:'',result?.total??0)
 // Keep filter controls stable during a search or page change.
 const facets=state?.page
 const categories=(facets?.data??db).categories.filter(c=>!facets||facets.categories.includes(c.id))
 return {result,categories,tags:facets?.tags??[],failed:!!current&&!result,
  onRetry:()=>{setState(undefined);retry(n=>n+1)}}
}
