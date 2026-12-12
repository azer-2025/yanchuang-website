import 'reflect-metadata'
import {NestFactory} from '@nestjs/core'
import {Module,Controller,Get,Post,Put,Body,Req,Res,Param,UseGuards,UseInterceptors,
 UploadedFile,ExecutionContext,UnauthorizedException,ForbiddenException,BadRequestException,NotFoundException,HttpException} from '@nestjs/common'
import {FileInterceptor,NestExpressApplication} from '@nestjs/platform-express'
import type {Request,Response,NextFunction} from 'express'
import {randomBytes,createHash,randomUUID} from 'node:crypto'
import {open,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {z} from 'zod'
import {init,pool,read,save,verify,hash,files,root,config,storage} from './store'
import {parse,snapshot,referenced} from './content'

const cookie='yc_session'
const cookieOptions={httpOnly:true,sameSite:'strict' as const,secure:config.production,path:'/api'}
const digest=(text:string)=>createHash('sha256').update(text).digest('hex')
const session=(req:Request)=>digest(req.headers.cookie?.match(/(?:^|;\s*)yc_session=([a-f0-9]{64})(?:;|$)/)?.[1]||'')
async function authorized(req:Request){
 return !!(await pool.query('SELECT 1 FROM sessions WHERE token=$1 AND expires>now()',[session(req)])).rowCount
}
class AdminOnly{
 async canActivate(context:ExecutionContext){
  if(!await authorized(context.switchToHttp().getRequest()))throw new UnauthorizedException('请先登录')
  return true
 }
}
const password=z.string().min(1).max(128)
let attempts:number[]=[]
@Controller('api')
class PublicApi{
 @Get('content') content(){return read()}
 @Post('login')
 async login(@Body() body:unknown,@Res({passthrough:true}) res:Response){
  const input=parse(z.object({username:z.string().max(80),password}),body)
  attempts=attempts.filter(t=>Date.now()-t<60_000)
  if(attempts.length>=8)throw new HttpException('操作过于频繁，请稍后再试',429)
  attempts.push(Date.now())
  const admin=(await pool.query('SELECT * FROM admins WHERE name=$1',[input.username])).rows[0]
  if(!admin||!await verify(input.password,admin.digest))throw new UnauthorizedException('账号或密码错误')
  attempts=[]
  const token=randomBytes(32).toString('hex')
  await pool.query("INSERT INTO sessions VALUES ($1,$2,now()+interval '12 hours')",[digest(token),admin.name])
  res.cookie(cookie,token,{...cookieOptions,maxAge:43200000})
  return {ok:true}
 }
 @Post('logout')
 async logout(@Req() req:Request,@Res({passthrough:true}) res:Response){
  await pool.query('DELETE FROM sessions WHERE token=$1',[session(req)])
  res.clearCookie(cookie,cookieOptions)
  return {ok:true}
 }
 @Get('files/:id')
 async file(@Param('id') id:string,@Req() req:Request,@Res() res:Response){
  if(!z.uuid().safeParse(id).success)throw new NotFoundException()
  const item=(await pool.query('SELECT mime FROM media WHERE id=$1',[id])).rows[0]
  if(!item||(!await authorized(req)&&!referenced((await read()).data).some(m=>m.id===id)))throw new NotFoundException()
  res.type(item.mime).set('Content-Security-Policy',"default-src 'none'; sandbox")
  storage.send(id,res)
 }
}
async function detect(path:string){
 const fh=await open(path,'r')
 const b=Buffer.alloc(32)
 try{await fh.read(b)}finally{await fh.close()}
 if(b.subarray(0,8).toString('hex')==='89504e470d0a1a0a')return 'image/png'
 if(b.subarray(0,3).toString('hex')==='ffd8ff')return 'image/jpeg'
 if(b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP')return 'image/webp'
 if(b.toString('ascii',4,8)==='ftyp'&&/^(mp4|iso|avc|M4V)/.test(b.toString('ascii',8,12)))return 'video/mp4'
 if(b.subarray(0,4).toString('hex')==='1a45dfa3')return 'video/webm'
 throw new BadRequestException('请选择 PNG、JPEG、WebP、MP4 或 WebM 文件')
}
@Controller('api/admin')
@UseGuards(AdminOnly)
class AdminApi{
 @Get('content') content(){return read(true)}
 @Put('content') async update(@Body() body:unknown){
  const input=parse(z.object({revision:z.number().int().positive(),data:snapshot}),body)
  return save(input.data,input.revision)
 }
 @Post('password') async change(@Body() body:unknown,@Req() req:Request){
  const input=parse(z.object({current:password,next:z.string().min(12).max(128)}),body)
  const admin=(await pool.query('SELECT digest FROM admins WHERE name=$1',['admin'])).rows[0]
  if(!await verify(input.current,admin.digest))throw new ForbiddenException('当前密码不正确')
  await pool.query('UPDATE admins SET digest=$1 WHERE name=$2',[await hash(input.next),'admin'])
  await pool.query('DELETE FROM sessions WHERE token<>$1',[session(req)])
  if(!config.production)await rm(join(root,'初始登录.txt'),{force:true})
  return {ok:true}
 }
 @Get('media') async media(){
  return (await pool.query('SELECT id,name,mime,bytes,created FROM media ORDER BY created DESC')).rows
 }
 @Post('media')
 @UseInterceptors(FileInterceptor('file',{dest:files,limits:{fileSize:200*1024*1024,files:1,fields:0}}))
 async upload(@UploadedFile() file?:Express.Multer.File){
  if(!file)throw new BadRequestException('请选择文件')
  const id=randomUUID()
  let stored=false
  try{
   const mime=await detect(file.path)
   if(mime!==file.mimetype)throw new BadRequestException('文件格式与内容不符')
   if(mime.startsWith('image/')&&file.size>12*1024*1024)throw new BadRequestException('图片不能超过 12 MB')
   const name=Buffer.from(file.originalname,'latin1').toString('utf8').slice(0,220)
   await storage.put(id,file.path)
   stored=true
   await pool.query('INSERT INTO media(id,name,mime,bytes) VALUES ($1,$2,$3,$4)',[id,name,mime,file.size])
   return {id,name,kind:mime.split('/')[0],src:'/api/files/'+id}
  }catch(error){if(stored)await storage.remove(id);else await rm(file.path,{force:true});throw error}
 }
}
@Module({controllers:[PublicApi,AdminApi]})
class AppModule{}
async function main(){
 await init()
 const app=await NestFactory.create<NestExpressApplication>(AppModule)
 app.useBodyParser('json',{limit:'12mb'})
 app.use((req:Request,res:Response,next:NextFunction)=>{
  res.set({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'})
  const origin=req.headers.origin
  if(!config.hosts.includes(req.headers.host?.toLowerCase()||'')||
     (origin&&!config.origins.includes(origin))||
     (config.production&&req.method!=='GET'&&!origin)||
     (req.method!=='GET'&&req.headers['x-yc-client']!=='studio')){
   res.status(403).json({message:'请求来源不受信任'});return
  }
  next()
 })
 await app.listen(config.apiPort,config.apiHost)
}
main().catch(e=>{console.error(e);process.exit(1)})
