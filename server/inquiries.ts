import {BadRequestException,Body,ConflictException,Controller,Get,HttpException,Param,Patch,Post,Query,Req,ServiceUnavailableException,UseGuards} from '@nestjs/common'
import type {Request} from 'express'
import {createHash} from 'node:crypto'
import {z} from 'zod'
import {config,pool,transaction} from './store'
import {AdminOnly} from './security'
import {actor,audit} from './audit'

const submission=z.strictObject({
 topic:z.enum(['选题咨询','项目进度','其他问题']),
 wechat:z.string().max(24).trim().regex(/^[A-Za-z][A-Za-z0-9_-]{5,19}$/),
 consent:z.literal(true)
})
const idSchema=z.string().regex(/^[1-9][0-9]{0,18}$/).refine(id=>id.length<19||id<='9223372036854775807')
const update=z.strictObject({
 from:z.enum(['new','contacted']),status:z.enum(['contacted','closed'])
})

@Controller('api/inquiries')
export class InquiryPublicApi{
 @Get('availability') availability(){return {enabled:config.inquiries}}
 @Post() async receive(@Req() req:Request,@Body() body:unknown){
  if(!config.inquiries)throw new ServiceUnavailableException('暂未开放留言')
  const parsed=submission.safeParse(body)
  if(!parsed.success)throw new BadRequestException('请确认微信号、咨询方向和联系授权')
  const {wechat,topic}=parsed.data
  const ip=createHash('sha256').update(req.ip||req.socket.remoteAddress||'unknown').digest('hex')
  return transaction(async db=>{
   // Share short-lived counters across workers. Never store an IP or referrer on a lead.
   const limit=await db.query(`INSERT INTO login_limits(bucket,hits,until_at)
    VALUES ($1,1,now()+interval '10 minutes')
    ON CONFLICT(bucket) DO UPDATE SET
      hits=CASE WHEN login_limits.until_at<=now() THEN 1 ELSE login_limits.hits+1 END,
      until_at=CASE WHEN login_limits.until_at<=now() THEN excluded.until_at ELSE login_limits.until_at END
    RETURNING hits`,['inquiry:'+ip])
   if(limit.rows[0].hits>5)throw new HttpException('留言过于频繁，请稍后再试',429)
   await db.query('INSERT INTO inquiries(topic,wechat) VALUES ($1,$2)',[topic,wechat])
   return {received:true}
  })
 }
}

@Controller('api/admin/inquiries')
@UseGuards(AdminOnly)
export class InquiryAdminApi{
 @Get() async list(@Query('before') before?:string){
  if(before!==undefined&&!idSchema.safeParse(before).success)throw new BadRequestException('无效页码')
  const {rows}=await pool.query(`SELECT id,created,topic,wechat,status FROM inquiries
    WHERE created>now()-interval '30 days' AND ($1::bigint IS NULL OR id<$1)
    ORDER BY id DESC LIMIT 21`,[before??null])
  return {items:rows.slice(0,20),more:rows.length>20,enabled:config.inquiries}
 }
 @Patch(':id') async follow(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){
  const parsed=update.safeParse(body)
  if(!idSchema.safeParse(id).success||!parsed.success||parsed.data.from===parsed.data.status)
   throw new BadRequestException('无效的跟进操作')
  const {from,status}=parsed.data
  return transaction(async db=>{
   const result=await db.query(`UPDATE inquiries SET status=$1,
    wechat=CASE WHEN $1='closed' THEN '' ELSE wechat END
    WHERE id=$2 AND status=$3 AND created>now()-interval '30 days'`,[status,id,from])
   if(!result.rowCount)throw new ConflictException('记录已变更或过期，请刷新')
   await audit(db,actor(req),'content','咨询跟进',status==='closed'?'已关闭':'已联系')
   return {status}
  })
 }
}
