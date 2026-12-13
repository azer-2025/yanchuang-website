import {Controller,Get,Post,Body,Req,Res,Query,UseGuards,ExecutionContext,UnauthorizedException,ForbiddenException,BadRequestException,HttpException} from '@nestjs/common'
import type {Request,Response} from 'express'
import {randomBytes,createHash} from 'node:crypto'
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
export async function authorized(req:Request){
 return !!(await pool.query("SELECT 1 FROM sessions WHERE token=$1 AND account='admin' AND expires>now()",[session(req)])).rowCount
}
export class AdminOnly{
 async canActivate(ctx:ExecutionContext){
  const http=ctx.switchToHttp()
  if(!await authorized(http.getRequest()))throw unauthorized()
  http.getResponse().locals.authenticated=true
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
async function issue(db:PoolClient,req:Request){
 const token=randomBytes(32).toString('hex')
 const who=actor(req)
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
  const who=await reserve(req,input.username,'登录')
  const admin=(await pool.query("SELECT digest FROM admins WHERE name='admin'")).rows[0]
  if(!await verify(input.password,admin.digest)||input.username!=='admin'){
   await audit(pool,who,'auth','登录失败','账号或密码错误',false)
   throw new UnauthorizedException('账号或密码错误')
  }
  const token=await transaction(async db=>{
   const valid=await db.query("SELECT 1 FROM admins WHERE name='admin' AND digest=$1 FOR SHARE",[admin.digest])
   if(!valid.rowCount)throw unauthorized()
   const token=await issue(db,req)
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
   if((await db.query('DELETE FROM sessions WHERE token=$1',[session(req)])).rowCount)
    await audit(db,actor(req),'auth','退出登录')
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
 @Get('session') async active(@Req() req:Request){
  // Scope local drafts to the public session UUID, never the login credential.
  const {rows}=await pool.query('SELECT id FROM sessions WHERE token=$1 AND expires>now()',[session(req)])
  if(!rows.length)throw unauthorized()
  return {ok:true,draftScope:rows[0].id?digest('editor:'+rows[0].id):undefined}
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
  await pool.query(`DELETE FROM sessions WHERE expires<=now();
   DELETE FROM login_limits WHERE until_at<=now();
   DELETE FROM audit_events WHERE created<now()-interval '90 days'`)
 }
 const cleanup=()=>run().catch(()=>console.error('会话和日志清理失败'))
 void cleanup()
 setInterval(cleanup,3600000).unref()
}
