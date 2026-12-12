import {
  BufferAttribute, BufferGeometry, IcosahedronGeometry, Mesh, MeshBasicMaterial, OrthographicCamera, Points,
  Scene, ShaderMaterial, SphereGeometry, TorusGeometry, TorusKnotGeometry, Vector3, WebGLRenderer,
} from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {MeshSurfaceSampler} from 'three/examples/jsm/math/MeshSurfaceSampler.js';
import type {StageShape} from './AppleAsciiCard';

const colors = {
  knot: ['#122d99', '#145bff', '#009fe5'],
  gyro: ['#43189f', '#763cff', '#db54ae'],
  cube: ['#005451', '#009686', '#008ed5'],
  crystal: ['#a50950', '#e83360', '#f58a30'],
};

function sampleShape(shape: StageShape, count: number) {
  const coords = new Float32Array(count * 3);
  const point = new Vector3();
  const mesh = new Mesh(new BufferGeometry(), new MeshBasicMaterial());
  let cursor = 0;
  // Sample by surface area so small triangles do not clump at poles or corners.
  function scatter(geometry: BufferGeometry, fraction: number) {
    mesh.geometry = geometry;
    const sampler = new MeshSurfaceSampler(mesh).build();
    const end = fraction === 1 ? count : cursor + Math.round(count * fraction);
    for (; cursor < end; cursor++) {
      sampler.sample(point);
      const halo = Math.random() < .065 ? .13 : .008;
      point.x += (Math.random() - .5) * halo * 2;
      point.y += (Math.random() - .5) * halo * 2;
      point.z += (Math.random() - .5) * halo * 2;
      point.toArray(coords, cursor * 3);
    }
    geometry.dispose();
  }
  function orbit(r: number, tube: number, tilt: number, roll: number, angle: number, fraction: number) {
    const bead = new Vector3(r*Math.cos(angle), r*Math.sin(angle), 0)
      .applyAxisAngle(new Vector3(1,0,0), tilt).applyAxisAngle(new Vector3(0,0,1), roll);
    scatter(new SphereGeometry(tube+.126, 24, 16).translate(bead.x, bead.y, bead.z), .045);
    scatter(new TorusGeometry(r, tube, 16, 96).rotateX(tilt).rotateZ(roll), fraction);
  }
  if (shape === 'knot') {
    scatter(new TorusKnotGeometry(.88, .315, 240, 32, 2, 3).rotateZ(Math.PI/2).translate(0,-.1,0), 1);
  } else if (shape === 'gyro') {
    scatter(new SphereGeometry(.63, 48, 32), .32);
    orbit(1.04, .115, 1.08, -.92, 3.7, .27);
    orbit(1.45, .095, -1.17, .42, .3, 1);
  } else if (shape === 'cube') {
    for (const x of [-.57,.57]) for (const y of [-.57,.57]) for (const z of [-.57,.57]) {
      scatter(new RoundedBoxGeometry(1.03,1.03,1.03,4,.19).translate(x,y,z)
        .rotateY(-.62).rotateX(.49).rotateZ(-.12), .125);
    }
  } else {
    scatter(new IcosahedronGeometry(1).scale(1.02,1.5,1.02).rotateZ(-.33).rotateY(.27).rotateX(.15), .73);
    orbit(1.54, .052, -1.21, .36, 3.25, 1);
  }
  mesh.material.dispose();
  return coords;
}

const rgb = (hex: string) => new Vector3(...[1,3,5].map(i => parseInt(hex.slice(i,i+2),16)/255));

