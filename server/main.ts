import 'reflect-metadata'
import {detect} from './detect'
import {listBackups,createBackup,restore,startBackups} from './backups'
import {NestFactory} from '@nestjs/core'
import {Module,Controller,Get,Post,Put,Body,Req,Res,Param,UseGuards,UseInterceptors,
 UploadedFile,BadRequestException,NotFoundException} from '@nestjs/common'
import {FileInterceptor,NestExpressApplication} from '@nestjs/platform-express'
import type {Request,Response,NextFunction} from 'express'
import {randomUUID} from 'node:crypto'
import {rm} from 'node:fs/promises'
import {AdminOnly,AuthApi,SecurityApi,startCleanup,authorized} from './security'
import {actor,audit} from './audit'
import {z} from 'zod'
import {init,pool,read,save,transaction,files,config,storage} from './store'
import {parse,snapshot,referenced} from './content'

@Controller('api')
class PublicApi{
 @Get('content') content(){return read()}
 @Get('files/:id')
 async file(@Param('id') id:string,@Req() req:Request,@Res() res:Response){
  if(!z.uuid().safeParse(id).success)throw new NotFoundException()
  const item=(await pool.query('SELECT mime FROM media WHERE id=$1',[id])).rows[0]
  if(!item||(!await authorized(req)&&!referenced((await read()).data).some(m=>m.id===id)))throw new NotFoundException()
  res.type(item.mime).set('Content-Security-Policy',"default-src 'none'; sandbox")
  storage.send(id,res)
 }
}
@Controller('api/admin')
@UseGuards(AdminOnly)
class AdminApi{
 @Get('backups') backups(){return listBackups()}
 @Post('backups') backup(@Req() req:Request){return createBackup('manual',actor(req))}
 @Post('restore') restoreContent(@Req() req:Request,@Body() body:unknown){
  const input=parse(z.object({id:z.string().max(64),revision:z.number().int().positive()}),body)
  return restore(input.id,input.revision,actor(req))
 }
 @Get('content') content(){return read(true)}
 @Put('content') async update(@Req() req:Request,@Body() body:unknown){
  const input=parse(z.object({revision:z.number().int().positive(),data:snapshot}),body)
  return save(input.data,input.revision,actor(req))
 }
 @Get('media') async media(){
  return (await pool.query('SELECT id,name,mime,bytes,created FROM media ORDER BY created DESC')).rows
 }
 @Post('media')
 @UseInterceptors(FileInterceptor('file',{dest:files,limits:{fileSize:200*1024*1024,files:1,fields:0}}))
 async upload(@Req() req:Request,@UploadedFile() file?:Express.Multer.File){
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
   await transaction(async db=>{
    await db.query('INSERT INTO media(id,name,mime,bytes) VALUES ($1,$2,$3,$4)',[id,name,mime,file.size])
    await audit(db,actor(req),'media','上传素材',name)
   })
   return {id,name,kind:mime.split('/')[0],src:'/api/files/'+id}
  }catch(error){if(stored)await storage.remove(id);else await rm(file.path,{force:true});throw error}
 }
}
@Module({controllers:[PublicApi,AdminApi,AuthApi,SecurityApi]})
class AppModule{}
async function main(){
 await init()
 const app=await NestFactory.create<NestExpressApplication>(AppModule)
 if(config.proxy)app.set('trust proxy',config.proxy)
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
  res.once('finish',()=>{
   if(!res.locals.authenticated||res.statusCode<400||req.method==='GET')return
   const action=req.path.split('/').filter(Boolean).pop()
   const category=action==='media'?'media':action==='restore'||action==='backups'?'backup':action==='content'?'content':'auth'
   if(action==='password'&&[403,429].includes(res.statusCode))return
   const names:Record<string,string>={content:'保存内容',media:'上传素材',restore:'恢复数据',backups:'手动备份',password:'修改密码',revoke:'撤销会话'}
   if(action&&Object.hasOwn(names,action))void audit(pool,actor(req),category,names[action]+'失败','HTTP '+res.statusCode,false)
    .catch(()=>console.error('写入失败记录时出错'))
  })
  next()
 })
 await app.listen(config.apiPort,config.apiHost)
 startCleanup()
 startBackups()
}
main().catch(e=>{console.error(e);process.exit(1)})
