/**
 * Materials for a drone, built from its livery and frame material.
 *
 * The meshes carry no UVs, so every surface detail is procedural in MODEL space and injected into
 * three's physical material, which keeps lighting, reflections and shadows physically based:
 *  - hull: paint patterns, clear-coat lacquer, shell seams (panel lines) and faint wear
 *  - frame and carbon props: a woven carbon-fibre twill, brushed aluminium or moulded plastic
 *
 * Every switch (pattern, finish, frame material, prop colour) is a uniform or a scalar, so changing
 * it never recompiles a shader. Shader compiles are the main cause of stutter in WebGL, worst on
 * Windows where it goes through Direct3D.
 */
import * as THREE from 'three'
import type { FrameMaterial, Livery, Pattern } from '../../engine/types'
import type { MatKey } from '../../engine/geometry'

const PATTERN_ID: Record<Pattern, number> = {
  solid: 0, split: 1, stripe: 2, digital: 3, hazard: 4, carbon: 5, camo: 6, chevron: 7, racing: 8, tiger: 9, checker: 10, fade: 11,
}
const FRAME_KIND: Record<FrameMaterial, number> = { polymer: 0, carbon: 1, ti_carbon: 1, aluminium: 2 }

interface FinishDef { rough: number; metal: number; coat: number; coatRough: number }
const FINISH: Record<Livery['finish'], FinishDef> = {
  matte: { rough: 0.8, metal: 0.0, coat: 0.01, coatRough: 0.6 },
  satin: { rough: 0.5, metal: 0.04, coat: 0.35, coatRough: 0.35 },
  gloss: { rough: 0.32, metal: 0.04, coat: 1, coatRough: 0.06 },
  // metallic flake paint under a hard lacquer
  metallic: { rough: 0.38, metal: 0.7, coat: 1, coatRough: 0.08 },
  chrome: { rough: 0.07, metal: 1, coat: 0.01, coatRough: 0.1 },
}
const finishOf = (f: Livery['finish'] | undefined) => FINISH[f ?? 'satin'] ?? FINISH.satin

// ───────────────────────────── shared GLSL ─────────────────────────────

const VERT_DECL = 'varying vec3 vMPos;\nvarying vec3 vMNorm;'
const VERT_SET = 'vMPos = position;\nvMNorm = normal;'

const NOISE = /* glsl */ `
varying vec3 vMPos;
varying vec3 vMNorm;
float gRough = 0.0;
float h3(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int k = 0; k < 4; k++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; } return s; }
// Project onto the plane the surface faces most: a cheap triplanar for UV-less meshes.
vec2 triUV(vec3 p, vec3 n) { vec3 a = abs(n); return (a.z >= a.x && a.z >= a.y) ? p.xy : (a.x >= a.y ? p.yz : p.xz); }
// Plain-weave carbon: alternating tows, each brighter along its crown. Fades to its mean when the
// weave gets smaller than a pixel, so it never shimmers.
float weave(vec2 uv) {
  vec2 cell = floor(uv), f = fract(uv);
  float dir = mod(cell.x + cell.y, 2.0);
  float across = dir < 0.5 ? f.y : f.x;
  float along = dir < 0.5 ? f.x : f.y;
  float crown = sin(across * 3.14159);
  float w = mix(0.25, 1.0, crown) * mix(0.82, 1.0, sin(along * 3.14159));
  w *= dir < 0.5 ? 1.0 : 0.78;
  float px = length(fwidth(uv));
  return mix(w, 0.62, smoothstep(0.35, 0.9, px));
}
`

/** Roughness offset computed in the colour block, applied where three reads roughness. */
const ROUGH_APPLY = '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + gRough, 0.03, 1.0);'

// ───────────────────────────── hull (paint) ─────────────────────────────

interface HullUniforms {
  uPattern: { value: number }; uA: { value: THREE.Color }; uB: { value: THREE.Color }; uC: { value: THREE.Color }
  uSize: { value: number }; uSeam: { value: THREE.Vector4 }; uSeamOn: { value: number }; uSeamBox: { value: THREE.Vector2 }
}

