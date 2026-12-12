import {MAX_TEARS, paperTearFragment, paperTearVertex} from './paper-tear-shader';

const art = ['blueprint', 'drive-assembly', 'caliper'];

function loadArtwork(name: string) {
  const image = new Image();
  image.src = `/media/mechanical-tear/${name}.webp`;
  return image.decode().then(() => image);
}

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Could not allocate the paper tear shader.');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;

  const details = gl.getShaderInfoLog(shader);
  gl.deleteShader(shader);
  throw new Error(details || 'Could not compile the paper tear shader.');
}

function createScene(gl: WebGLRenderingContext, images: HTMLImageElement[]) {
  const program = gl.createProgram();
  const quad = gl.createBuffer();
  const shaders: WebGLShader[] = [];
  const textures: WebGLTexture[] = [];

  function dispose() {
    shaders.forEach(shader => gl.deleteShader(shader));
    textures.forEach(texture => gl.deleteTexture(texture));
    gl.deleteBuffer(quad);
    gl.deleteProgram(program);
  }

  try {
    if (!program || !quad) throw new Error('Could not allocate the paper tear canvas.');
    shaders.push(compile(gl, gl.VERTEX_SHADER, paperTearVertex));
    shaders.push(compile(gl, gl.FRAGMENT_SHADER, paperTearFragment));
    shaders.forEach(shader => gl.attachShader(program, shader));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || 'Could not link the paper tear shader.');
    }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'aPosition');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    ['uPaper', 'uAssembly', 'uCaliper'].forEach((name, index) => {
      const texture = gl.createTexture();
      if (!texture) throw new Error('Could not allocate the paper tear texture.');
      textures.push(texture);
      gl.activeTexture(gl.TEXTURE0 + index);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, images[index]);
      gl.uniform1i(gl.getUniformLocation(program, name), index);
    });

    return {
      dispose,
      aspect: gl.getUniformLocation(program, 'uAspect'),
      time: gl.getUniformLocation(program, 'uTime'),
      still: gl.getUniformLocation(program, 'uStill'),
      opening: gl.getUniformLocation(program, 'uOpen'),
      cursor: gl.getUniformLocation(program, 'uCursor'),
      tears: gl.getUniformLocation(program, 'uTears[0]'),
    };
  } catch (error) {
    dispose();
    throw error;
  }
}

export function mountMechanicalTear(canvas: HTMLCanvasElement, surface: HTMLButtonElement, setReady: (ready: boolean) => void) {
  const gl = canvas.getContext('webgl', {alpha: false, antialias: false, powerPreference: 'low-power'});
  if (!gl) return;
  const tearData = new Float32Array(MAX_TEARS * 4);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const events = new AbortController();
  const options = {signal: events.signal};
  const startTime = performance.now();
  const seconds = (now = performance.now()) => (now - startTime) / 1000;
  let scene: ReturnType<typeof createScene> | undefined;
  let artwork: HTMLImageElement[] | undefined;
  let visible = false;
  let painted = false;
  let openingStart: number | undefined;
  let frame = 0;
  let tearIndex = 0;
  let x = 0, y = 0, lastX = 0, lastY = 0;
  let cursorInside = false;
  let touchId: number | null = null;

  function addTear(radius: number) {
    if (motion.matches) tearData.fill(0);
    tearData.set([x, y, seconds(), radius], tearIndex * 4);
    tearIndex = (tearIndex + 1) % MAX_TEARS;
    lastX = x;
    lastY = y;
    surface.dataset.interacted = '';
  }

  function render(now: number) {
    frame = 0;
    if (!gl || !scene || !visible || document.hidden) return;
    const time = seconds(now);
    openingStart ??= time;
    const progress = Math.min(1, Math.max(0, (time - openingStart - .35) / 1.5));
    const opening = motion.matches ? 1 : 1 - (1 - progress) ** 4 + .06 * Math.sin(Math.PI * progress) ** 2;
    gl.uniform1f(scene.aspect, canvas.width / canvas.height);
    gl.uniform1f(scene.time, time);
    gl.uniform1f(scene.still, Number(motion.matches));
    gl.uniform1f(scene.opening, opening);
    gl.uniform3f(scene.cursor, x, y, Number(cursorInside));
    gl.uniform4fv(scene.tears, tearData);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (!painted) { painted = true; setReady(true); }
    if (!motion.matches) requestFrame();
  }

  function requestFrame() {
    if (!frame && scene && visible && !document.hidden) frame = requestAnimationFrame(render);
  }

  function resize() {
    if (!gl) return;
    const scale = Math.min(devicePixelRatio || 1, 1.5);
    const width = Math.max(1, Math.round(surface.clientWidth * scale));
    const height = Math.max(1, Math.round(surface.clientHeight * scale));
    if (width !== canvas.width || height !== canvas.height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    requestFrame();
  }

  function syncVisibility() {
    if (visible && !document.hidden) {
      requestFrame();
    } else {
      cancelAnimationFrame(frame);
      frame = 0;
      cursorInside = false;
    }
  }

  function initScene() {
    if (!gl || !artwork || events.signal.aborted || gl.isContextLost()) return;
    try {
      scene = createScene(gl, artwork);
      resize();
    } catch {
      setReady(false);
    }
  }

  function locatePointer(event: PointerEvent) {
    const bounds = surface.getBoundingClientRect();
    x = (event.clientX - bounds.left - bounds.width / 2) / bounds.height;
    y = (event.clientY - bounds.top) / bounds.height - .5;
    cursorInside = true;
  }

  surface.addEventListener('pointermove', event => {
    if ((event.pointerType === 'touch' && event.pointerId !== touchId) || motion.matches) return;
    locatePointer(event);
    if (Math.hypot(x - lastX, y - lastY) >= .055) addTear(.099);
    surface.dataset.interacted = '';
    requestFrame();
  }, options);
  surface.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    if (event.pointerType === 'touch') touchId = event.pointerId;
    locatePointer(event);
    addTear(.17);
    requestFrame();
  }, options);
  surface.addEventListener('pointerleave', () => { cursorInside = false; }, options);
  for (const type of ['pointerup', 'pointercancel'] as const) {
    surface.addEventListener(type, event => {
      if (event.pointerId === touchId) {
        touchId = null;
        cursorInside = false;
      }
    }, options);
  }
  surface.addEventListener('click', event => {
    if (event.detail !== 0) return;
    x = -.23;
    y = -.19;
    addTear(.17);
    requestFrame();
  }, options);

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    cancelAnimationFrame(frame);
    frame = 0;
    scene = undefined;
    painted = false;
    setReady(false);
  }, options);
  canvas.addEventListener('webglcontextrestored', initScene, options);
  document.addEventListener('visibilitychange', syncVisibility, options);
  motion.addEventListener('change', () => {
    tearData.fill(0);
    requestFrame();
  }, options);
  const sizeObserver = new ResizeObserver(resize);
  sizeObserver.observe(surface);
  const visibilityObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncVisibility();
  });
  visibilityObserver.observe(surface);
  void Promise.all(art.map(loadArtwork)).then(images => {
    artwork = images;
    initScene();
  }, () => {});

  return () => {
    events.abort();
    sizeObserver.disconnect();
    visibilityObserver.disconnect();
    cancelAnimationFrame(frame);
    scene?.dispose();
  };
}
