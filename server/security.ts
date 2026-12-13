import {cleanupInquiries} from './inquirySchema'
import {Controller,Get,Post,Body,Req,Res,Query,UseGuards,ExecutionContext,UnauthorizedException,ForbiddenException,BadRequestException,HttpException} from '@nestjs/common'
import type {Request,Response} from 'express'
import {randomBytes,createHash,createHmac} from 'node:crypto'
import {rm} from 'node:fs/promises'
import {join} from 'node:path'
import {z} from 'zod'
import {pool,transaction,config,hash,verify,root} from './store'
import {actor,audit} from './audit'
import {parse} from './content'
import type {PoolClient} from 'pg'

const cookie='yc_session'
const options={httpOnly:true,sameSite:'strict' as const,secure:config.production,path:'/api'}
const digest=(text:string)=>createHash('sha256').update(text).digest('hex')
const session=(req:Request)=>digest(req.headers.cookie?.match(/(?:^|;\s*)yc_session=([a-f0-9]{64})(?:;|$)/)?.[1]||'')
const password=z.string().min(1).max(128)
const unauthorized=()=>new UnauthorizedException('登录已过期，请重新登录')
async function identity(req:Request){
 const {rows}=await pool.query<{name:string,role:'owner'|'analyst',id:string,expires:Date}>(`
  SELECT a.name,a.role,s.id,s.expires FROM sessions s JOIN admins a ON a.name=s.account
  WHERE s.token=$1 AND s.expires>now() AND a.enabled`,[session(req)])
 return rows[0]
}
export async function authorized(req:Request){
 return (await identity(req))?.role==='owner'
}
export class AdminOnly{
 async canActivate(ctx:ExecutionContext){
  const http=ctx.switchToHttp()
  const req=http.getRequest<Request>()
  const user=await identity(req)
  if(!user)throw unauthorized()
  // The session is valid even when this operation is forbidden. This marker is
  // solely for failure attribution, never for granting permission.
  http.getResponse<Response>().locals.auditPrincipal={name:user.name,role:user.role}
  if(user.role!=='owner'&&!(user.role==='analyst'&&req.method==='GET'&&
    ['/api/admin/session','/api/admin/analytics'].includes(req.path)))throw new ForbiddenException('此账号仅可查看经营统计')
  return true
 }
}

async function reserve(req:Request,username:string,action:string){
 const who=actor(req,username==='admin'?'admin':'未知账号')
 const base=action+':'+who.ip
 const scopes=[base,base+':'+digest(username)]
 const hits=await transaction(async db=>{
  for(const [index,key] of scopes.entries()){
   const {rows}=await db.query(`INSERT INTO login_limits VALUES ($1,1,now()+interval '60 seconds')
    ON CONFLICT(bucket) DO UPDATE SET hits=CASE WHEN login_limits.until_at<=now() THEN 1 ELSE login_limits.hits+1 END,
    until_at=CASE WHEN login_limits.until_at<=now() THEN excluded.until_at ELSE login_limits.until_at END RETURNING hits`,[key])
   const limit=index===0?24:8
   if(rows[0].hits>limit){
    if(rows[0].hits===limit+1)await audit(db,who,'auth',action+'限流','短时间内尝试次数过多',false)
    return false
   }
  }
  return true
 })
 if(!hits)throw new HttpException('操作过于频繁，请在一分钟后重试',429)
 return who
}
async function issue(db:PoolClient,req:Request,account="admin"){
 const token=randomBytes(32).toString('hex')
 const who=actor(req,account)
 await db.query('DELETE FROM sessions WHERE token=$1',[session(req)])
 await db.query(`INSERT INTO sessions(token,account,expires,started,ip,device)
  VALUES ($1,$2,now()+interval '12 hours',now(),$3,$4)`,[digest(token),who.account,who.ip,who.device])
 return token
}
@Controller('api')
export class AuthApi{
 @Post('login')
 async login(@Body() body:unknown,@Req() req:Request,@Res({passthrough:true}) res:Response){
  const input=parse(z.object({username:z.string().max(80),password}),body)
  await reserve(req,input.username,'登录')
  const admin=(await pool.query("SELECT name,digest,enabled FROM admins WHERE name IN ('admin',$1) ORDER BY (name=$1) DESC LIMIT 1",[input.username])).rows[0]
  const who=actor(req,admin.name===input.username?admin.name:'未知账号')
  if(!await verify(input.password,admin.digest)||admin.name!==input.username||!admin.enabled){
   await audit(pool,who,'auth','登录失败','账号或密码错误',false)
   throw new UnauthorizedException('账号或密码错误')
  }
  const token=await transaction(async db=>{
   const valid=await db.query("SELECT 1 FROM admins WHERE name=$2 AND enabled AND digest=$1 FOR SHARE",[admin.digest,admin.name])
   if(!valid.rowCount)throw unauthorized()
   const token=await issue(db,req,admin.name)
   await db.query('DELETE FROM login_limits WHERE bucket=$1',['登录:'+who.ip+':'+digest(input.username)])
   await audit(db,who,'auth','登录成功')
   return token
  })
  res.cookie(cookie,token,{...options,maxAge:43200000})
  return {ok:true}
 }
 @Post('logout')
 async logout(@Req() req:Request,@Res({passthrough:true}) res:Response){
  await transaction(async db=>{
   const ended=await db.query('DELETE FROM sessions WHERE token=$1 RETURNING account',[session(req)])
   if(ended.rowCount)
    await audit(db,actor(req,ended.rows[0].account),'auth','退出登录')
  })
  res.clearCookie(cookie,options)
  return {ok:true}
 }
}

