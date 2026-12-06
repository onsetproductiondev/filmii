// GLSL shaders for the Vortex (cards + background light tunnel). Unchanged from the reference design.
export const CARD_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vN;
varying vec3 vW;
void main() {
  vUv = uv;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const CARD_FRAG = /* glsl */ `
uniform sampler2D map;
uniform vec3 uBack;
uniform vec3 uFog;
uniform vec3 uCore;
uniform vec3 uLit;
uniform vec2 uSize;
uniform float uFogAmt;
uniform float uAlpha;
uniform float uHover;
uniform float uGlint;
uniform float uLoaded;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vW;
void main() {
  vec2 q = (vUv - 0.5) * uSize;
  float rad = 0.085;
  vec2 b = uSize * 0.5 - rad;
  vec2 e = abs(q) - b;
  float d = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - rad;
  float aa = max(fwidth(d) * 1.2, 1e-4);
  float m = 1.0 - smoothstep(-aa, aa, d);
  if (m < 0.002) discard;
  vec3 V = normalize(cameraPosition - vW);
  vec3 N = normalize(vN);
  vec3 col;
  if (gl_FrontFacing) {
    col = mix(uBack, texture2D(map, vUv).rgb, uLoaded);
  } else {
    col = uBack * 0.58;
    N = -N;
  }
  float facing = clamp(dot(N, V), 0.0, 1.0);
  vec3 L = normalize(uCore - vW);
  float lam = max(dot(N, L), 0.0);
  float edge = smoothstep(-0.05, 0.0, d);
  float fres = pow(1.0 - facing, 3.0);
  col *= 0.84 + 0.16 * facing;
  col += uLit * (edge * 0.3 + fres * 0.22) * (0.35 + lam);
  float g = vUv.x * 0.85 + vUv.y * 0.4 - uGlint;
  col += uLit * 0.2 * exp(-g * g * 60.0) * step(-0.4, uGlint) * step(uGlint, 1.6);
  col += uHover * 0.035;
  col = mix(col, uFog, clamp(uFogAmt, 0.0, 1.0));
  gl_FragColor = vec4(col, m * uAlpha);
}`;

export const BG_VERT = /* glsl */ `
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export const BG_FRAG = /* glsl */ `
uniform vec2 uRes;
uniform vec2 uCore;
uniform vec3 uBg;
uniform vec3 uAccent;
uniform float uDark;
uniform float uTime;
uniform float uSpin;
uniform float uTravel;
uniform float uDim;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 p = (frag - uCore) / uRes.y;
  float r = length(p);
  float a = atan(p.y, p.x);
  vec2 uv = frag / uRes;
  float vig = smoothstep(1.3, 0.15, length((uv - 0.5) * vec2(uRes.x / uRes.y, 1.0)));
  float rays = (0.5 + 0.5 * sin(a * 9.0 + uSpin * 2.0)) * (0.5 + 0.5 * sin(a * 23.0 - uSpin * 3.0 + 1.7));
  rays = pow(rays, 3.0) * exp(-r * 2.4) * smoothstep(0.0, 0.14, r);
  float ring = 1.0 - abs(fract(log(r + 0.001) * 2.4 - uTravel) - 0.5) * 2.0;
  ring = pow(ring, 22.0) * smoothstep(0.06, 0.35, r) * exp(-r * 1.1);
  float halo = exp(-r * 5.2);
  float core = exp(-r * r * 260.0);
  vec3 tint = mix(vec3(1.0, 0.96, 0.95), uAccent, 0.5);
  vec3 col = uBg;
  if (uDark > 0.5) {
    col *= mix(0.5, 1.0, vig);
    col += tint * (halo * 0.26 + rays * 0.15) + vec3(1.0) * ring * 0.04;
    col += vec3(1.0, 0.97, 0.96) * core * 0.72;
    col *= 1.0 - uDim * 0.6;
  } else {
    col *= mix(0.9, 1.0, vig);
    col = mix(col, mix(vec3(1.0), uAccent, 0.2), halo * 0.3);
    col += vec3(1.0) * (rays * 0.09 + core * 0.3) - vec3(0.025) * ring;
    col = mix(col, vec3(0.955, 0.95, 0.94), uDim * 0.55);
  }
  col += (hash(frag + fract(uTime) * 97.0) - 0.5) * (uDark > 0.5 ? 0.04 : 0.028);
  gl_FragColor = vec4(col, 1.0);
}`;