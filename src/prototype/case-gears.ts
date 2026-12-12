import {
  TorusGeometry, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Group, HemisphereLight, Mesh,
  MeshStandardMaterial, OrthographicCamera, Path, PMREMGenerator, Scene, Shape, WebGLRenderer,
} from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';

const tau = Math.PI*2;
function gearBlank(teeth:number) {
  const path = new Shape();
  const radius = teeth/24;
  const tooth = [[-.5,-.084],[-.32,-.084],[-.27,-.065],[-.165,.07],[-.13,.079],[.13,.079],[.165,.07],[.27,-.065],[.32,-.084]];
  for (let i=0;i<teeth;i++) for (const [offset,dr] of tooth) {
    const a = (i+offset)*tau/teeth;
    const x=(radius+(teeth===54?-dr:dr))*Math.cos(a), y=(radius+(teeth===54?-dr:dr))*Math.sin(a);
    if(!i && offset===-.5) path.moveTo(x,y);
    else path.lineTo(x,y);
  }
  path.closePath();
  const hole = (x:number,y:number,r:number)=> {
    const h = new Path();
    h.absarc(x,y,r,0,tau,true);
    path.holes.push(h);
  };
  if(teeth===54){
    const outer=new Shape();
    outer.absarc(0,0,2.6,0,tau,false);
    outer.holes.push(path);
    return new ExtrudeGeometry(outer,{depth:.64,bevelThickness:.012,bevelSize:.008,bevelSegments:2,curveSegments:64}).translate(0,0,-.32);
  }
  hole(0,0,.18);
  return new ExtrudeGeometry(path,{depth:.42,bevelThickness:.015,bevelSize:.009,bevelSegments:2,curveSegments:32}).translate(0,0,-.21);
}

