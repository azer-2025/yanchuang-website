export const smokeVertex = `
attribute vec2 position;
varying vec2 uv;
void main() {
  uv = position * .5 + .5;
  gl_Position = vec4(position, 0., 1.);
}
`;

export const smokeTrail = `
precision mediump float;
varying vec2 uv;
uniform sampler2D field;
uniform vec2 pointer;
uniform vec2 impulse;
uniform float aspect;
uniform float tick;
const float neutral = 128. / 255.;

vec2 readVelocity(vec2 encoded) {
  vec2 velocity = (encoded - neutral) * 2.;
  return sign(velocity) * max(abs(velocity) - .006, 0.);
}

void main() {
  vec2 previous = readVelocity(texture2D(field, uv).rg);
  vec4 sampleValue = texture2D(field, uv - previous * .012 * tick);
  vec2 flow = readVelocity(sampleValue.rg);
  flow *= pow(.972, tick);
  float density = max(sampleValue.b * pow(.967, tick) - .003 * tick, 0.);
  vec2 difference = (uv - pointer) * vec2(aspect, 1.);
  float charge = exp(-dot(difference, difference) / .0028);
  flow = clamp(flow + impulse * charge, -.96, .96);
  density = clamp(density + charge * min(1., length(impulse) * 6.) * .47, 0., 1.);
  gl_FragColor = vec4(flow * .5 + neutral, density, 1.);
}
`;

export const smokeDisplay = `
precision mediump float;
varying vec2 uv;
uniform sampler2D field;
uniform sampler2D photo;
uniform float time;
uniform float aspect;
uniform float imageAspect;
uniform float imageReady;

float hash(vec2 p) {
  vec3 f = fract(vec3(p.xyx) * .1031);
  f += dot(f, f.yzx + 19.19);
  return fract((f.x + f.y) * f.z);
}

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 w = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), w.x),
             mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), w.x), w.y);
}

float fbm(vec2 p) {
  float value = 0., weight = .5;
  for (int i = 0; i < 5; ++i) {
    value += noise(p) * weight;
    p = mat2(.8, -.6, .6, .8) * p * 2.05 + 1.74;
    weight *= .5;
  }
  return value;
}

void main() {
  vec4 trail = texture2D(field, uv);
  vec2 flow = (trail.rg - 128. / 255.) * 2.;
  flow = sign(flow) * max(abs(flow) - .006, 0.);
  float density = trail.b;
  vec2 p = uv * vec2(aspect, 1.) * 2.2;
  float n1 = fbm(p + time * vec2(.035, .02));
  float n2 = fbm(p * 1.6 + n1 * 1.7 - time * vec2(.045, -.01));
  vec2 warp = (vec2(n1, n2) - .5) * .057;
  vec2 cover = vec2(min(1., aspect / imageAspect), min(1., imageAspect / aspect));
  vec2 imageUV = (uv - .5) * cover / 1.08 + .5 + warp - flow * .11;
  float ca = length(flow) * .006 + density * .0025;
  vec3 color = vec3(texture2D(photo, imageUV + vec2(ca, 0.)).r,
                    texture2D(photo, imageUV).g,
                    texture2D(photo, imageUV - vec2(ca, 0.)).b);
  float clouds = fbm(p * .85 + warp * 22. - flow * 4. + time * vec2(-.06, .025));
  float mist = smoothstep(.42, .92, clouds);
  float wisp = smoothstep(.28, .68, clouds + n1 * .21);
  float rim = smoothstep(.86, .98, sin(9. * n2 + 4. * n1 + uv.y * 5.5)) * wisp;
  vec3 procedural = color * .58 + vec3(.06, .32, .48) * wisp * .58 + vec3(.18, .54, .70) * rim * .34;
  color = mix(procedural, color * vec3(.78, .92, 1.), imageReady);
  color += vec3(.24, .64, .82) * mist * .22;
  color += vec3(.46, .84, .94) * density * .42;
  float vignette = smoothstep(.35, 1.1, distance(uv, vec2(.62, .45)));
  gl_FragColor = vec4(color * mix(1., .76, vignette), 1.);
}
`;
