import 'reflect-metadata'
import {listProjects,showcase} from './search'
import {importProjects} from './projectSheet'
import {batchStatus,detail,mutate,updateSettings} from './projects'
import {changeMedia,cleanRemoved,library,references,upload} from './assets'
import {cachedPreview,preview} from './previews'
import {listBackups,createBackup,restore,startBackups} from './backups'
import {NestFactory} from '@nestjs/core'
import {Module,Controller,Get,Query,Post,Put,Patch,Delete,Body,Req,Res,Param,UseGuards,UseInterceptors,
 UploadedFile,BadRequestException,NotFoundException} from '@nestjs/common'
import {FileInterceptor,NestExpressApplication} from '@nestjs/platform-express'
import type {Request,Response,NextFunction} from 'express'
import {InquiryPublicApi,InquiryAdminApi} from './inquiries'
import {AdminOnly,AuthApi,SecurityApi,startCleanup,authorized} from './security'
import {actor,audit} from './audit'
import {z} from 'zod'
import {init,pool,read,save,files,config,storage} from './store'
import {parse,snapshot} from './content'
import {initAnalytics,recordAnalytics,analyticsReport} from './analytics'
import {publicSite} from './publicSite'
import {HealthController} from './health'

@Controller('api')
class PublicApi{
 @Get('showcase') overview(){return showcase()}
 @Post('analytics') track(@Body() body:unknown){return recordAnalytics(body)}
 @Get('projects') projects(@Query() query:unknown){return listProjects(query)}
 @Get('projects/:id') project(@Param('id') id:string){return detail(id)}
 @Get('content') content(){return read()}
 @Get('files/:id')
 async file(@Param('id') id:string,@Req() req:Request,@Res() res:Response){
  if(!z.uuid().safeParse(id).success)throw new NotFoundException()
  const item=(await pool.query('SELECT mime,trashed_at FROM media WHERE id=$1',[id])).rows[0]
  if(!item||(!await authorized(req)&&(item.trashed_at||!(await pool.query("SELECT 1 FROM media_links WHERE media_id=$1 AND status='published' LIMIT 1",[id])).rowCount)))throw new NotFoundException()
  res.type(item.mime).set('Content-Security-Policy',"default-src 'none'; sandbox")
  // Authorization above applies equally to derivatives. Public reads cannot queue FFmpeg.
  if(req.query.variant==='card'&&item.mime.startsWith('image/')){
   const path=await cachedPreview(id)
   if(path)return res.type('image/webp').set('Cache-Control','private, no-store').sendFile(path)
  }
  storage.send(id,res)
 }
}
@Controller('api/admin')
@UseGuards(AdminOnly)
class AdminApi{
 @Get('analytics') report(@Query() query:unknown){return analyticsReport(query)}
 @Get('projects') projects(@Query() query:unknown){return listProjects(query,true)}
 @Get('projects/:id') project(@Param('id') id:string){return detail(id,true)}
 @Post('projects/import') import(@Body() body:unknown,@Req() req:Request){return importProjects(body,actor(req))}
 @Post('projects') create(@Body() body:unknown,@Req() req:Request){return mutate('create','',body,actor(req))}
 @Put('projects/:id') edit(@Param('id') id:string,@Body() body:unknown,@Req() req:Request){
  return mutate('update',id,body,actor(req))
 }
 @Patch('projects/status') batch(@Body() body:unknown,@Req() req:Request){
  return batchStatus(body,actor(req))
 }
 @Patch('projects/:id/status') publish(@Param('id') id:string,@Body() body:unknown,@Req() req:Request){
  return mutate('status',id,body,actor(req))
 }
 @Delete('projects/:id') remove(@Param('id') id:string,@Body() body:unknown,@Req() req:Request){
  return mutate('delete',id,body,actor(req))
 }
 @Put('settings') settings(@Body() body:unknown,@Req() req:Request){return updateSettings(body,actor(req))}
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
 @Get('media') media(@Query() query:unknown){return library(query)}
 @Get('media/:id/links') links(@Param('id') id:string){return references(id)}
 @Get('media/:id/preview')
 async thumbnail(@Param('id') id:string,@Res() res:Response){
  const item=(await pool.query('SELECT mime FROM media WHERE id=$1',[parse(z.uuid(),id)])).rows[0]
  if(!item)throw new NotFoundException()
  try{
   const path=await preview(id,item.mime)
   res.type('image/webp').set('Cache-Control','private, max-age=3600').sendFile(path)
  }catch{
   if(item.mime.startsWith('image/'))storage.send(id,res.type(item.mime))
   else res.status(204).end()
  }
 }
 @Patch('media/:id') manage(@Param('id') id:string,@Body() body:unknown,@Req() req:Request){
  return changeMedia(id,body,actor(req))
 }
 @Post('media')
 @UseInterceptors(FileInterceptor('file',{dest:files,limits:{fileSize:200*1024*1024,files:1,fields:0}}))
 upload(@Req() req:Request,@UploadedFile() file?:Express.Multer.File){return upload(file,actor(req))}
}
@Module({controllers:[InquiryPublicApi,InquiryAdminApi,PublicApi,AdminApi,AuthApi,SecurityApi,HealthController]})
class AppModule{}
async function main(){
 await init()
 await initAnalytics()
 const app=await NestFactory.create<NestExpressApplication>(AppModule)
 if(config.proxy)app.set('trust proxy',config.proxy)
 app.useBodyParser('json',{limit:'12mb'})
 app.use((req:Request,res:Response,next:NextFunction)=>{
  res.set({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'})
  const origin=req.headers.origin
  const readOnly=req.method==='GET'||req.method==='HEAD'
  if(!config.hosts.includes(req.headers.host?.toLowerCase()||'')||
     (origin&&!config.origins.includes(origin))||
     (config.production&&!readOnly&&!origin)||
     (!readOnly&&req.headers['x-yc-client']!=='studio')){
   res.status(403).json({message:'请求来源不受信任'});return
  }
  res.once('finish',()=>{
   if(!res.locals.authenticated||res.statusCode<400||readOnly)return
   const action=req.path.split('/')[3]
   const category=action==='media'?'media':action==='restore'||action==='backups'?'backup':['projects','settings','content'].includes(action)?'content':'auth'
   if(action==='password'&&[403,429].includes(res.statusCode))return
   const names:Record<string,string>={projects:'项目变更',settings:'保存设置',content:'保存内容',media:'素材操作',restore:'恢复数据',backups:'手动备份',password:'修改密码',revoke:'撤销会话'}
   if(action&&Object.hasOwn(names,action))void audit(pool,actor(req),category,names[action]+'失败','HTTP '+res.statusCode,false)
    .catch(()=>console.error('写入失败记录时出错'))
  })
  next()
 })
 if(config.production)app.use(publicSite)
 await app.listen(config.apiPort,config.apiHost)
 void cleanRemoved().catch(()=>console.error('部分素材等待下次启动时清理'))
 startCleanup()
 startBackups()
}
main().catch(e=>{console.error(e);process.exit(1)})
