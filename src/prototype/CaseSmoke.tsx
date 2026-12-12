import {useEffect, useRef} from 'react';
import {smokeDisplay, smokeTrail, smokeVertex} from './case-smoke-shader';
import {oceanMedia} from './oceanMedia';

export const CASE_SMOKE_IMAGE = oceanMedia.underwaterPoster;

type Vector = [number, number];

function linkProgram(gl: WebGLRenderingContext, fragment: string) {
  const program = gl.createProgram();
  if (!program) throw new Error('Unable to create the smoke program');
  const sources: [number, string][] = [[gl.VERTEX_SHADER, smokeVertex], [gl.FRAGMENT_SHADER, fragment]];
  try {
    for (const [type, source] of sources) {
      const shader = gl.createShader(type);
      if (!shader) throw new Error('Unable to create the smoke shader');
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        throw new Error('Unable to compile the smoke shader');
      }
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.bindAttribLocation(program, 0, 'position');
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Unable to link the smoke shader');
    return program;
  } catch (error) {
    gl.deleteProgram(program);
    throw error;
  }
}

function createSmokeRenderer(gl: WebGLRenderingContext) {
  const textures: WebGLTexture[] = [];
  const targets: WebGLFramebuffer[] = [];
  const programs: WebGLProgram[] = [];
  const triangle = gl.createBuffer();
  let ping = 0;
  let fieldWidth = 0;
  let fieldHeight = 0;
  let imageAspect = 16 / 9;
  let imageReady = 0;

  function texture() {
    const value = gl.createTexture();
    if (!value) throw new Error('Unable to allocate a smoke texture');
    textures.push(value);
    gl.bindTexture(gl.TEXTURE_2D, value);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return value;
  }

  function dispose() {
    targets.forEach(value => gl.deleteFramebuffer(value));
    textures.forEach(value => gl.deleteTexture(value));
    programs.forEach(value => gl.deleteProgram(value));
    gl.deleteBuffer(triangle);
  }

  try {
    if (!triangle) throw new Error('Unable to allocate the smoke triangle');
    gl.bindBuffer(gl.ARRAY_BUFFER, triangle);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);

    const simulation = linkProgram(gl, smokeTrail);
    programs.push(simulation);
    const display = linkProgram(gl, smokeDisplay);
    programs.push(display);
    const locate = (program: WebGLProgram, names: readonly string[]) =>
      Object.fromEntries(names.map(name => [name, gl.getUniformLocation(program, name)]));
    const trailUniforms = locate(simulation, ['field', 'pointer', 'impulse', 'aspect', 'tick']);
    const displayUniforms = locate(display, ['field', 'photo', 'time', 'aspect', 'imageAspect', 'imageReady']);
    gl.useProgram(simulation);
    gl.uniform1i(trailUniforms.field, 0);
    gl.useProgram(display);
    gl.uniform1i(displayUniforms.field, 0);
    gl.uniform1i(displayUniforms.photo, 1);

    gl.activeTexture(gl.TEXTURE1);
    const photo = texture();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([40, 20, 96, 255]));

    gl.activeTexture(gl.TEXTURE0);
    const fields = Array.from({length: 2}, () => {
      const value = texture();
      const target = gl.createFramebuffer();
      if (!target) throw new Error('Unable to allocate a smoke framebuffer');
      targets.push(target);
      return {value, target};
    });

    function resize(width: number, height: number) {
      const nextWidth = Math.max(1, Math.round(width / 4));
      const nextHeight = Math.max(1, Math.round(height / 4));
      if (nextWidth === fieldWidth && nextHeight === fieldHeight) return true;
      fieldWidth = nextWidth;
      fieldHeight = nextHeight;
      gl.activeTexture(gl.TEXTURE0);
      gl.viewport(0, 0, fieldWidth, fieldHeight);
      gl.clearColor(128 / 255, 128 / 255, 0, 1);
      for (const {value, target} of fields) {
        gl.bindTexture(gl.TEXTURE_2D, value);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, fieldWidth, fieldHeight, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, target);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, value, 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return false;
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return true;
    }

    function upload(image: HTMLImageElement) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, photo);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      if (gl.getError() !== gl.NO_ERROR) return;
      imageAspect = image.naturalWidth / image.naturalHeight;
      imageReady = 1;
    }

    function render(width: number, height: number, time: number, tick: number, pointer: Vector, impulse: Vector) {
      const next = 1 - ping;
      gl.useProgram(simulation);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fields[next].target);
      gl.viewport(0, 0, fieldWidth, fieldHeight);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, fields[ping].value);
      gl.uniform2f(trailUniforms.pointer, ...pointer);
      gl.uniform2f(trailUniforms.impulse, ...impulse);
      gl.uniform1f(trailUniforms.aspect, width / height);
      gl.uniform1f(trailUniforms.tick, tick);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.useProgram(display);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, width, height);
      gl.bindTexture(gl.TEXTURE_2D, fields[next].value);
      gl.uniform1f(displayUniforms.time, time);
      gl.uniform1f(displayUniforms.aspect, width / height);
      gl.uniform1f(displayUniforms.imageAspect, imageAspect);
      gl.uniform1f(displayUniforms.imageReady, imageReady);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      ping = next;
    }

    return {dispose, upload, resize, render};
  } catch (error) {
    dispose();
    throw error;
  }
}

