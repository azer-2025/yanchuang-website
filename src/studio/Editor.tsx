import {useEditorDraft} from './useEditorDraft'
import {Select} from './Select'
import {useState} from 'react'
import {ChevronLeft,ArrowUp,ArrowDown,Trash2,Plus,Check,Star,Box} from 'lucide-react'
import {type Database,type Case,type Block,uid} from '../prototype/model'
import {Picker} from './Media'
import {businessZones} from '../prototype/business'
import {Field} from './Forms'
const kinds={heading:'标题',text:'正文',list:'列表',image:'图片',video:'视频'}
export function Editor({db,item,version,close,submit}:{db:Database;item?:Case;version?:number;close:()=>void;submit:(c:Case,onSaved:()=>void,baseVersion?:number)=>void}){
 const [c,set]=useState<Case>(()=>item||{
  id:uid(),title:'',zone:'software',category:'',summary:'',stack:'',major:'',tags:'',features:'',
  featured:false,status:'draft',visual:'system',blocks:[],updated:'',
  story:{title:'',projectType:'',problem:'',support:'',outcome:'',summary:'',demo:false,visible:true,order:0}
 })
 const draft=useEditorDraft(c,item?.id,version)
 const patch=(change:Partial<Case>)=>set(prev=>({...prev,...change}))
 const update=(b:Block)=>patch({blocks:c.blocks.map(i=>i.id===b.id?b:i)})
 function move(i:number,delta:number){
  const blocks=[...c.blocks]
  blocks.splice(i+delta,0,...blocks.splice(i,1))
  patch({blocks})
 }
 const [validation,warn]=useState('')
 function commit(status:Case['status']){
  if(!c.title.trim())return warn('请填写项目名称')
  if(status==='published'&&(!c.category||!c.summary.trim()||!c.major.trim()))return warn('发布前请填写分类、专业和项目简介。')
  if(status==='published'&&c.blocks.some(b=>['video','image'].includes(b.type)&&!b.media?.src))return warn('请上传缺失的媒体文件，或删除空白媒体模块。')
  warn('')
  submit({...c,status,updated:new Date().toISOString()},draft.saved,draft.version)
 }
 if(draft.loading)return <p role="status">{draft.status}</p>
 if(draft.copies.length)return <section>
  <h2>发现本地草稿</h2>
  <p>同一项目在不同标签页的修改会分开保留，选择一份恢复。恢复不会发布或覆盖服务器内容。</p>
  {draft.copies.map(copy=>{
   const recovery=copy.recovery
   return <article key={copy.key}>
    {recovery.kind==='invalid'?<p role="alert">无法读取这份草稿，已保留原副本。</p>:<>
     <p>{new Date(recovery.saved.when).toLocaleString()} · {recovery.saved.data.title||'未命名项目'}</p>
     {recovery.kind==='conflict'?<>
      <p role="alert">项目版本已变化。请复制需要保留的内容，再使用服务器版本。</p>
      <textarea aria-label="旧版草稿" readOnly rows={8} value={JSON.stringify(recovery.saved.data,null,2)}/>
     </>:<button onClick={()=>{
      const restored={...recovery.saved.data,id:c.id,status:c.status,updated:c.updated}
      draft.accept(copy,restored)
      set(restored)
     }}>恢复到编辑器</button>}
    </>}
    <button onClick={()=>draft.remove(copy)}>丢弃这份草稿</button>
   </article>
  })}
  <button onClick={()=>draft.accept()}>{item?'使用服务器版本，保留副本':'另建项目，保留副本'}</button>
  <button onClick={close}>返回列表</button>
 </section>
 return <>
  <p role="status">{draft.status}</p>
  {draft.concurrent&&<p role="alert">另一个标签页也在编辑，草稿已分开保留。提交前请核对版本。</p>}
  <div className="yc-head"><button onClick={close}><ChevronLeft/>项目列表</button>
   <div className="yc-inline"><button onClick={()=>commit('draft')}>{item?.status==='published'?'下架并保存':'保存草稿'}</button>
   <button className="blue" onClick={()=>commit('published')}><Check/>{item?.status==='published'?'保存并更新':'发布项目'}</button></div>
  </div>
  {validation&&<p role="alert">{validation}</p>}
  <div className="yc-editor">
   <div>
    <section><h2>基本信息</h2>
     <Field name="项目名称" value={c.title} change={title=>patch({title})}/>
     <div className="yc-duo">
      <Select label="专业方向" showLabel value={c.zone||'pending'} options={[{id:'pending',name:'待分类'},...(db.zones||businessZones)]}
       onChange={id=>patch({zone:id as Case['zone'],category:''})}/>
      <Select label="项目分类" showLabel kind="category" value={c.category} options={[{id:'',name:'选择分类'},...db.categories.filter(k=>k.zone===c.zone)]}
       onChange={category=>patch({category})}/>
     </div>
     <Field name="适用专业" value={c.major} change={major=>patch({major})}/>
     <Field name="项目简介" rows={4} value={c.summary} change={summary=>patch({summary})}/>
     <Field name="技术与工具（逗号分隔）" value={c.stack} change={stack=>patch({stack})}/>
     <Field name="搜索关键词" value={c.tags} change={tags=>patch({tags})}/>
     <Field name="核心功能（每行一项，名称和说明用 | 分隔）" rows={4} value={c.features} change={features=>patch({features})}/>
    </section>
    <section><h2>项目详情</h2>
     {c.blocks.map((b,i)=><div className="yc-block" key={b.id}>
      <div className="yc-inline"><b>{i+1} · {kinds[b.type]}</b>
       <button aria-label="上移" disabled={!i} onClick={()=>move(i,-1)}><ArrowUp/></button>
       <button aria-label="下移" disabled={i===c.blocks.length-1} onClick={()=>move(i,1)}><ArrowDown/></button>
       <button aria-label="移除模块" onClick={()=>patch({blocks:c.blocks.filter(x=>x.id!==b.id)})}><Trash2/></button>
      </div>
      {(b.type==='image'||b.type==='video')&&<Picker kind={b.type} value={b.media} onChange={media=>update({...b,media})}/>}
      <textarea aria-label={kinds[b.type]+'内容'} placeholder="填写内容或说明" rows={['text','list'].includes(b.type)?4:2} value={b.text} onChange={e=>update({...b,text:e.target.value})}/>
     </div>)}
     <div className="yc-inline">{(Object.keys(kinds) as Block['type'][]).map(type=><button key={type} onClick={()=>patch({blocks:[...c.blocks,{id:uid(),type,text:''}]})}><Plus/>{kinds[type]}</button>)}</div>
    </section>
   </div>
   <aside>
    <section><h2>展示设置</h2>
     <Picker kind="image" value={c.cover} onChange={cover=>patch({cover})}/>
     <Select label="详情展示顺序" showLabel kind="order" value={c.showcaseMode||''}
      options={[{id:'',name:'自动'},{id:'gallery',name:'截图优先'},{id:'video',name:'视频优先'}]}
      onChange={id=>patch({showcaseMode:(id||undefined) as Case['showcaseMode']})}/>
     <label className="yc-toggle"><Star aria-hidden="true"/>首页推荐<input type="checkbox" role="switch" checked={c.featured} onChange={e=>patch({featured:e.target.checked})}/></label>
     <label className="yc-toggle"><Box aria-hidden="true"/>标记为示例项目<input type="checkbox" role="switch" checked={c.story?.demo!==false} onChange={e=>patch({story:{title:'',projectType:'',problem:'',support:'',outcome:'',summary:'',visible:true,order:0,...c.story,demo:e.target.checked}})}/></label>
    </section>
    <section><h2>卡片预览</h2>
     {c.cover?.src?<img className="yc-cover" src={c.cover.src} alt="项目封面"/>:<p>未上传封面时使用官网默认插图。</p>}
     <h3>{c.title||'未命名项目'}</h3><p>{c.summary}</p><small>{c.stack}</small>
    </section>
   </aside>
  </div>
 </>
}