export function mountGears(canvas:HTMLCanvasElement) {
  const renderer=new WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));
  const scene=new Scene(), camera=new OrthographicCamera(-3,3,2,-2,.1,50);
  camera.position.z=10;
  const studio=new RoomEnvironment();
  const pmrem=new PMREMGenerator(renderer);
  const env=pmrem.fromScene(studio,.04);
  scene.environment=env.texture;
  pmrem.dispose();
  studio.dispose();
  const key=new DirectionalLight(0xffffff,2.4);
  key.position.set(3,6,5);
  scene.add(key,new HemisphereLight(0xeaf5ff,0x688dd2,1.5));
  const steel=new MeshStandardMaterial({color:0xd5e5ff,metalness:.86,roughness:.25});
  const blue=new MeshStandardMaterial({color:0x1559ed,metalness:.62,roughness:.24});
  const dark=new MeshStandardMaterial({color:0x263955,metalness:.78,roughness:.28});
  const assembly=new Group();
  scene.add(assembly);
  function group(parent:Group,x=0,y=0,z=0){
    const g=new Group();
    g.position.set(x,y,z);
    parent.add(g);
    return g;
  }
  function disc(parent:Group,r:number,h:number,z:number,m=steel,n=96){
    const obj=new Mesh(new CylinderGeometry(r,r,h,n).rotateX(Math.PI/2),m);
    obj.position.z=z;
    parent.add(obj);
    return obj;
  }
  function rim(parent:Group,r:number,t:number,z:number,m=steel){
    const obj=new Mesh(new TorusGeometry(r,t,10,96),m);
    obj.position.z=z;
    parent.add(obj);
  }
  function radial(parent:Group,count:number,r:number,build:(g:Group)=>void){
    return Array.from({length:count},(_,i)=>{
      const angle=i*tau/count;
      const g=group(parent,r*Math.cos(angle),r*Math.sin(angle));
      build(g);
      return g;
    });
  }
  const rear=group(assembly),ring=group(assembly),carrier=group(assembly),sun=group(assembly);
  disc(rear,2.39,1.25,-1.09,blue);
  disc(rear,2.23,.16,-1.78,dark);
  disc(rear,1.72,.12,-1.91);
  disc(rear,.52,.68,-2.25);
  for(let i=0;i<6;i++){
    disc(rear,2.48,.105,-.65-i*.18,blue);
    rim(rear,2.456,.025,-.6-i*.18,blue);
  }
  disc(rear,2.6,.14,-.4,dark);
  disc(rear,2.15,.08,-.31,dark);
  ring.add(new Mesh(gearBlank(54),steel));
  rim(ring,2.588,.018,.308);
  rim(ring,2.38,.012,.331,dark);
  radial(ring,16,2.485,g=>{
    disc(g,.081,.022,.337,dark);
    rim(g,.063,.012,.351);
    disc(g,.043,.012,.35,dark,6);
  });
  const blank=gearBlank(18);
  sun.add(new Mesh(blank,blue));
  disc(sun,.34,.54,0,blue);
  disc(sun,.17,1.1,-.16);
  const orbit=group(assembly);
  const planets=radial(orbit,3,1.5,g=>{
    g.add(new Mesh(blank,steel));
    disc(g,.54,.45,0,dark);
    disc(g,.505,.46,0,blue);
    rim(g,.465,.018,.232,blue);
    rim(g,.33,.037,.24);
    disc(g,.29,.51,0,dark);
    disc(g,.19,.78,.06);
  });
  // Three radial webs link the planet pins to the low-speed shaft.
  for(let i=0;i<3;i++){
    const arm=group(carrier);
    arm.rotation.z=tau*i/3;
    const web=new Shape();
    web.moveTo(0,-.4); web.lineTo(1.5,-.24);
    web.absarc(1.5,0,.24,-Math.PI/2,Math.PI/2,false);
    web.lineTo(0,.4); web.closePath();
    arm.add(new Mesh(new ExtrudeGeometry(web,{depth:.13,bevelSize:.035,bevelThickness:.035,bevelSegments:4}),blue));
    const pin=group(arm,1.5);
    disc(pin,.178,.205,.085);
    disc(pin,.108,.035,.194,dark,6);
  }
  disc(carrier,.61,.28,.08,blue);
  rim(carrier,.57,.036,.215,blue);
  disc(carrier,.51,.13,.25,dark);
  rim(carrier,.46,.048,.32);
  rim(carrier,.319,.031,.32);
  radial(carrier,19,.382,g=>disc(g,.053,.06,.329));
  disc(carrier,.284,1.05,.78);
  disc(carrier,.195,.012,1.309,dark);
  rim(carrier,.246,.016,1.3);
  let rpm=60,spin=0,spread=0,goal=0,tilt=-.39,turn=-.82;
  let frame=0,last=0,playing=false;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  function draw(){
    assembly.rotation.set(tilt,turn,0,'YXZ');
    assembly.scale.setScalar(1-.16*spread);
    rear.position.z=.23-spread*1.32;
    ring.position.z=.23-spread*.6;
    orbit.position.z=sun.position.z=.23+spread*.65;
    carrier.position.z=.65+spread*1.96;
    // Fixed 54-tooth ring, 18-tooth sun. Carrier speed = input / 4.
    sun.rotation.z=spin;
    orbit.rotation.z=carrier.rotation.z=spin/4;
    planets.forEach(p=>p.rotation.z=Math.PI/18-3*spin/4);
    renderer.render(scene,camera);
  }
  function tick(now:number){
    const dt=last ? Math.min(.05,(now-last)/1000):0;
    last=now;
    frame=0;
    if(playing) spin+=dt*tau*rpm/60;
    spread+=(goal-spread)*(motion.matches?1:1-Math.exp(-9*dt));
    if(Math.abs(goal-spread)<.001) spread=goal;
    draw();
    if((playing && rpm) || spread!==goal) frame=requestAnimationFrame(tick);
    else last=0;
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w || !h) return;
    const size=Math.max(3.16,3.85*h/w);
    camera.top=size; camera.bottom=-size;
    camera.left=-size*w/h; camera.right=-camera.left;
    camera.updateProjectionMatrix();
    renderer.setSize(w,h,false);
    draw();
  }
  const observer=new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  let pointerX=0,pointerY=0;
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    pointerX=e.clientX; pointerY=e.clientY;
  };
  canvas.onpointermove=e=>{
    if(!canvas.hasPointerCapture(e.pointerId)) return;
    turn+=(e.clientX-pointerX)*.01;
    tilt=Math.max(-1.35,Math.min(1.35,tilt+(e.clientY-pointerY)*.01));
    pointerX=e.clientX; pointerY=e.clientY;
    draw();
  };
  return {
    update(run:boolean,speed:number,split:boolean){
      playing=run; rpm=speed; goal=split?1:0;
      if(!frame) frame=requestAnimationFrame(tick);
    },
    reset(){ tilt=-.39; turn=-.82; draw(); },
    dispose(){
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.onpointerdown=canvas.onpointermove=null;
      assembly.traverse(obj=>{if(obj instanceof Mesh) obj.geometry.dispose();});
      [steel,blue,dark,env,renderer].forEach(resource=>resource.dispose());
    },
  };
}