export function CaseSmoke({active}: {active: boolean}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const activeRef = useRef(active);
  const refresh = useRef<() => void>(null);

  useEffect(() => {
    activeRef.current = active;
    refresh.current?.();
  }, [active]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const photo = new Image();
    photo.crossOrigin = 'anonymous';
    photo.decoding = 'async';
    let renderer: ReturnType<typeof createSmokeRenderer> | undefined;
    let frame = 0;
    let clock = 0;
    let previous = 0;
    let visible = true;
    let unavailable = false;
    let needsResize = true;
    let pointer: Vector = [0, 0];
    let delta: Vector = [0, 0];
    let previousPointer: Vector | undefined;

    const canAnimate = () => activeRef.current && visible && !document.hidden && !reduce.matches;
    function suspend() {
      cancelAnimationFrame(frame);
      frame = 0;
      previous = 0;
      previousPointer = undefined;
      delta = [0, 0];
    }

    function resizeCanvas() {
      const {clientWidth, clientHeight} = canvas!;
      if (!clientWidth || !clientHeight) return false;
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(1_650_000 / (clientWidth * clientHeight)));
      canvas!.width = Math.max(1, Math.round(clientWidth * ratio));
      canvas!.height = Math.max(1, Math.round(clientHeight * ratio));
      needsResize = false;
      return renderer?.resize(canvas!.width, canvas!.height);
    }

    function draw(now: number) {
      frame = 0;
      if (!canAnimate() || !renderer) return;
      if (needsResize && !resizeCanvas()) {
        canvas!.removeAttribute('data-smoke-ready');
        canvas!.style.visibility = 'hidden';
        return;
      }
      const dt = previous ? Math.min(50, now - previous) : 16.67;
      previous = now;
      clock += dt / 1000;
      const strength = Math.max(1, Math.hypot(...delta));
      renderer.render(canvas!.width, canvas!.height, clock, Math.max(.5, dt / 16.67), pointer, [delta[0] / strength, delta[1] / strength]);
      delta = [0, 0];
      if (!canvas!.hasAttribute('data-smoke-ready')) {
        canvas!.setAttribute('data-smoke-ready', '');
        canvas!.style.visibility = 'visible';
      }
      frame = requestAnimationFrame(draw);
    }

    function upload() {
      if (!renderer || !photo.naturalWidth) return;
      try {
        renderer.upload(photo);
      } catch {
        // The procedural smoke remains usable when the external texture cannot be uploaded.
      }
    }

    function schedule() {
      if (!canAnimate()) {
        suspend();
        return;
      }
      if (!renderer && !unavailable) {
        try {
          const gl = canvas!.getContext('webgl', {alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power'});
          if (!gl) throw new Error('WebGL is unavailable');
          renderer = createSmokeRenderer(gl);
          if (!photo.src) photo.src = CASE_SMOKE_IMAGE;
          else upload();
        } catch {
          unavailable = true;
        }
      }
      if (renderer && !frame) frame = requestAnimationFrame(draw);
    }

    function pointerMoved(event: PointerEvent) {
      if (!canAnimate()) return;
      const bounds = canvas!.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      pointer = [(event.clientX - bounds.left) / bounds.width, 1 - (event.clientY - bounds.top) / bounds.height];
      if (previousPointer) {
        delta[0] += (pointer[0] - previousPointer[0]) * 9;
        delta[1] += (pointer[1] - previousPointer[1]) * 9;
      }
      previousPointer = pointer;
    }

    function resized() {
      needsResize = true;
      schedule();
    }

    function lost(event: Event) {
      event.preventDefault();
      unavailable = true;
      suspend();
      renderer = undefined;
      canvas!.removeAttribute('data-smoke-ready');
      canvas!.style.visibility = 'hidden';
    }

    function restored() {
      unavailable = false;
      resized();
    }

    refresh.current = schedule;
    const observer = typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; schedule(); })
      : null;
    observer?.observe(canvas);
    const resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(resized) : null;
    resizeObserver?.observe(canvas);
    photo.onload = upload;
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', restored);
    window.addEventListener('pointermove', pointerMoved, {passive: true});
    window.addEventListener('resize', resized);
    document.addEventListener('visibilitychange', schedule);
    reduce.addEventListener('change', schedule);
    schedule();

    return () => {
      refresh.current = null;
      observer?.disconnect();
      resizeObserver?.disconnect();
      photo.onload = null;
      suspend();
      renderer?.dispose();
      canvas.removeAttribute('data-smoke-ready');
      canvas.style.visibility = 'hidden';
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restored);
      window.removeEventListener('pointermove', pointerMoved);
      window.removeEventListener('resize', resized);
      document.removeEventListener('visibilitychange', schedule);
      reduce.removeEventListener('change', schedule);
    };
  }, []);

  return <canvas ref={canvasRef} className="case-smoke-canvas" style={{position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', visibility: 'hidden'}} aria-hidden="true"/>;
}