@Controller('api/admin')
@UseGuards(AdminOnly)
export class SecurityApi{
 @Post('password')
 async change(@Body() body:unknown,@Req() req:Request,@Res({passthrough:true}) res:Response){
  const input=parse(z.object({current:password,next:z.string().min(12).max(128)}),body)
  const who=await reserve(req,'admin','改密')
  const admin=(await pool.query("SELECT digest FROM admins WHERE name='admin'")).rows[0]
  if(!await verify(input.current,admin.digest)){
   await audit(pool,who,'auth','改密失败','当前密码不正确',false)
   throw new ForbiddenException('当前密码不正确')
  }
  if(input.current===input.next||input.next.trim().length<12)throw new BadRequestException('请设置不同的新密码，去除首尾空格后至少 12 位')
  const next=await hash(input.next)
  const token=await transaction(async db=>{
   const changed=await db.query("UPDATE admins SET digest=$1 WHERE name='admin' AND digest=$2",[next,admin.digest])
   if(!changed.rowCount)throw unauthorized()
   if(!(await db.query('DELETE FROM sessions WHERE token=$1 AND expires>now()',[session(req)])).rowCount)throw unauthorized()
   await db.query("DELETE FROM sessions WHERE account='admin'")
   await audit(db,who,'auth','修改密码','其他会话已退出')
   return issue(db,req)
  })
  res.cookie(cookie,token,{...options,maxAge:43200000})
  if(!config.production)await rm(join(root,'初始登录.txt'),{force:true}).catch(()=>console.warn('旧初始登录文件清理失败'))
  return {ok:true}
 }
 @Get('accounts')
 async accounts(){
  return (await pool.query('SELECT name,role,enabled FROM admins ORDER BY name')).rows
 }
 @Post('accounts')
 async manage(@Req() req:Request,@Body() body:unknown){
  const name=z.string().regex(/^[a-z][a-z0-9_-]{2,31}$/).refine(value=>value!=='admin')
  const secret=password.refine(value=>value.trim().length>=12)
  const change=parse(z.discriminatedUnion('action',[
   z.strictObject({action:z.literal('create'),name,password:secret}),
   z.strictObject({action:z.literal('reset'),name,password:secret}),
   z.strictObject({action:z.literal('disable'),name})
  ]),body)
  const digest=change.action==='disable'?null:await hash(change.password)
  return transaction(async db=>{
   const result=change.action==='create'
    ?await db.query('INSERT INTO admins(name,digest) VALUES($1,$2) ON CONFLICT DO NOTHING',[change.name,digest])
    :await db.query(`UPDATE admins SET digest=coalesce($2,digest),enabled=($2::text IS NOT NULL)
      WHERE name=$1 AND role='analyst'`,[change.name,digest])
   if(!result.rowCount)throw new BadRequestException('账号已存在或不可修改')
   await db.query('DELETE FROM sessions WHERE account=$1',[change.name])
   await audit(db,actor(req),'auth',{create:'新增统计账号',reset:'重设密码并启用',disable:'停用统计账号'}[change.action],change.name)
   return {ok:true}
  })
 }
 @Get('session') async active(@Req() req:Request){
  const user=await identity(req)
  if(!user)throw unauthorized()
  return {ok:true,name:user.name,role:user.role,draftScope:user.id?digest('editor:'+user.id):undefined}
 }
 // Purpose-bound encryption only. The cookie and its database digest stay server-side.
 @Get('draft-key')
 async draftKey(@Req() req:Request,@Res({passthrough:true}) res:Response){
  const user=await identity(req)
  if(!user?.id||user.role!=='owner')throw unauthorized()
  res.set('Cache-Control','private, no-store')
  const secret=createHmac('sha256',session(req)).update('yc/editor/v2:'+user.id).digest('base64')
  return {draftScope:digest('editor:'+user.id),secret,expires:user.expires.getTime()}
 }
 @Get('sessions')
 async sessions(@Req() req:Request){
  return (await pool.query(`SELECT id,device,ip,coalesce(started,expires-interval '12 hours') AS started,
   expires,token=$1 AS current FROM sessions WHERE account='admin' AND expires>now()
   ORDER BY current DESC,started DESC`,[session(req)])).rows
 }
 @Post('revoke')
 async revoke(@Req() req:Request,@Body() body:unknown){
  const {id}=parse(z.object({id:z.union([z.uuid(),z.literal('others')])}),body)
  return transaction(async db=>{
   const deleted=await db.query(`DELETE FROM sessions WHERE account='admin' AND token<>$1 AND expires>now()
    AND ($2='others' OR id::text=$2) RETURNING device`,[session(req),id])
   if(!deleted.rowCount)throw new BadRequestException('没有可退出的其他会话，请刷新')
   await audit(db,actor(req),'auth','撤销会话',id==='others'?'退出其他 '+deleted.rowCount+' 个会话':deleted.rows[0].device)
   return {ok:true}
  })
 }
 @Get('events')
 async events(@Query() query:unknown){
  const {page,filter}=parse(z.object({page:z.coerce.number().int().min(1).max(100000).default(1),
   filter:z.enum(['all','auth','content','media','backup','failed']).default('all')}),query)
  const where="WHERE ($1='all' OR category=$1 OR ($1='failed' AND NOT ok))"
  const count=await pool.query('SELECT count(*)::int AS total FROM audit_events '+where,[filter])
  const {rows}=await pool.query('SELECT * FROM audit_events '+where+' ORDER BY id DESC LIMIT 10 OFFSET $2',[filter,(page-1)*10])
  const failed=await pool.query("SELECT count(*)::int AS n FROM audit_events WHERE category='auth' AND NOT ok AND created>now()-interval '24 hours'")
  return {total:count.rows[0].total,rows,failures:failed.rows[0].n}
 }
}

export function startCleanup(){
 const run=async()=>{
  await cleanupInquiries(pool)
  await pool.query(`DELETE FROM sessions WHERE expires<=now();
   DELETE FROM login_limits WHERE until_at<=now();
   DELETE FROM audit_events WHERE created<now()-interval '90 days'`)
 }
 const cleanup=()=>run().catch(()=>console.error('会话和日志清理失败'))
 void cleanup()
 setInterval(cleanup,3600000).unref()
}
