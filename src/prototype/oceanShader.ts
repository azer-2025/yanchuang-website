// Original lightweight ray-marched height field. No copied stock film or UI recording.
export const oceanVertex=`attribute vec2 position;void main(){gl_Position=vec4(position,0.,1.);}`;
export const oceanFragment=`
precision highp float;
uniform vec2 resolution;
uniform float time;
uniform float progress;
uniform sampler2D skyPlate;
uniform float textureReady;
uniform sampler2D underwaterPlate;
uniform float underwaterReady;
const vec3 sunDir=vec3(.472,.055,-.880);
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float wave(vec2 p){
 // Two crossing swells keep the horizon and the advancing crest irregular.
 float swell=dot(p,vec2(-.16,.73))-time*.68;
 float crossing=dot(p,vec2(.48,.41))-time*.47;
 float h=.40*(sin(swell)+.19*sin(2.*swell-.6))+.11*sin(crossing);
 float amp=.086,f=1.16;
 vec2 d=vec2(.93,.37);
 for(int i=0;i<4;i++){
  float phase=dot(d,p)*f+time*(.73+float(i)*.13);
  h+=amp*sin(phase);
  d=mat2(.63,-.78,.78,.63)*d;
  f*=1.73;
  amp*=.48;
 }
 return h;
}
vec3 normalAt(vec2 p,float dist){
 float e=.015+dist*.00075;
 float h=wave(p);
 vec2 slope=vec2(wave(p+vec2(e,0.)),wave(p+vec2(0.,e)))-h;
 slope/=e;
 // Micro-ripples affect reflections only. Filter them out toward the horizon.
 vec2 rippleA=vec2(5.1,14.);
 vec2 rippleB=vec2(-12.,7.5);
 vec2 detail=.0034*cos(dot(p,rippleA)-time*2.5)*rippleA
  +.0020*cos(dot(p,rippleB)+time*1.7)*rippleB;
 slope+=detail*(1.-smoothstep(12.,55.,dist));
 return normalize(vec3(-slope.x,1.,-slope.y));
}
vec3 sky(vec3 r){float elevation=clamp(r.y,0.,1.);vec3 c=mix(vec3(.88,.76,.61),vec3(.34,.57,.77),pow(elevation,.38));float clouds=noise(r.xz*6./max(.15,r.y+.35));c=mix(c,vec3(.91,.88,.79),smoothstep(.47,.82,clouds)*.35);if(textureReady>.5){vec2 uv=vec2(.5+r.x/max(.22,-r.z)/1.8,.717-r.y/max(.22,-r.z)/.9);float plateBlend=smoothstep(-.04,.07,uv.y);uv=clamp(uv,vec2(.002),vec2(.998,.717));vec3 plate=texture2D(skyPlate,vec2(uv.x,1.-uv.y)).rgb;c=mix(c,plate,plateBlend);}float s=max(0.,dot(normalize(r),sunDir));c+=vec3(1.,.69,.31)*pow(s,450.)*.28;return c;}
vec3 oceanSurface(vec2 screen,vec3 rd,vec3 p,float distance){
 vec3 normal=normalAt(p.xz,distance);
 vec3 reflected=reflect(rd,normal);
 vec3 aboveHorizon=normalize(vec3(reflected.x,abs(reflected.y),reflected.z));
 float facing=clamp(dot(-rd,normal),0.,1.);
 float fresnel=.025+.975*pow(1.-facing,5.);
 vec3 reflection=mix(vec3(.11,.23,.30),sky(aboveHorizon),smoothstep(-.20,.08,reflected.y));
 vec3 water=vec3(.026,.099,.146);
 vec3 color=mix(water,reflection,clamp(fresnel,.08,.76));

 // Warp the original water artwork over the live height field so fine
 // reflection and trough detail follows the same waves as the silhouette.
 if(textureReady>.5){
  float approach=smoothstep(.12,.57,progress);
  float line=.34+.14*approach;
  float row=clamp(1.-screen.y/line,0.,1.);
  float nearWater=1.-exp(-9./(distance+2.8));
  float detailDepth=mix(row,nearWater,.09+.13*approach);
  vec2 plateUV=vec2(.5+rd.x/max(.12,-rd.z)/1.8,mix(.725,.991,detailDepth));
  // Keep the detail scale stable on steep crests and move it with the wave.
  plateUV+=vec2(normal.x*.014,normal.z*.012)*nearWater;
  plateUV.x+=sin(screen.y*11.-time*.71)*.006*nearWater;
  plateUV.y+=sin(screen.x*16.+screen.y*22.+time*1.27)*.008*nearWater;
  plateUV=clamp(plateUV,vec2(.005,.724),vec2(.995,.995));
  vec3 plate=texture2D(skyPlate,vec2(plateUV.x,1.-plateUV.y)).rgb;
  color=mix(color,plate,.87-.13*approach);
 }

 float alignment=max(0.,dot(reflected,sunDir));
 float glint=.80*pow(alignment,144.)+.15*pow(alignment,36.);
 color+=vec3(1.,.80,.51)*glint*(1.-color);
 float crest=smoothstep(.40,.64,p.y)*(1.-smoothstep(.45,.90,normal.y));
 float foam=smoothstep(.48,.77,noise(p.xz*16.+time*.36));
 color=mix(color,vec3(.72,.83,.86),crest*foam*.36);

 vec3 horizon=mix(vec3(.13,.25,.33),sky(normalize(vec3(rd.x,0.,rd.z))),.30);
 return mix(color,horizon,.58*smoothstep(32.,180.,distance));
}
vec3 depthColor(vec3 ro,vec3 rd){
 float depth=max(.01,-ro.y);
 vec3 deep=mix(vec3(.008,.13,.23),vec3(.015,.31,.40),clamp(rd.y*.7+.3,0.,1.));
 float shafts=pow(max(0.,sin((rd.x*.9+rd.z*.3)*25.+time*.13+noise(rd.xz*10.)*1.4)),10.);
 float fan=pow(max(0.,dot(rd,normalize(vec3(.4,.65,-1.)))),5.);
 deep+=vec3(.19,.42,.43)*shafts*fan*.22*exp(-depth*.1);
 if(underwaterReady>.5){
  vec2 uv=clamp(vec2(.5+rd.x*.67,.54+rd.y*.72)+ro.xz*.004,vec2(.01),vec2(.99));
  vec2 shimmer=vec2(noise(uv*14.+time*.25),noise(uv*13.-time*.19))*.008;
  vec3 plate=texture2D(underwaterPlate,uv+shimmer).rgb;
  deep=mix(deep,plate,mix(.44,.78,smoothstep(.15,1.7,depth)));
 }
 return deep;
}
void main(){
 vec2 uv=gl_FragCoord.xy/resolution;
 // Advance into the swell before descending; pitch opens toward the ceiling below.
 float approach=smoothstep(.03,.52,progress);
 float descend=smoothstep(.35,.78,progress);
 float settle=smoothstep(.72,.94,progress);
 float cameraY=1.41-.61*approach-2.7*descend;
 vec3 camera=vec3(.24*sin(approach*2.),cameraY,1.5-8.*approach-3.*descend);
 float pitch=-.035*approach+.23*descend+.04*settle;
 vec3 rd=normalize(vec3((uv.x-.5)*(resolution.x/resolution.y)*.9,(uv.y-.34)*.9,-1.));
 rd.yz=mat2(cos(pitch),sin(pitch),-sin(pitch),cos(pitch))*rd.yz;
 // A small near plane intersects the actual height field. Individual rays enter
 // water progressively, producing a curved moving boundary instead of a global cut.
 vec3 ro=camera+rd*.28;
 float lensDepth=wave(ro.xz)-ro.y;
 bool below=lensDepth>0.;
 float t=0.,last=-lensDepth,oldT=0.;bool hit=abs(last)<.003;
 // A slope-bounded march keeps the same moving surface during the lens crossing.
 // Rays heading away from the water envelope cannot intersect it.
 if(!hit&&(rd.y<0.||ro.y<.80)&&(rd.y>0.||ro.y>-.80)){
  float stride=1./(1.12+abs(rd.y));
  t=clamp(abs(last)*stride,.003,5.);
  for(int i=0;i<64;i++){
   vec3 p=ro+rd*t;
   float f=p.y-wave(p.xz);
   if(f*last<0.||abs(f)<.003+.0009*min(t,16.)){
    float a=oldT,b=t;
    for(int j=0;j<5;j++){
     float m=(a+b)*.5;
     vec3 midpoint=ro+rd*m;
     float mf=midpoint.y-wave(midpoint.xz);
     if(mf*last>0.)a=m;else b=m;
    }
    t=(a+b)*.5;
    hit=true;
    break;
   }
   last=f;
   oldT=t;
   t+=clamp(abs(f)*stride,.003,5.);
   if(t>160.)break;
  }
 }
 if(!below&&!hit&&rd.y<0.){hit=true;t=ro.y>0.?min(300.,-ro.y/rd.y):160.;}
 vec3 c;
 if(!below){
  c=hit?oceanSurface(uv,rd,ro+rd*t,t):sky(rd);
 }else{
  c=depthColor(ro,rd);
  if(hit){vec3 p=ro+rd*t;vec3 n=-normalAt(p.xz,t);vec3 refr=refract(rd,n,1.333);
   // Soften total internal reflection near the critical angle.
   float through=smoothstep(.66,.80,dot(-rd,n));
   vec3 refracted=normalize(refr+vec3(0.,.0001,0.));
   vec3 surface=mix(c,sky(refracted),through*.72);
   float glint=pow(max(0.,dot(refracted,sunDir)),42.);
   surface+=vec3(1.,.8,.4)*glint*.18*through;
   vec3 absorption=exp(-vec3(.16,.053,.037)*t);
   float clarity=1.-smoothstep(8.,32.,t);
   c=mix(c,surface,absorption*.55*clarity);
   c+=vec3(.015,.09,.1)*noise(p.xz*8.+time*.2)*clarity;
  }
 }
 // Thin optical boundary softens the contact without a full-screen dissolve.
 float wet=1.-smoothstep(.003,.022,abs(lensDepth));
 float ripple=noise(vec2(uv.x*46.,time*.45));
 vec3 meniscus=mix(vec3(.06,.23,.30),vec3(.46,.58,.55),ripple*.68);
 c=mix(c,meniscus,wet*.68);
 c=pow(max(c,vec3(0.)),vec3(.95));
 float vignette=1.-.14*pow(length((uv-.5)*vec2(.7,1.)),2.);c*=vignette;
 gl_FragColor=vec4(c,1.);
}`;



