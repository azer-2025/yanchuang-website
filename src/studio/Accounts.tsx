import {useEffect,useState} from 'react'
import {api,readable} from './api'
import {useConfirmation} from './Confirm'

type User={name:string,role:'owner'|'analyst',enabled:boolean}
export function Accounts({refresh}:{refresh:()=>void}){
 const [accounts,list]=useState<User[]>([])
 const [target,reset]=useState('')
 const [busy,wait]=useState(false)
 const [message,tell]=useState('')
 const {ask,modal}=useConfirmation()
 const reload=()=>api<User[]>('admin/accounts').then(list)
 useEffect(()=>{void reload().catch(e=>tell(readable(e)))},[])
 async function change(action:'disable'|'create'|'reset',name:string,password?:string){
  if(action!=='create'&&!await ask(action==='disable'?'停用账号？':'重设密码并启用账号？',name+' 的现有登录将全部退出。','确认'))return
  wait(true)
  try{
   await api('admin/accounts',{action,name,password})
   reset('');tell('账号已更新。');refresh()
   await reload()
  }catch(e){tell(readable(e))}
  finally{wait(false)}
 }
 return <section>
  {modal}<h2>管理员权限</h2>
  <p>仅 admin 可管理官网与账号。统计员只能查看经营统计，不能查看咨询、草稿或备份。</p>
  {accounts.map(user=><div key={user.name} className="yc-inline">
   <strong>{user.name}</strong><small>{user.role==='owner'?'所有者':user.enabled?'统计员 · 已启用':'统计员 · 已停用'}</small>
   {user.role==='analyst'&&<>
    <button disabled={busy} onClick={()=>reset(user.name)}>重设密码并启用</button>
    {user.enabled&&<button disabled={busy} onClick={()=>change('disable',user.name)}>停用</button>}
   </>}
  </div>)}
  <form key={target} className="yc-inline" onSubmit={e=>{
   e.preventDefault()
   const form=e.currentTarget,data=new FormData(form)
   form.reset()
   void change(target?'reset':'create',target||String(data.get('name')),String(data.get('password')))
  }}>
   {target?<strong>{target}</strong>:<input required name="name" aria-label="统计员账号" placeholder="小写字母开头，3–32 位" pattern="[a-z][a-z0-9_\\-]{2,31}" autoComplete="off"/>}
   <input required type="password" aria-label="统计员新密码" name="password" minLength={12} maxLength={128} autoComplete="new-password" placeholder="新密码，至少 12 位"/>
   <button disabled={busy}>{target?'重设并启用':'新增统计员'}</button>
   {target&&<button type="button" disabled={busy} onClick={()=>reset('')}>取消</button>}
  </form>
  <div role="status">{message}</div>
 </section>
}