function hullMaterial(livery: Livery, size: number, stealth: boolean): THREE.MeshPhysicalMaterial {
  const f = finishOf(livery.finish)
  const m = new THREE.MeshPhysicalMaterial({
    color: livery.primary, roughness: f.rough, metalness: f.metal, clearcoat: f.coat, clearcoatRoughness: f.coatRough,
  })
  const uniforms: HullUniforms = {
    uPattern: { value: stealth ? 0 : PATTERN_ID[livery.pattern] ?? 0 },
    uA: { value: new THREE.Color(stealth ? '#1a1d21' : livery.primary) },
    uB: { value: new THREE.Color(stealth ? '#1a1d21' : livery.secondary) },
    uC: { value: new THREE.Color(livery.accent) },
    uSize: { value: Math.max(size, 0.05) },
    // x: seam x-offset fore and aft of the body centre, y: waist seam height, z: line width, w: body centre x
    uSeam: { value: new THREE.Vector4(0.1, 0, 0.002, 0) },
    uSeamOn: { value: 1 },
    // half-width and half-length of the hull: seams stop there so wings and booms stay clean
    uSeamBox: { value: new THREE.Vector2(1, 1) },
  }
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_DECL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_SET}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
${NOISE}
uniform int uPattern; uniform vec3 uA; uniform vec3 uB; uniform vec3 uC; uniform float uSize;
uniform vec4 uSeam; uniform float uSeamOn; uniform vec2 uSeamBox;`)
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', /* glsl */ `
vec3 base = uA;
vec3 q = vMPos / uSize;
if (uPattern == 1) { base = q.z > 0.02 ? uA : uB; }
else if (uPattern == 2) { base = abs(q.y) < 0.045 ? uC : uA; if (abs(abs(q.y) - 0.07) < 0.012) base = uB; }
else if (uPattern == 3) {
  float n = h3(floor(q * 14.0)); float n2 = h3(floor(q * 5.0) + 3.1);
  base = n2 > 0.62 ? uB : (n > 0.72 ? mix(uA, uB, 0.55) : uA);
  if (n2 > 0.9) base = mix(uB, vec3(0.0), 0.35);
}
else if (uPattern == 4) { base = fract((q.x + q.y) * 6.0) < 0.5 ? uA : uB; }
else if (uPattern == 5) {
  // exposed carbon under lacquer, tinted by the primary colour
  vec2 uv = triUV(vMPos, vMNorm) / max(uSize * 0.011, 0.0025);
  float w = weave(uv);
  base = mix(vec3(0.012), vec3(0.085), w) * mix(vec3(1.0), uA * 2.2, 0.18);
  gRough += (0.5 - w) * 0.18;
}
else if (uPattern == 6) {
  float n = fbm(q * 3.2 + 1.7);
  base = n < 0.44 ? uA : n < 0.53 ? uB : n < 0.6 ? mix(uB, vec3(0.0), 0.45) : mix(uA, uC, 0.5);
}
else if (uPattern == 7) { base = fract((q.x + abs(q.y) * 1.3) * 5.0) < 0.5 ? uA : uB; }
else if (uPattern == 8) {
  float d = abs(abs(q.y) - 0.04);
  base = d < 0.016 ? uC : (d < 0.022 ? uB : uA);
}
else if (uPattern == 9) {
  float s = sin(q.x * 16.0 + fbm(q * 4.0) * 4.5 + abs(q.y) * 6.0);
  base = s > 0.45 ? uB : uA;
}
else if (uPattern == 10) {
  float c = mod(floor(q.x * 9.0) + floor(q.y * 9.0) + floor(q.z * 9.0 + 0.5), 2.0);
  base = c < 0.5 ? uA : uB;
}
else if (uPattern == 11) { base = mix(uB, uA, smoothstep(-0.45, 0.35, q.x + q.z * 0.6)); }

