"""Generate a tiny local, silent WebM from Pillow's VP8 frames; no runtime dependency."""
from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
import io, struct

root=Path(__file__).resolve().parents[1]
out=root/'public'/'demo'/'project-demo.webm'
def vint(n):
    for length in range(1,9):
        if n < (1 << (7*length))-1:
            return (n | (1 << (7*length))).to_bytes(length,'big')
def element(tag,data):
    return bytes.fromhex(tag)+vint(len(data))+data
def number(tag,value):
    return element(tag,value.to_bytes(max(1,(value.bit_length()+7)//8),'big'))
def text(tag,value):
    return element(tag,value.encode())
font_path='C:/Windows/Fonts/msyh.ttc'
try:
    title_font=ImageFont.truetype(font_path,23)
    body_font=ImageFont.truetype(font_path,13)
except OSError:
    title_font=body_font=ImageFont.load_default()
frames=[]
for n in range(30):
    img=Image.new('RGB',(640,360),'#eef3f9');d=ImageDraw.Draw(img)
    d.rectangle((0,0,640,32),fill='#fafcfe')
    d.text((16,9),'YANCHUANG / DEMO VIDEO',font=body_font,fill='#829db9')
    d.rectangle((0,32,130,360),fill='#264d78')
    for i,label in enumerate(['项目概览','商品管理','订单记录','系统设置']):
        d.text((18,70+i*45),label,font=body_font,fill='#bfd0e3')
    d.text((157,55),'校园二手交易系统',font=title_font,fill='#315d89')
    for i,(value,label) in enumerate([('128','演示记录'),('24','演示待办'),('86%','演示进度')]):
        x=157+i*152;d.rounded_rectangle((x,110,x+132,180),radius=4,fill='white')
        d.text((x+14,120),value,font=title_font,fill='#557b9f');d.text((x+14,154),label,font=body_font,fill='#9db0c4')
    d.rounded_rectangle((157,200,610,305),radius=4,fill='white')
    d.text((173,215),'本地示意视频 · 无真实业务数据',font=body_font,fill='#7795b3')
    d.rectangle((173,253,590,260),fill='#e6edf5')
    d.rectangle((173,253,173+int(417*(n+1)/30),260),fill='#6f9ac3')
    d.text((173,278),'界面展示 → 功能梳理 → 阶段演示',font=body_font,fill='#95aac0')
    d.text((157,330),'DEMO / 原型素材，非真实学生项目',font=body_font,fill='#9eb1c5')
    buf=io.BytesIO();img.save(buf,format='WEBP',quality=78,method=4)
    raw=buf.getvalue();pos=12;vp8=None
    while pos+8<=len(raw):
        tag=raw[pos:pos+4];size=int.from_bytes(raw[pos+4:pos+8],'little')
        if tag==b'VP8 ':vp8=raw[pos+8:pos+8+size];break
        pos+=8+size+(size%2)
    if vp8 is None:raise RuntimeError('Pillow did not produce VP8')
    frames.append(element('A3',b'\x81'+struct.pack('>h',n*200)+b'\x80'+vp8))
header=element('1A45DFA3',number('4286',1)+number('42F7',1)+number('42F2',4)+number('42F3',8)+text('4282','webm')+number('4287',2)+number('4285',2))
info=element('1549A966',number('2AD7B1',1000000)+element('4489',struct.pack('>d',6000))+text('4D80','YC Prototype')+text('5741','YC Prototype'))
video=element('E0',number('B0',640)+number('BA',360))
track=element('AE',number('D7',1)+number('73C5',1)+number('83',1)+text('86','V_VP8')+number('23E383',200000000)+video)
tracks=element('1654AE6B',track)
cluster=element('1F43B675',number('E7',0)+b''.join(frames))
out.write_bytes(header+element('18538067',info+tracks+cluster))
print(f'{out.name}: {out.stat().st_size} bytes; 6 sec, silent VP8 WebM')