export function mountSculpture(canvas: HTMLCanvasElement, shape: StageShape) {
  const gl = canvas.getContext('webgl2', {alpha: true, antialias: false});
  const renderer = gl ? new WebGLRenderer({canvas, context: gl, alpha: true}) : null;
  const ctx = gl ? null : canvas.getContext('2d');
  const count = gl ? 11200 : 4400;
  const scene = new Scene();
  const camera = new OrthographicCamera(-2,2,2,-2,.1,30);
  camera.position.z = 7;
  const cache = new Map<StageShape, Float32Array>();
  function getShape(id: StageShape) {
    if (!cache.has(id)) cache.set(id, sampleShape(id, count));
    return cache.get(id)!;
  }
  let target = getShape(shape);
  const position = new BufferAttribute(target.slice(), 3);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', position);
  const uniforms = {
    palette: {value: colors[shape].map(rgb)}, size: {value: 1}, time: {value: 0},
  };
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms,
    vertexShader: `
      uniform float time, size;
      uniform vec3 palette[3];
      varying vec4 tint;
      void main() {
        float seed = fract(float(gl_VertexID) * .618034);
        vec3 p = position;
        float phase = 5.*p.y + 2.*p.x + time*1.55;
        p += .014 * sin(p.yzx*5. + time + seed*2.);
        vec4 view = modelViewMatrix * vec4(p, 1.);
        float depth = smoothstep(-1.3, 1.3, view.z + 7.);
        float sparkle = pow(max(0.,sin(phase + seed*6.28)), 8.);
        vec3 ink = mix(palette[0],palette[1],depth);
        ink = mix(ink,palette[2],.36+.32*sin(phase*.5)+.25*sparkle);
        tint = vec4(ink,.26+.62*depth+.12*sparkle);
        gl_Position = projectionMatrix * view;
        gl_PointSize = max(1.8, size*(.68+.42*depth+.43*seed+.24*sparkle));
      }
    `,
    fragmentShader: `
      varying vec4 tint;
      void main() {
        float d = length(gl_PointCoord - .5);
        gl_FragColor = vec4(tint.rgb, tint.a * (1. - smoothstep(.26,.5,d)));
      }
    `,
  });
  const cloud = new Points(geometry, material);
  scene.add(cloud);
  let time = 0, previous = 0, frame = 0, x = 0, y = 0, aimX = 0, aimY = 0;
  let running = false, progress = 1;
  const start = new Float32Array(count*3);
  const drift = Float32Array.from(start, () => (Math.random()-.5)*.85);
  const startColors = uniforms.palette.value.map(c => c.clone());
  let endColors = colors[shape].map(rgb);

  function morph(t: number) {
    const mix = t*t*(3-2*t);
    const spread = Math.sin(Math.PI*mix);
    for (let i = 0; i < target.length; i++) {
      position.array[i] = start[i]*(1-mix) + target[i]*mix + drift[i]*spread;
    }
    position.needsUpdate = true;
    uniforms.palette.value.forEach((c,i) => c.lerpVectors(startColors[i],endColors[i],mix));
  }
  function draw() {
    cloud.rotation.set(.24*Math.sin(time*.71)+y, .49*Math.sin(time*.52)+x, .14*Math.sin(time*.43));
    cloud.position.y = .048*Math.sin(time*.95);
    uniforms.time.value = time;
    if (renderer) renderer.render(scene, camera);
    // Keep the same point cloud on devices without WebGL2.
    if (ctx) {
      const unit = canvas.width/4;
      const p = new Vector3();
      ctx.clearRect(0,0,canvas.width,canvas.height);
      for (let k=0; k<3; k++) {
        ctx.fillStyle = colors[shape][k];
        for (let i=k; i<count; i+=3) {
          p.fromBufferAttribute(position,i).applyQuaternion(cloud.quaternion).add(cloud.position);
          ctx.globalAlpha = Math.max(.2, Math.min(.95,.58+p.z*.3));
          const size = unit*(.022+p.z*.005);
          ctx.fillRect((2+p.x)*unit,(2-p.y)*unit,size,size);
        }
      }
    }
  }
  function tick(now: number) {
    const dt = previous ? Math.min((now-previous)/1000, .05) : 0;
    previous = now;
    time += dt;
    const blend = 1-Math.exp(-7*dt);
    x += (aimX-x)*blend;
    y += (aimY-y)*blend;
    if (progress < 1) morph(progress = Math.min(1, progress + dt/.85));
    draw();
    frame = requestAnimationFrame(tick);
  }
  function resize() {
    const width = Math.min(1440, Math.round(canvas.clientWidth * Math.min(2, Math.max(1.5, window.devicePixelRatio))));
    if (!width) return;
    if (renderer) renderer.setSize(width,width,false);
    else canvas.width = canvas.height = width;
    uniforms.size.value = width*.0058;
    draw();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  return {
    switchTo(next: StageShape, animate: boolean) {
      if (shape === next) return;
      start.set(position.array);
      startColors.forEach((c,i) => c.copy(uniforms.palette.value[i]));
      shape = next;
      target = getShape(next);
      endColors = colors[next].map(rgb);
      progress = animate ? 0 : 1;
      if (!animate) { morph(1); draw(); }
    },
    point(dx: number, dy: number) { aimX = dx*.48; aimY = dy*.38; },
    play(active: boolean) {
      if (running === active) return;
      running = active;
      previous = 0;
      if (running) frame = requestAnimationFrame(tick);
      else {
        cancelAnimationFrame(frame);
        if (progress < 1) { progress = 1; morph(1); draw(); }
      }
    },
    destroy() {
      observer.disconnect();
      cancelAnimationFrame(frame);
      geometry.dispose();
      material.dispose();
      renderer?.dispose();
    },
  };
}
