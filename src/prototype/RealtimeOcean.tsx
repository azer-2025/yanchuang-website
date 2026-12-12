import {useEffect,useRef} from 'react';
import {oceanFragment,oceanVertex} from './oceanShader';

const maxRenderPixels=2560*1440;
const maxPixelRatio=2;

export function RealtimeOcean({progress,paused,reduced,onReady,onFailure}:{progress:React.RefObject<number>;paused:boolean;reduced:boolean;onReady:()=>void;onFailure:()=>void}){
 const canvas=useRef<HTMLCanvasElement>(null),pauseRef=useRef(paused),reduceRef=useRef(reduced);pauseRef.current=paused;reduceRef.current=reduced;
 useEffect(()=>{const c=canvas.current;if(!c)return;const gl=c.getContext('webgl',{alpha:false,antialias:false,powerPreference:'high-performance'});if(!gl){onFailure();return;}let raf=0,disposed=false,clock=0,last=performance.now(),previousProgress=-1,cameraProgress=progress.current,visible=true,lastFrame=0,measuredFrames=0,measureStart=performance.now();
  const shaders:WebGLShader[]=[];const compile=(type:number,source:string)=>{const s=gl.createShader(type);if(!s)throw Error('shader');gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){gl.deleteShader(s);throw Error('shader compilation')}shaders.push(s);return s;};
  let program:WebGLProgram|null=null,buffer:WebGLBuffer|null=null,texture:WebGLTexture|null=null,underTexture:WebGLTexture|null=null;
  try{program=gl.createProgram();if(!program)throw Error('program');gl.attachShader(program,compile(gl.VERTEX_SHADER,oceanVertex));gl.attachShader(program,compile(gl.FRAGMENT_SHADER,oceanFragment));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('program link');gl.useProgram(program);buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);const position=gl.getAttribLocation(program,'position');gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
   const u={resolution:gl.getUniformLocation(program,'resolution'),time:gl.getUniformLocation(program,'time'),progress:gl.getUniformLocation(program,'progress'),textureReady:gl.getUniformLocation(program,'textureReady'),underwaterReady:gl.getUniformLocation(program,'underwaterReady')};texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,1,1,0,gl.RGB,gl.UNSIGNED_BYTE,new Uint8Array([100,150,190]));gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   const photo=new Image();photo.onload=()=>{if(disposed)return;gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,photo);gl.uniform1f(u.textureReady,1);previousProgress=-1;};photo.src='/media/ocean/surface-poster.webp';
   underTexture=gl.createTexture();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,underTexture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,1,1,0,gl.RGB,gl.UNSIGNED_BYTE,new Uint8Array([0,30,50]));gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.uniform1i(gl.getUniformLocation(program,'underwaterPlate'),1);gl.activeTexture(gl.TEXTURE0);
   const underPhoto=new Image();underPhoto.onload=()=>{if(disposed)return;gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,underTexture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,underPhoto);gl.uniform1f(u.underwaterReady,1);gl.activeTexture(gl.TEXTURE0);previousProgress=-1;};underPhoto.src='/media/ocean/underwater-poster.webp';
   const resize=()=>{
    const width=c.clientWidth,height=c.clientHeight;
    if(!width||!height)return;
    // Keep the water surface at display density up to the QHD pixel budget.
    const scale=Math.min(devicePixelRatio,maxPixelRatio,Math.sqrt(maxRenderPixels/(width*height)));
    c.width=Math.round(width*scale);
    c.height=Math.round(height*scale);
    gl.viewport(0,0,c.width,c.height);
    gl.uniform2f(u.resolution,c.width,c.height);
    previousProgress=-1;
   };
   resize();
   addEventListener('resize',resize);
   const observer=new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting??true;},{rootMargin:'50px'});observer.observe(c);
   let reportedReady=false;
   const render=(now:number)=>{if(disposed)return;raf=requestAnimationFrame(render);const dt=Math.max(0,(now-last)/1000);last=now;const rawProgress=progress.current;
    // Short, non-elastic settling removes wheel steps without driving wave time.
    cameraProgress+= (rawProgress-cameraProgress)*(1-Math.exp(-dt*24));
    if(Math.abs(rawProgress-cameraProgress)<.00015)cameraProgress=rawProgress;
    const p=reduceRef.current?(rawProgress<.48?0:1):cameraProgress;
    const animate=!pauseRef.current&&!reduceRef.current;
    if(!animate||!visible||document.hidden){measuredFrames=0;measureStart=now;}
    if(!visible||document.hidden||(!animate&&Math.abs(p-previousProgress)<.0001))return;
    if(animate)clock+=Math.min(.05,dt);
    if(now-lastFrame<32&&p===previousProgress)return;
    lastFrame=now;
    gl.uniform1f(u.time,clock);
    gl.uniform1f(u.progress,p);
    gl.drawArrays(gl.TRIANGLES,0,6);
    previousProgress=p;
    c.dataset.cameraProgress=p.toFixed(4);
    c.dataset.oceanTime=clock.toFixed(3);
    measuredFrames++;
    if(now-measureStart>2200){
     const fps=measuredFrames*1000/(now-measureStart);
     c.dataset.fps=fps.toFixed(1);
     measuredFrames=0;
     measureStart=now;
    }
    if(!reportedReady){reportedReady=true;onReady();}
    c.dataset.frames=String(Number(c.dataset.frames??0)+1);
   };raf=requestAnimationFrame(render);
   const lost=(e:Event)=>{e.preventDefault();cancelAnimationFrame(raf);onFailure()};c.addEventListener('webglcontextlost',lost);return()=>{disposed=true;cancelAnimationFrame(raf);observer.disconnect();removeEventListener('resize',resize);c.removeEventListener('webglcontextlost',lost);photo.onload=null;underPhoto.onload=null;gl.deleteTexture(texture);gl.deleteTexture(underTexture);gl.deleteBuffer(buffer);gl.deleteProgram(program);shaders.forEach(s=>gl.deleteShader(s));};
  }catch{gl.deleteTexture(texture);gl.deleteTexture(underTexture);gl.deleteBuffer(buffer);if(program)gl.deleteProgram(program);shaders.forEach(s=>gl.deleteShader(s));onFailure();}
 },[]);
 return <canvas className="dive-realtime" ref={canvas} aria-hidden="true"/>;
}



