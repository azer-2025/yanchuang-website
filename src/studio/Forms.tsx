import {clearEditorDrafts} from './editorDraft'
import {wechatId} from '../prototype/WechatContact';
import {Select} from './Select'
import {useState} from 'react'
import {Plus,Trash2,Save,Download,Import} from 'lucide-react'
import {STORAGE_KEY,normalizeBusiness,uid,type Database} from '../prototype/model'
import {businessZones} from '../prototype/business'
import {useConfirmation} from './Confirm'
import {Picker} from './Media'
import {api,readable} from './api'

export function Field({name,value,change,rows}:{name:string;value:string;change:(s:string)=>void;rows?:number}){
 return <label>{name}{rows?<textarea rows={rows} value={value} onChange={e=>change(e.target.value)}/>:<input value={value} onChange={e=>change(e.target.value)}/>}</label>
}
type FormProps={db:Database;save:(d:Database)=>void}
export function Configuration({db,save,tab,byCategory}:FormProps&{tab:string;byCategory:Record<string,number>}){
 const [data,set]=useState(db)
 const {home,company,contact,categories}=data
 const zones=data.zones||businessZones
 const [zone,select]=useState(zones[0].id)
 const current=zones.find(z=>z.id===zone)!
 const [name,rename]=useState('')
 function add(){
  if(!name.trim()||categories.some(k=>k.name===name.trim()&&k.zone===zone))return
  set({...data,categories:[...categories,{id:uid(),name:name.trim(),zone}]});rename('')
 }
 return <div className="yc-form"><section>
 {tab==='settings'?<>
  <h2>首页首屏</h2>
  <Field name="主标题（留空使用原文）" rows={2} value={home.heroTitle??'沉下心来，\n把作品做扎实。'} change={heroTitle=>set({...data,home:{...home,heroTitle}})}/>
  <Field name="介绍文案" rows={3} value={home.heroSubtitle??'从题目梳理、核心实现到材料交付，\n让每一份毕业设计都稳稳靠岸。'} change={heroSubtitle=>set({...data,home:{...home,heroSubtitle}})}/>
  <Field name="关于我们（首页展示第一段）" rows={5} value={company.intro} change={intro=>set({...data,company:{...company,intro}})}/>
  <Field name="公司联系方式（仅填已核实信息）" rows={3} value={company.contact} change={info=>set({...data,company:{...company,contact:info}})}/>
  <Field name="发展历程（每行年份 | 内容，未核实可留空）" rows={4} value={company.timeline} change={timeline=>set({...data,company:{...company,timeline}})}/>
  <h2>微信咨询</h2>
  <Field name="微信号" value={contact.wechat} change={wechat=>set({...data,contact:{...contact,wechat}})}/>
  {contact.wechat.trim() && !wechatId(contact.wechat) && <p role="alert">此微信号不会在前台展示。请输入 6 至 20 位，以字母开头，仅用字母、数字、下划线或短横线。</p>}
  <Field name="扫码提示" value={contact.note} change={note=>set({...data,contact:{...contact,note}})}/>
  <p>微信二维码</p><Picker kind="image" value={contact.qr} onChange={qr=>set({...data,contact:{...contact,qr}})}/>
 </>:<>
  <h2>专业专区</h2>
  <Select label="专业方向" value={zone} options={zones} onChange={id=>select(id as typeof zone)}/>
  <Field name="方向名称" value={current.name} change={name=>set({...data,zones:zones.map(z=>z.id===zone?{...z,name}:z)})}/>
  <Field name="专区介绍" rows={4} value={current.intro} change={intro=>set({...data,zones:zones.map(z=>z.id===zone?{...z,intro}:z)})}/>
  <h2>项目分类</h2>
  {categories.filter(k=>k.zone===zone).map(k=>{
   const count=byCategory[k.id]??0
   return <div className="yc-category" key={k.id}><input aria-label="分类名称" value={k.name} onChange={e=>set({...data,categories:categories.map(x=>x===k?{...x,name:e.target.value}:x)})}/>
    <small>{count} 个项目</small><button aria-label="删除分类" disabled={!!count} onClick={()=>set({...data,categories:categories.filter(c=>c!==k)})}><Trash2/></button></div>
  })}
  <div className="yc-category"><input placeholder="新分类名称" value={name} onChange={e=>rename(e.target.value)}/><button onClick={add}><Plus/>添加</button></div>
 </>}
 </section><button className="blue" onClick={()=>save(data)}><Save/>保存设置</button></div>
}
function legacy(){
 try{
  const raw=localStorage.getItem(STORAGE_KEY)
  if(raw)return normalizeBusiness(JSON.parse(raw))
 }catch{return null}
}
export function Account({db,save}:FormProps){
 const [msg,tell]=useState('')
 const {ask,modal}=useConfirmation()
 const [old]=useState(legacy)
 const changed=old?.cases.filter(c=>JSON.stringify(c)!==JSON.stringify(db.cases.find(p=>p.id===c.id)))||[]
 const missing=old?[old.contact.qr,...old.cases.flatMap(c=>[c.cover,...c.blocks.map(b=>b.media)])].filter(m=>m&&!m.src).length:0
 const download=(data:Database)=>{
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  a.download='研创亦行-'+Date.now()+'.json';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 return <div className="yc-form">
  {modal}<section><h2>管理员密码</h2>
   <form onSubmit={async e=>{
    e.preventDefault()
    const form=e.currentTarget, input=new FormData(form)
    if(input.get('next')!==input.get('repeat'))return tell('两次输入的新密码不一致')
    if(!await ask('更新密码？','更新后将清除本机所有标签页里尚未提交的草稿。请先保存需要保留的项目。','更新密码'))return
    try{await api('admin/password',{current:input.get('current'),next:input.get('next')});clearEditorDrafts();form.reset();tell('密码已更新，其他会话已退出。')}catch(err){tell(readable(err))}
   }}>
    <label>当前密码<input required name="current" type="password" autoComplete="current-password"/></label>
    <label>新密码（至少 12 位）<input name="next" type="password" minLength={12} required autoComplete="new-password"/></label>
    <label>再次输入新密码<input name="repeat" type="password" minLength={12} required autoComplete="new-password"/></label>
    <button className="blue">更新密码</button><p role="status">{msg}</p>
   </form>
  </section>
  <section><h2>数据与迁移</h2>
   <p>当前数据库有 {db.cases.length} 个项目。导出包含文字、配置和素材引用，上传文件需单独备份。</p>
   <button onClick={()=>download(db)}><Download/>导出当前数据</button>
   {old?<><p>本浏览器旧版有 {old.cases.length} 个项目，其中 {changed.length} 个新增或内容不同。无法恢复的临时素材 {missing} 个。</p>
    <p>{changed.map(c=>c.title).join('、')}</p>
    <p>导入将采用旧版的同编号案例、分类、方向和网站设置，保留数据库中独有的案例和分类。原浏览器记录不删除。</p>
    <div className="yc-inline"><button onClick={()=>download(old)}>备份旧版</button>
    <button onClick={async()=>{
     if(!await ask('合并旧版数据？','同编号的案例、分类和网站设置将被覆盖，合并前将导出当前数据。','确认合并'))return
     download(db)
     save({...old,cases:[...old.cases,...db.cases.filter(c=>!old.cases.some(o=>o.id===c.id))],
      categories:[...old.categories,...db.categories.filter(c=>!old.categories.some(o=>o.id===c.id))]})
    }}><Import/>合并旧版数据</button></div>
   </>:<p>{old===null?'旧版数据无法解析，原记录已保留。':'本浏览器没有额外的旧版记录。若在其他浏览器编辑过，请在原浏览器、原网址打开本页。'}</p>}
  </section>
 </div>
}
