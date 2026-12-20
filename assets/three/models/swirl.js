import { MeshBasicMaterial, DoubleSide } from "../../vendor/three.min.js";

// Angles are built from fract() of the clock so they stay small. Large
// arguments to sin and cos lose precision on phone GPUs and show as speckle.
// What shows behind the round glass of a running machine. One shared material
// per kind, drawn as one instanced disc per door, so the cost is a single draw
// call per set of doors no matter how many machines are running.
//
// Per instance data rides in the instance color: r is 1 when the machine is
// running, g is a seed so neighbors do not move in step. A disc whose r is 0
// is discarded in the shader, and the whole mesh is hidden when nothing runs.

const COMMON = `
varying vec2 vP;
varying vec3 vData;
`;

const HASH = `
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
mat2 rot(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}
`;

const WASHER = `
  float run = vData.x;
  if (run < 0.5) discard;
  vec2 p = vP;
  float r = length(p);
  if (r > 0.97) discard;
  // The seed is a multiple of 1/97. Snap it, because interpolation noise in a
  // varying would otherwise change every blob from pixel to pixel.
  float seed = floor(vData.y * 97.0 + 0.5) / 97.0;
  float t = uTime * (0.85 + seed * 0.5) + seed * 40.0;
  float spin = 6.2832 * fract(t * 0.22) + (1.0 - r) * 2.4;
  vec2 q = rot(spin) * p;
  float arms = 0.5 + 0.5 * sin(atan(q.y, q.x) * 2.0 + r * 5.0 - 6.2832 * fract(t * 0.35));
  vec3 deep = vec3(0.012, 0.11, 0.34);
  vec3 light = vec3(0.07, 0.34, 0.80);
  vec3 col = mix(deep, light, arms * 0.75 + 0.1);
  vec2 g = q * 4.2;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  float h = hash(id);
  vec2 off = (vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5) * 0.5;
  float d = length(f - off);
  float rad = 0.17 + 0.2 * h;
  float foam = (1.0 - smoothstep(rad - 0.08, rad, d)) * step(0.25, h);
  float ring = (1.0 - smoothstep(rad, rad + 0.05, d)) * smoothstep(rad - 0.05, rad, d);
  col = mix(col, vec3(0.86, 0.93, 1.0), foam * 0.9);
  col += ring * 0.2 * step(0.25, h);
  col *= 0.6 + 0.5 * (1.0 - r * r);
  col *= 1.0 - smoothstep(0.76, 0.97, r) * 0.6;
  diffuseColor = vec4(col, 1.0);
`;

const DRYER = `
  float run = vData.x;
  if (run < 0.5) discard;
  vec2 p = vP;
  float r = length(p);
  if (r > 0.97) discard;
  // The seed is a multiple of 1/97. Snap it, because interpolation noise in a
  // varying would otherwise change every blob from pixel to pixel.
  float seed = floor(vData.y * 97.0 + 0.5) / 97.0;
  float t = uTime * (0.8 + seed * 0.5) + seed * 40.0;
  vec3 col = vec3(0.028, 0.03, 0.036) * (0.8 + 0.8 * (1.0 - r));
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    float a = 6.2832 * fract(hash(vec2(fi, seed * 13.0 + 1.0)) + t * (0.12 + 0.09 * hash(vec2(fi, 2.0))));
    float rad = 0.12 + 0.5 * hash(vec2(fi, 5.0));
    vec2 c = rad * vec2(cos(a), sin(a));
    vec2 d = rot(a * 1.7 + fi) * (p - c);
    float size = 0.22 + 0.12 * hash(vec2(fi, 9.0));
    float e = length(d * vec2(1.0, 1.75)) / size;
    float m = 1.0 - smoothstep(0.8, 1.0, e);
    int k = int(mod(fi, 5.0));
    vec3 cloth = vec3(0.50, 0.03, 0.03);
    if (k == 1) cloth = vec3(0.62, 0.40, 0.02);
    if (k == 2) cloth = vec3(0.01, 0.34, 0.32);
    if (k == 3) cloth = vec3(0.20, 0.05, 0.42);
    if (k == 4) cloth = vec3(0.62, 0.12, 0.28);
    cloth *= 0.82 + 0.25 * sin(d.x * 9.0 + fi * 1.7);
    cloth *= 0.8 + 0.3 * (1.0 - e);
    col = mix(col, cloth, m);
  }
  col *= 1.0 - smoothstep(0.78, 0.97, r) * 0.55;
  diffuseColor = vec4(col, 1.0);
`;

export function createSwirlMaterial(kind, timeUniform) {
  const material = new MeshBasicMaterial({
    color: 0xffffff,
    side: DoubleSide,
    toneMapped: false
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\n" + COMMON)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n  vP = position.xy;\n  vData = instanceColor;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\n" + COMMON + "uniform float uTime;\n" + HASH)
      .replace("#include <color_fragment>", "#include <color_fragment>\n" + (kind === "dryer" ? DRYER : WASHER));
  };
  material.customProgramCacheKey = () => "swirl-" + kind;
  return material;
}
