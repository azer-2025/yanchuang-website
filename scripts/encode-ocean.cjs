// Regenerate the web clips from the local master. Node 22 + FFmpeg with libx264, libvpx and libwebp.
const {execFileSync}=require('node:child_process')
const {mkdirSync,statSync}=require('node:fs')
const {join}=require('node:path')
const dir=join(__dirname,'../public/media/ocean')
const out=join(dir,'web')
mkdirSync(out,{recursive:true})
// Match object-position: 72% center on portrait screens; all breakpoints share frame indices.
const profiles=[
 ['portrait','crop=1440:1440:806:0,scale=960:960:flags=lanczos','3500k'],
 ['wide','scale=1920:1080:flags=lanczos','6800k']
]
const parts=[['surface',0,123,30],['dive',123,202,6],['underwater',324,128,30]]
for(const [profile,filter,rate] of profiles){
 for(const [phase,start,frames,gop] of parts){
  const name=join(out,profile+'-'+phase+'.mp4')
  execFileSync('ffmpeg',['-nostdin','-loglevel','error','-y','-threads','3','-ss',String(start/30),
   '-i',join(dir,'douyin-ocean-plate-clarity.mp4'),'-an','-vf',filter+',setsar=1',
   '-frames:v',String(frames),'-c:v','libx264','-pix_fmt','yuv420p','-preset','fast','-threads','3',
   '-crf','20','-maxrate',rate,'-bufsize',rate,'-g',String(gop),'-movflags','+faststart',name],
   {windowsHide:true,stdio:'inherit'})
  console.log(profile,phase,statSync(name).size)
 }
}

// Keep alpha so the still fallback uses the same palette and mask as the animated orb.
const about=join(dir,'../about')
execFileSync('ffmpeg',['-nostdin','-loglevel','error','-y','-c:v','libvpx-vp9',
 '-i',join(about,'glass-orb.webm'),'-an','-frames:v','1','-q:v','80','-c:v','libwebp',
 join(about,'glass-orb.webp')],{windowsHide:true,stdio:'inherit'})
