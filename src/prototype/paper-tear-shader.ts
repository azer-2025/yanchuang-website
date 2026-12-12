export const MAX_TEARS = 18;

export const paperTearVertex = `
attribute vec2 aPosition;
varying vec2 vUv;

void main() {
  vUv = aPosition * vec2(0.5, -0.5) + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

export const paperTearFragment = `
precision highp float;

varying vec2 vUv;
uniform sampler2D uPaper;
uniform sampler2D uAssembly;
uniform sampler2D uCaliper;
uniform float uAspect;
uniform float uTime;
uniform float uStill;
uniform float uOpen;
uniform vec3 uCursor;
uniform vec4 uTears[${MAX_TEARS}];

float hash(vec2 p) {
  vec3 h = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  h += dot(h, h.yxz + 33.33);
  return fract((h.x + h.y) * h.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y) - 0.5;
}

float mergeTears(float a, float b) {
  float softness = max(0.045 - abs(a - b), 0.0) / 0.045;
  return max(a, b) + softness * softness * 0.01125;
}

vec2 cover(vec2 point, float sourceAspect, float zoom) {
  return point * vec2(min(1.0, uAspect / sourceAspect), min(1.0, sourceAspect / uAspect)) / zoom;
}

vec4 caliperAt(vec2 uv) {
  return texture2D(uCaliper, clamp(uv, 0.0, 1.0)) *
    step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
}

void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  vec2 base = vec2(0.0, 0.04);
  vec2 cursorShift = clamp(uCursor.xy, -0.5, 0.5) * uCursor.z * (1.0 - uStill);
  float time = uTime * (1.0 - uStill);
  float radius = 0.313 * uOpen;
  float hole = radius - length((p - base) * vec2(1.02, 1.0)) - (1.0 - min(1.0, uOpen)) * 0.1;
  hole += min(1.0, uOpen) * 0.12 * noise(p * 6.0 + vec2(1.6, -1.2));

  if (uCursor.z > 0.0 && uStill < 0.5) {
    hole = mergeTears(hole, 0.074 - length(p - uCursor.xy));
  }

  for (int i = 0; i < ${MAX_TEARS}; i++) {
    vec4 tear = uTears[i];
    if (tear.w > 0.0) {
      float duration = mix(2.8, 4.2, step(0.14, tear.w));
      float age = clamp((uTime - tear.z) / duration, 0.0, 1.0);
      float size = tear.w * mix(smoothstep(0.0, 0.07, age) * (1.0 - smoothstep(0.22, 1.0, age)), 1.0, uStill);
      if (size > 0.001) hole = mergeTears(hole, size - length(p - tear.xy));
    }
  }

  hole += noise(p * 13.0) * 0.09 + noise(p * 42.0) * 0.038 + noise(p * 120.0) * 0.012;
  float fibre = hash(floor(p * 690.0));
  float rim = mix(0.007, 0.016, noise(p * 24.0 + 9.0) + 0.5);
  float paper = smoothstep(-rim - 0.002, -rim + 0.002, hole) * (1.0 - smoothstep(-0.002, 0.003, hole));
  float inside = smoothstep(-0.002, 0.003, hole);
  float curl = 1.0 - smoothstep(0.0, 0.046, max(0.0, -hole - rim));
  vec2 paperUv = 0.5 + cover(vUv - 0.5, 1.0, 1.035) - cursorShift * 0.008;
  vec2 assemblyUv = vec2(0.49, 0.49) + cover(vUv - 0.5, 1.0, 1.04) + cursorShift * 0.037;
  vec3 blueprint = texture2D(uPaper, paperUv).rgb * (1.0 - curl * 0.17);
  vec3 assembly = texture2D(uAssembly, assemblyUv).rgb * mix(0.5, 1.0, smoothstep(0.0, 0.07, hole));
  vec3 edge = vec3(0.93, 0.96, 0.96) * (0.96 + fibre * 0.08 - smoothstep(-rim, 0.0, hole) * 0.09);
  vec3 colour = mix(mix(blueprint, edge, paper), assembly, inside);

  float caliperOpen = smoothstep(0.53, 0.94, uOpen);
  vec2 caliperUv = (p - vec2(0.16, 0.29 - 0.045 * (1.0 - caliperOpen))) / 0.64 + 0.5;
  if (caliperOpen > 0.0 && caliperUv.x > -0.08 && caliperUv.x < 1.08 && caliperUv.y > -0.08 && caliperUv.y < 1.08) {
    vec2 shadowUv = caliperUv - vec2(0.023, 0.035);
    float shadow = (caliperAt(shadowUv).a + caliperAt(shadowUv + vec2(0.018, 0.014)).a +
      caliperAt(shadowUv - vec2(0.014, 0.014)).a) / 3.0;
    colour *= 1.0 - shadow * 0.48 * caliperOpen;
    vec4 caliper = caliperAt(caliperUv);
    colour = mix(colour, caliper.rgb * vec3(1.16, 1.22, 1.27), caliper.a * caliperOpen);
  }

  colour += (hash(gl_FragCoord.xy + floor(time * 23.0)) - 0.5) * 0.018;
  gl_FragColor = vec4(colour, 1.0);
}
`;
