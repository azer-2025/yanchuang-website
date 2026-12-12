import {open} from 'node:fs/promises'
import {BadRequestException} from '@nestjs/common'
export async function detect(path:string){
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