// Panel lines: a waist seam where the shell halves meet and two transverse seams, as real
// moulded shells have. Anti-aliased with screen-space derivatives.
if (uSeamOn > 0.5 && uPattern != 5) {
  float dz = abs(vMPos.z - uSeam.y);
  float dx = min(abs(vMPos.x - uSeam.w - uSeam.x), abs(vMPos.x - uSeam.w + uSeam.x * 1.4));
  float wz = uSeam.z, aaz = fwidth(vMPos.z) + 1e-6, aax = fwidth(vMPos.x) + 1e-6;
  float line = max(1.0 - smoothstep(wz * 0.5, wz * 0.5 + aaz, dz), (1.0 - smoothstep(wz * 0.5, wz * 0.5 + aax, dx)) * step(abs(vMNorm.x), 0.7));
  line *= step(abs(vMPos.y), uSeamBox.x) * step(abs(vMPos.x - uSeam.w), uSeamBox.y);
  base *= 1.0 - 0.55 * line;
  gRough += 0.3 * line;
}
// Faint handling wear: real paint is never perfectly uniform.
float wear = fbm(vMPos / max(uSize * 0.05, 0.004));
base *= 0.965 + 0.07 * wear;
gRough += (wear - 0.5) * 0.08;
vec4 diffuseColor = vec4( base, opacity );`)
      .replace('#include <roughnessmap_fragment>', ROUGH_APPLY)
  }
  // Pattern, finish and seams are uniforms or scalars, so every hull shares one compiled program.
  m.customProgramCacheKey = () => 'dsf-hull-v4'
  m.userData.uniforms = uniforms
  return m
}

// ───────────────────────────── frame, props (carbon, metal, plastic) ─────────────────────────────

interface FrameUniforms { uKind: { value: number }; uCell: { value: number } }

function frameMaterial(color: string, kind: number, size: number, cacheKey: string): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, metalness: 0.1, clearcoat: 0.01, clearcoatRoughness: 0.3 })
  const uniforms: FrameUniforms = { uKind: { value: kind }, uCell: { value: Math.max(size * 0.009, 0.0022) } }
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_DECL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_SET}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}\nuniform int uKind; uniform float uCell;`)
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', /* glsl */ `
vec3 base = diffuse;
if (uKind == 1) {
  float w = weave(triUV(vMPos, vMNorm) / uCell);
  base = mix(vec3(0.010), vec3(0.075), w) + diffuse * 0.035;
  gRough += (0.5 - w) * 0.3;
} else if (uKind == 2) {
  // brushed: noise stretched along one axis of the projected plane
  vec2 uv = triUV(vMPos, vMNorm);
  float s = vnoise(vec3(uv.x * 900.0, uv.y * 14.0, 0.0)) * 0.6 + vnoise(vec3(uv.x * 2600.0, uv.y * 40.0, 1.0)) * 0.4;
  base = diffuse * (0.86 + 0.22 * s);
  gRough += (s - 0.5) * 0.16;
} else {
  float n = vnoise(vMPos / max(uCell * 0.6, 0.001));
  base = diffuse * (0.95 + 0.07 * n);
  gRough += (n - 0.5) * 0.06;
}
vec4 diffuseColor = vec4( base, opacity );`)
      .replace('#include <roughnessmap_fragment>', ROUGH_APPLY)
  }
  m.customProgramCacheKey = () => cacheKey
  m.userData.uniforms = uniforms
  return m
}

function frameLook(fm: FrameMaterial | undefined, secondary: string, stealth: boolean) {
  const kind = FRAME_KIND[fm ?? 'carbon'] ?? 1
  if (stealth) return { kind: 0, color: '#15181b', rough: 0.9, metal: 0.05, coat: 0.01 }
  if (kind === 1) return { kind, color: secondary, rough: 0.42, metal: 0.15, coat: fm === 'ti_carbon' ? 0.8 : 0.45 }
  if (kind === 2) return { kind, color: new THREE.Color(secondary).lerp(new THREE.Color('#b8c0c8'), 0.55).getStyle(), rough: 0.36, metal: 0.88, coat: 0.01 }
  return { kind, color: secondary, rough: 0.62, metal: 0.02, coat: 0.01 }
}

function propLook(livery: Livery, carbon: boolean) {
  const c = livery.props ?? 'black'
  if (carbon && c === 'black') return { kind: 1, color: '#202428', rough: 0.4, metal: 0.15, opacity: 1 }
  if (c === 'accent') return { kind: 0, color: livery.accent, rough: 0.45, metal: 0.02, opacity: 1 }
  if (c === 'white') return { kind: 0, color: '#eef1f4', rough: 0.45, metal: 0.0, opacity: 1 }
  if (c === 'clear') return { kind: 0, color: '#cfe3f2', rough: 0.15, metal: 0.0, opacity: 0.5 }
  return { kind: 0, color: '#16191d', rough: 0.5, metal: 0.02, opacity: 1 }
}

// ───────────────────────────── public API ─────────────────────────────

export interface MaterialOpts { stealth?: boolean; thermal?: boolean; frame?: FrameMaterial; carbonProps?: boolean }

/** Seam placement for the hull shader, from the built geometry (model frame, after centring). */
export function setHullSeams(mats: Record<MatKey, THREE.Material>, s: { bodyX: number; bodyZ: number; bodyL: number; bodyH: number; halfW: number; on: boolean }) {
  const u = (mats.hull as THREE.Material).userData.uniforms as HullUniforms | undefined
  if (!u) return
  u.uSeam.value.set(s.bodyL * 0.2, s.bodyZ - s.bodyH * 0.08, Math.max(s.bodyL * 0.004, 0.0006), s.bodyX)
  u.uSeamBox.value.set(s.halfW * 1.02, s.bodyL * 0.52)
  u.uSeamOn.value = s.on ? 1 : 0
}

/**
 * Re-colour an existing material set in place. Changing colours, roughness or uniforms never
 * recompiles a shader; building new materials (and disposing the old ones) does.
 */
export function updateDroneMaterials(mats: Record<MatKey, THREE.Material>, livery: Livery, size: number, opts: MaterialOpts = {}) {
  if (opts.thermal) return
  const stealth = !!opts.stealth
  const f = stealth ? { rough: 0.95, metal: 0.02, coat: 0.01, coatRough: 0.6 } : finishOf(livery.finish)
  const phys = (k: MatKey) => mats[k] as THREE.MeshPhysicalMaterial
  const std = (k: MatKey) => mats[k] as THREE.MeshStandardMaterial
  const hull = phys('hull')
  const u = hull.userData.uniforms as HullUniforms | undefined
  if (u) {
    u.uPattern.value = stealth ? 0 : PATTERN_ID[livery.pattern] ?? 0
    u.uA.value.set(stealth ? '#1a1d21' : livery.primary)
    u.uB.value.set(stealth ? '#1a1d21' : livery.secondary)
    u.uC.value.set(livery.accent)
    u.uSize.value = Math.max(size, 0.05)
  }
  hull.color.set(livery.primary)
  hull.roughness = f.rough; hull.metalness = f.metal; hull.clearcoat = f.coat; hull.clearcoatRoughness = f.coatRough
  const h2 = phys('hull2')
  h2.color.set(stealth ? '#16191c' : livery.secondary)
  h2.roughness = Math.min(f.rough + 0.1, 0.95); h2.metalness = f.metal * 0.6; h2.clearcoat = Math.max(f.coat * 0.6, 0.01)
  const fl = frameLook(opts.frame, stealth ? '#15181b' : livery.secondary, stealth)
  const fr = phys('frame')
  fr.color.set(fl.color); fr.roughness = fl.rough; fr.metalness = fl.metal; fr.clearcoat = fl.coat
  ;(fr.userData.uniforms as FrameUniforms).uKind.value = fl.kind
  ;(fr.userData.uniforms as FrameUniforms).uCell.value = Math.max(size * 0.009, 0.0022)
  const pl = propLook(livery, !!opts.carbonProps)
  const pr = phys('prop')
  pr.color.set(pl.color); pr.roughness = pl.rough; pr.metalness = pl.metal
  ;(pr.userData.uniforms as FrameUniforms).uKind.value = pl.kind
  const wantClear = pl.opacity < 1
  if (pr.transparent !== wantClear) { pr.transparent = wantClear; pr.depthWrite = !wantClear; pr.needsUpdate = true }
  pr.opacity = pl.opacity
  std('accent').color.set(livery.accent)
  std('led').color.set(livery.accent); std('led').emissive.set(livery.accent)
  std('weapon').color.set(stealth ? '#1b1e22' : '#3a4249')
  std('imported').color.set(stealth ? '#3a3f45' : '#ffffff'); std('imported').roughness = stealth ? 0.95 : f.rough
}

export function droneMaterials(livery: Livery, size: number, opts: MaterialOpts = {}): Record<MatKey, THREE.Material> {
  const stealth = !!opts.stealth
  if (opts.thermal) {
    const hot = (k: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(0.08 - k * 0.08, 1, 0.45 + k * 0.4) })
    const warm = hot(0.2), cold = new THREE.MeshBasicMaterial({ color: '#2a1a4a' })
    return {
      hull: warm, hull2: warm, frame: cold, motor: hot(1), bell: hot(1), prop: cold, dark: cold, glass: cold, metal: cold,
      accent: warm, weapon: hot(0.5), sensor: hot(0.4), navRed: hot(0.6), navGreen: hot(0.6), navWhite: hot(0.6), lamp: hot(1), battery: hot(0.7),
      imported: warm, led: hot(0.5), pcb: hot(0.8), rubber: cold,
    }
  }
  const f = finishOf(livery.finish)
  const std = (color: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: f.rough, metalness: 0.1, ...extra })
  const mats: Record<MatKey, THREE.Material> = {
    hull: hullMaterial(livery, size, stealth),
    hull2: new THREE.MeshPhysicalMaterial({ color: stealth ? '#16191c' : livery.secondary, roughness: Math.min(f.rough + 0.1, 0.95), metalness: f.metal * 0.6, clearcoat: Math.max(f.coat * 0.6, 0.01), clearcoatRoughness: 0.2 }),
    frame: frameMaterial(livery.secondary, 1, size, 'dsf-frame-v4'),
    motor: std('#1d2126', { roughness: 0.42, metalness: 0.55 }),
    bell: std('#8d969f', { roughness: 0.22, metalness: 0.95 }),
    prop: frameMaterial('#16191d', 0, size, 'dsf-prop-v4'),
    dark: std('#1c2025', { roughness: 0.62, metalness: 0.15 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#05080c', roughness: 0.03, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.02, reflectivity: 0.9 }),
    metal: std('#b4bcc4', { roughness: 0.22, metalness: 0.95 }),
    accent: std(livery.accent, { roughness: 0.38 }),
    weapon: std(stealth ? '#1b1e22' : '#3a4249', { roughness: 0.5, metalness: 0.45 }),
    sensor: std('#262c33', { roughness: 0.35, metalness: 0.35 }),
    navRed: new THREE.MeshStandardMaterial({ color: '#ff3b3b', emissive: '#ff2020', emissiveIntensity: 2.4 }),
    navGreen: new THREE.MeshStandardMaterial({ color: '#33e07a', emissive: '#20ff70', emissiveIntensity: 2.4 }),
    navWhite: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 2 }),
    lamp: new THREE.MeshStandardMaterial({ color: '#fff5d0', emissive: '#fff0c0', emissiveIntensity: 1.6 }),
    battery: std('#2a3037', { roughness: 0.55, metalness: 0.1 }),
    imported: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: stealth ? 0.95 : f.rough, metalness: 0.1, color: stealth ? '#3a3f45' : '#ffffff' }),
    led: new THREE.MeshStandardMaterial({ color: livery.accent, emissive: livery.accent, emissiveIntensity: 2.2, roughness: 0.3 }),
    pcb: std('#0f2a1e', { roughness: 0.45, metalness: 0.2 }),
    rubber: std('#121417', { roughness: 0.92, metalness: 0 }),
  }
  updateDroneMaterials(mats, livery, size, opts)
  return mats
}
