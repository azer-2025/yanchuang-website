import {useEffect,useState} from 'react'
import {Archive,History,RotateCcw,ShieldCheck} from 'lucide-react'
import {api,readable,type Snapshot} from './api'
import {useConfirmation} from './Confirm'

const labels={auto:'自动备份',manual:'手动备份',before:'恢复前备份',legacy:'旧版备份'}
type Copy={id:string,kind:keyof typeof labels,at:number,revision:number,projects:number,files:number,invalid?:boolean}
type Version={saved:string,revision:number,projects:number}
type Report={copies:Copy[],history:Version[],retention:number,failure:boolean}
const date=(at:string|number)=>new Date(at).toLocaleString('zh-CN',{hour12:false})

export function Backups({revision,lock,restored}:{revision:number,lock:(value:boolean)=>void,restored:(next:Snapshot)=>void}){
 const [report,set]=useState<Report>()
 const [history,show]=useState(false)
 const [message,tell]=useState('')
 const [working,work]=useState('')
 const {ask,modal}=useConfirmation()
 const reload=()=>api<Report>('admin/backups').then(set).catch(e=>tell(readable(e)))
 useEffect(()=>{void reload()},[revision])
 async function perform(id?:string,when?:string){
  if(id&&!await ask('恢复到所选版本？',
   '将用 '+when+' 的内容替换当前案例、分类、专业方向和官网设置，已发布内容会立即更新。系统将先备份当前版本，保留管理员账号及已有素材。','确认恢复'))return
  lock(true);work(id?'正在校验并恢复…':'正在备份…');tell('')
  try{
   if(id){
    const next=await api<Snapshot>('admin/restore',{id,revision})
    restored(next)
    tell('已恢复，恢复前的内容可在完整备份中找回。')
   }else{
    await api('admin/backups',{})
    tell('备份已完成，包含网站内容和上传文件。')
    await reload()
   }
   show(false)
  }catch(e){tell(readable(e))}
  finally{work('');lock(false)}
 }
 return <section className="yc-backups" aria-busy={!!working}>
  {modal}
  <div className="yc-inline"><h2>备份与恢复</h2>
   <button className="blue" onClick={()=>perform()}><Archive/>立即备份</button>
  </div>
  <p>服务启动时检查备份，运行期间每小时检查一次。距上次自动备份满 24 小时后创建一份，保留最近 {report?.retention??14} 份。手动和恢复前备份单独保留。</p>
  {report?.failure&&<p className="yc-backup-warning">上次自动备份未完成，请检查磁盘空间和服务日志。</p>}
  <div className="yc-inline">
   <button aria-pressed={!history} onClick={()=>show(false)}><ShieldCheck/>完整备份</button>
   <button aria-pressed={history} onClick={()=>show(true)}><History/>保存历史</button>
   <button onClick={()=>{tell('');void reload()}}>刷新</button>
  </div>
  <p>{history?'保留最近 50 次保存前的内容。恢复历史版本需要原素材仍可用。':'包含案例、网站设置和上传文件，不包含登录信息。旧版备份仅能核对文件大小和格式。'}</p>
  <div role="status">{working||message||(!report?'正在读取备份…':'')}</div>
  <div className="yc-backup-list">
   {report&&(history?report.history:report.copies).map(item=>{
    const copy='id' in item
    const id=copy?item.id:'history-'+item.revision
    const when=date(copy?item.at:item.saved)
    const broken=copy&&item.invalid
    return <div key={id} className="yc-inline">
     <div><strong>{copy?labels[item.kind]:'历史版本'} · {when}</strong>
      <small>{broken?'备份清单异常，无法恢复':'版本 '+item.revision+' · '+item.projects+' 个项目'+(copy?' · '+item.files+' 个文件':'')}</small>
     </div>
     <button disabled={broken} aria-label={'恢复 '+when} onClick={()=>perform(id,when)}><RotateCcw/>恢复</button>
    </div>
   })}
   {report&&!(history?report.history:report.copies).length&&<p>{history?'还没有保存历史。':'暂无备份，可点击立即备份。'}</p>}
  </div>
 </section>
}
