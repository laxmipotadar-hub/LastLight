// The 3D world: reflective ocean, sky, post-processing, weather, particles,
// Mira's boat, the flooded village, the shore camp and level building.
import * as THREE from "three";
import { Sky } from "three/addons/objects/Sky.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { sfx } from "./audio.js?v=20261216g";
import { makeCharacter, animateCharacter, setPose } from "./characters.js?v=20261216g";
import { MAP, LAKES, RIVER_POINTS, groundH, isWater, makeTerrainMesh, makeForest, bankSpots, makeMapCanvas, makeDepthTexture, noise, shoreSpots } from "./terrain.js?v=20261216g";
export { groundH, isWater, MAP };
export { THREE };

// ---------------------------------------------------------------- renderer, scene, camera
const params = new URLSearchParams(location.search);
let quality = params.get("quality") === "low" ? "low" : "high";

export const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById("game"), antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, quality === "high" ? 1.5 : 1));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.55;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

export const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xa8a29a, 0.005);
export const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 1600);

const hemi = new THREE.HemisphereLight(0x9aa8d8, 0x3a3430, 1.0); scene.add(hemi);
const sunLight = new THREE.DirectionalLight(0xffe2c0, 2.2);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
Object.assign(sunLight.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 300 });
sunLight.shadow.bias = -0.0005;
scene.add(sunLight, sunLight.target);

// ---------------------------------------------------------------- sky + environment lighting
const sky = new Sky(); sky.scale.setScalar(1000); scene.add(sky);
const sun = new THREE.Vector3();
const pmrem = new THREE.PMREMGenerator(renderer);
let envRT = null;

// ---------------------------------------------------------------- procedural water normal map (no image files)
function makeWaterNormals(N = 256) {
  const c = document.createElement("canvas"); c.width = c.height = N;
  const ctx = c.getContext("2d"), img = ctx.createImageData(N, N);
  const waves = [];
  let seed = 7; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 28; i++) {
    const kx = Math.round((rand() * 2 - 1) * (2 + i * 0.9)), ky = Math.round((rand() * 2 - 1) * (2 + i * 0.9));
    if (!kx && !ky) continue;
    waves.push({ kx, ky, a: 1 / (1 + Math.hypot(kx, ky) * 0.55), p: rand() * Math.PI * 2 });
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let dx = 0, dy = 0;
    for (const w of waves) {
      const ph = (2 * Math.PI * (w.kx * x + w.ky * y)) / N + w.p, cs = Math.cos(ph) * w.a;
      dx += cs * w.kx; dy += cs * w.ky;
    }
    let nx = -dx * 0.09, ny = -dy * 0.09, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const o = (y * N + x) * 4;
    img.data[o] = (nx * 0.5 + 0.5) * 255; img.data[o + 1] = (ny * 0.5 + 0.5) * 255; img.data[o + 2] = (nz * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; return tex;
}

// ---------------------------------------------------------------- water with real waves
// Four travelling waves displace the surface on the GPU; waveH() evaluates the same
// waves on the CPU so the boat, people and debris ride them exactly.
const WAVES = [[0.8, 0.6, 0.55, 0.11, 1.3], [-0.5, 0.86, 0.38, 0.17, 1.7], [0.2, -0.98, 0.25, 0.29, 2.3], [-0.9, -0.3, 0.16, 0.43, 2.9]];
let waveScale = 1, simT = 0;
export function waveH(x, z, t = simT) {
  let h = 0;
  for (const [dx, dz, a, k, w] of WAVES) h += a * Math.sin((dx * x + dz * z) * k + t * w);
  return h * waveScale;
}
const waterNormals = makeWaterNormals(); waterNormals.repeat.set(1, 1);
// soft foam noise (procedural)
function makeFoamTex(N = 256) {
  const c = document.createElement("canvas"); c.width = c.height = N; const ctx = c.getContext("2d"), img = ctx.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0, a = 0.5, fr = 4;
    for (let o = 0; o < 4; o++) { const u = (x / N) * fr, w = (y / N) * fr;   // tileable: blend four corners
      const n = (noise(u, w) * (fr - u) * (fr - w) + noise(u - fr, w) * u * (fr - w) + noise(u, w - fr) * (fr - u) * w + noise(u - fr, w - fr) * u * w) / (fr * fr);
      v += n * a; a *= 0.5; fr *= 2; }
    const k = (y * N + x) * 4, g = Math.max(0, Math.min(255, (v * 0.9 + 0.5) * 255)); img.data[k] = img.data[k + 1] = img.data[k + 2] = g; img.data[k + 3] = 255;
  }
  ctx.putImageData(img, 0, 0); const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; return tex;
}
const foamTex = makeFoamTex(), depthTex = makeDepthTexture();
const waterMat = new THREE.MeshStandardMaterial({ color: 0x0b2c3c, roughness: 0.16, metalness: 0.0, envMapIntensity: 1.1, normalMap: waterNormals, normalScale: new THREE.Vector2(0.32, 0.32) });
const waterUniforms = {
  uTime: { value: 0 }, uScale: { value: 1 },
  uWaves: { value: WAVES.map(([dx, dz, a, k]) => new THREE.Vector4(dx, dz, a, k)) }, uSpeed: { value: WAVES.map((w) => w[4]) },
  uDepth: { value: depthTex }, uFoam: { value: foamTex },
  uMap: { value: new THREE.Vector4(MAP.x0, MAP.z0, MAP.x1 - MAP.x0, MAP.z1 - MAP.z0) },
  uShallow: { value: new THREE.Color(0x2a8f8f) }, uDeep: { value: new THREE.Color(0x06202e) },
};
waterMat.onBeforeCompile = (sh) => {
  Object.assign(sh.uniforms, waterUniforms);
  sh.vertexShader = "uniform float uTime; uniform float uScale; uniform vec4 uWaves[4]; uniform float uSpeed[4]; varying float vWaveH; varying vec3 vWorldW;\n" + sh.vertexShader
    .replace("#include <beginnormal_vertex>", `
      vec4 wp0 = modelMatrix * vec4(position, 1.0);
      float wh = 0.0, wdx = 0.0, wdz = 0.0;
      for (int i = 0; i < 4; i++) { vec4 w = uWaves[i]; float ph = dot(w.xy, wp0.xz) * w.w + uTime * uSpeed[i];
        wh += w.z * sin(ph); float c = w.z * w.w * cos(ph); wdx += c * w.x; wdz += c * w.y; }
      wh *= uScale; wdx *= uScale; wdz *= uScale; vWaveH = wh; vWorldW = vec3(wp0.x, wh, wp0.z);
      vec3 objectNormal = normalize(vec3(-wdx, 1.0, -wdz));
      #ifdef USE_TANGENT
        vec3 objectTangent = vec3(tangent.xyz);
      #endif`)
    .replace("#include <begin_vertex>", "vec3 transformed = vec3(position); transformed.y += wh;");
  sh.fragmentShader = `uniform float uTime; uniform float uScale; uniform sampler2D uDepth; uniform sampler2D uFoam; uniform vec4 uMap;
    uniform vec3 uShallow; uniform vec3 uDeep; varying float vWaveH; varying vec3 vWorldW; float wFoam = 0.0;\n` + sh.fragmentShader
    .replace("#include <color_fragment>", `#include <color_fragment>
      vec2 duv = (vWorldW.xz - uMap.xy) / uMap.zw;
      float ground = texture2D(uDepth, duv).r * 12.0 - 8.0;           // terrain height under this pixel
      float depth = max(0.0, vWorldW.y - ground);                       // water depth in metres
      float shallow = 1.0 - smoothstep(0.3, 5.5, depth);
      vec3 water = mix(uDeep, uShallow, shallow * 0.85);
      water += vec3(0.04, 0.09, 0.08) * smoothstep(0.0, uScale * 1.2, vWaveH);   // light through wave crests
      diffuseColor.rgb = water;
      float fn = texture2D(uFoam, vWorldW.xz * 0.045 + vec2(uTime * 0.012, uTime * 0.008)).r;
      float fn2 = texture2D(uFoam, vWorldW.xz * 0.11 - vec2(uTime * 0.02, 0.0)).r;
      float shoreBand = smoothstep(2.2, 0.0, depth);
      float lines = 0.5 + 0.5 * sin(depth * 5.0 - uTime * 2.2 + fn * 6.0);
      float shoreFoam = shoreBand * smoothstep(0.45, 0.75, lines * 0.6 + fn2 * 0.6);
      float crestFoam = smoothstep(uScale * 0.7, uScale * 1.35, vWaveH) * smoothstep(0.35, 0.7, fn);
      wFoam = clamp(max(shoreFoam, crestFoam * 0.85), 0.0, 1.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.88, 0.9), wFoam);`)
    .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.85, wFoam);")
    .replace("#include <normal_fragment_maps>", THREE.ShaderChunk.normal_fragment_maps.replace(
      "vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;",
      `vec2 nuv = vWorldW.xz * 0.085;
       vec3 mapN = texture2D(normalMap, nuv + vec2(uTime * 0.018, uTime * 0.011)).xyz + texture2D(normalMap, nuv * 0.41 - vec2(uTime * 0.009, -uTime * 0.014)).xyz - 1.0;
       mapN.xy *= (1.0 - wFoam * 0.7);`));
};
const WATER_SIZE = 720, WATER_SEG = 180, WATER_CELL = WATER_SIZE / WATER_SEG;
const waterGeo = new THREE.PlaneGeometry(WATER_SIZE, WATER_SIZE, WATER_SEG, WATER_SEG); waterGeo.rotateX(-Math.PI / 2);
const water = new THREE.Mesh(waterGeo, waterMat); water.frustumCulled = false; water.receiveShadow = true; scene.add(water);
const farWater = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0b2c3c, roughness: 0.15 }));
farWater.position.y = -0.6; scene.add(farWater);

// ---------------------------------------------------------------- the river valley
const terrain = makeTerrainMesh(); scene.add(terrain);
const forest = makeForest(); scene.add(forest);
export const mapCanvas = makeMapCanvas();

// stars for the evening sky
const starGeo = new THREE.BufferGeometry(), starPos = [];
for (let i = 0; i < 1500; i++) { const v = new THREE.Vector3().randomDirection(); if (v.y < 0.08) v.y = Math.abs(v.y) + 0.08; v.normalize().multiplyScalar(900); starPos.push(v.x, v.y, v.z); }
starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.8, fog: false, depthWrite: false }));
scene.add(stars);

// ---------------------------------------------------------------- post-processing
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.35, 0.35, 0.9); composer.addPass(bloom);
const vignette = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, amount: { value: 0.55 }, flash: { value: 0 } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
  fragmentShader: `uniform sampler2D tDiffuse; uniform float amount; uniform float flash; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv); float d = distance(vUv, vec2(0.5));
      c.rgb *= mix(1.0, smoothstep(0.85, 0.25, d), amount);
      c.rgb = mix(c.rgb, vec3(0.9,0.08,0.05), flash * smoothstep(0.25, 0.75, d));
      gl_FragColor = c; }`,
});
composer.addPass(vignette);
composer.addPass(new OutputPass());

function resize() {
  renderer.setSize(innerWidth, innerHeight, false); composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener("resize", resize); resize();

export function setQuality(q) {
  quality = q;
  renderer.setPixelRatio(Math.min(devicePixelRatio, q === "high" ? 1.5 : 1)); resize();
  renderer.shadowMap.enabled = q === "high";
}
export const getQuality = () => quality;
if (quality === "low") setQuality("low");

// ---------------------------------------------------------------- materials & helpers
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o });
const glow = (color, i = 3) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: i });
const add = (parent, mesh, x = 0, y = 0, z = 0) => { mesh.position.set(x, y, z); parent.add(mesh); return mesh; };
const shadow = (m) => { m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return m; };
function softDot() {
  const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.4, "rgba(255,255,255,0.6)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
const DOT = softDot();

// ---------------------------------------------------------------- particles (foam, spray, splashes)
class Particles {
  constructor(n, size, gravity) {
    this.n = n; this.g = gravity; this.i = 0;
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n); this.base = new Float32Array(n * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3)); geo.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({ size, map: DOT, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true }));
    this.points.frustumCulled = false; scene.add(this.points);
  }
  emit(x, y, z, vx, vy, vz, life, r, g, b) {
    const k = this.i; this.i = (this.i + 1) % this.n;
    this.pos.set([x, y, z], k * 3); this.vel.set([vx, vy, vz], k * 3); this.base.set([r, g, b], k * 3);
    this.life[k] = life; this.max[k] = life;
  }
  update(dt) {
    for (let k = 0; k < this.n; k++) {
      if (this.life[k] <= 0) { this.col[k * 3] = this.col[k * 3 + 1] = this.col[k * 3 + 2] = 0; continue; }
      this.life[k] -= dt; this.vel[k * 3 + 1] -= this.g * dt;
      for (let a = 0; a < 3; a++) this.pos[k * 3 + a] += this.vel[k * 3 + a] * dt;
      if (this.g && this.pos[k * 3 + 1] < 0.1) { this.pos[k * 3 + 1] = 0.1; this.vel[k * 3 + 1] = 0; this.vel[k * 3] *= 0.9; this.vel[k * 3 + 2] *= 0.9; }
      const f = Math.max(0, this.life[k] / this.max[k]); const fade = f * Math.min(1, (1 - f) * 6 + 0.2);
      for (let a = 0; a < 3; a++) this.col[k * 3 + a] = this.base[k * 3 + a] * fade;
    }
    this.points.geometry.attributes.position.needsUpdate = true; this.points.geometry.attributes.color.needsUpdate = true;
  }
}
const foam = new Particles(1400, 1.05, 0);
const spray = new Particles(700, 0.55, 14);

export function splash(pos, color = 0xffffff, n = 30) {
  const c = new THREE.Color(color);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 6;
    spray.emit(pos.x, waveH(pos.x, pos.z) + 0.6, pos.z, Math.cos(a) * s, 5 + Math.random() * 7, Math.sin(a) * s, 1.0 + Math.random() * 0.6, c.r, c.g, c.b);
  }
  for (let i = 0; i < n / 2; i++) { const a = Math.random() * Math.PI * 2; foam.emit(pos.x, waveH(pos.x, pos.z) + 0.15, pos.z, Math.cos(a) * 3, 0, Math.sin(a) * 3, 1.6, 0.55, 0.6, 0.62); }
}
let wakeT = 0;
// Foam trail behind the boat and spray at the bow, scaled by speed.
export function emitWake(dt, pos, heading, speed) {
  wakeT += dt; if (speed < 1.5 || wakeT < 0.025) return; wakeT = 0;
  const fx = -Math.sin(heading), fz = -Math.cos(heading), rx = Math.cos(heading), rz = -Math.sin(heading);
  const k = Math.min(1, speed / 12);
  for (const side of [-1, 1]) {
    const sx = pos.x - fx * 2.6 + rx * side * 1.0, sz = pos.z - fz * 2.6 + rz * side * 1.0;
    for (let j = 0; j < 2; j++) {
      const jx = (Math.random() - 0.5) * 0.8, jz = (Math.random() - 0.5) * 0.8, sp = (0.8 + Math.random() * 1.4) * k;
      foam.emit(sx + jx, waveH(sx, sz) + 0.15, sz + jz, rx * side * sp, 0, rz * side * sp, 1.8 + Math.random() * 1.2, 0.3 * k + 0.06, 0.34 * k + 0.07, 0.36 * k + 0.08);
    }
    if (speed > 6 && Math.random() < 0.7) {
      const bx = pos.x + fx * 3.2 + rx * side * 0.9, bz = pos.z + fz * 3.2 + rz * side * 0.9;
      spray.emit(bx, waveH(bx, bz) + 0.6, bz, rx * side * 3 + fx * speed * 0.4, 2.5 + Math.random() * 2.5, rz * side * 3 + fz * speed * 0.4, 0.7, 0.75, 0.82, 0.88);
    }
  }
  foam.emit(pos.x - fx * 3.0 + (Math.random() - 0.5), waveH(pos.x, pos.z) + 0.15, pos.z - fz * 3.0 + (Math.random() - 0.5), (Math.random() - 0.5), 0, (Math.random() - 0.5), 1.6, 0.22 * k, 0.25 * k, 0.27 * k);
}

// ---------------------------------------------------------------- rain + lightning
const RAIN_N = 2600;
const rainPos = new Float32Array(RAIN_N * 6), rainDrop = new Float32Array(RAIN_N * 3);
for (let i = 0; i < RAIN_N; i++) rainDrop.set([(Math.random() - 0.5) * 90, Math.random() * 45, (Math.random() - 0.5) * 90], i * 3);
const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xb8c8d8, transparent: true, opacity: 0.32, fog: true }));
rain.frustumCulled = false; scene.add(rain);
let rainAmount = 0, thunder = null, nextFlash = 20, flashT = 0, bolt = null, boltT = 0;
const flashLight = new THREE.DirectionalLight(0xdfe8ff, 0); flashLight.position.set(-50, 120, -80); scene.add(flashLight);

// ---------------------------------------------------------------- shore, pier, relief camp
export const DOCK = new THREE.Vector3(0, 0, 70);
const sand = std(0xd8c38f, { roughness: 1 }), grass = std(0x5f8f3e, { roughness: 1 }), wood = std(0x7a5232), darkWood = std(0x4e3420);
add(scene, shadow(new THREE.Mesh(new THREE.BoxGeometry(900, 2.4, 140), sand)), 0, 0, 150);
add(scene, shadow(new THREE.Mesh(new THREE.BoxGeometry(900, 2.4, 110), grass)), 0, 0.6, 190);
const pier = new THREE.Group(); scene.add(pier);
add(pier, shadow(new THREE.Mesh(new THREE.BoxGeometry(5, 0.35, 16), wood)), 0, 1.4, 84);
for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
  add(pier, shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 4, 8), darkWood)), s * 2.4, 0.4, 77 + i * 4.5);
  if (i % 2 === 0) {
    add(pier, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 6), darkWood), s * 2.4, 2.9, 77 + i * 4.5);
    add(pier, new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), glow(0xffb347, 6)), s * 2.4, 3.9, 77 + i * 4.5);
  }
}
// drop-off zones: the shore camp and a floating aid raft on the central lake
export const DOCKS = [DOCK, new THREE.Vector3(-45, 0, -170)];
const dockFx = [];
for (const d of DOCKS) {
  const mk = () => { const m = new THREE.Mesh(new THREE.RingGeometry(6.8, 8, 64), new THREE.MeshBasicMaterial({ color: 0x3ddc84, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; add(scene, m, d.x, 0.9, d.z); return m; };
  const beam = add(scene, new THREE.Mesh(new THREE.CylinderGeometry(7, 8, 26, 40, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x3ddc84, transparent: true, opacity: 0.06, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })), d.x, 13, d.z);
  dockFx.push({ a: mk(), b: mk(), beam });
}
{ // the aid raft
  const r = new THREE.Group(); r.position.set(DOCKS[1].x + 10, 0, DOCKS[1].z - 4); scene.add(r);
  add(r, new THREE.Mesh(new THREE.BoxGeometry(9, 0.5, 6), wood), 0, 0.5, 0);
  for (const [x, z] of [[-4, -2.6], [4, -2.6], [-4, 2.6], [4, 2.6]]) add(r, new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 10), std(0x2f6fb0)), x, 0.2, z).rotation.z = Math.PI / 2;
  const tent = add(r, new THREE.Mesh(new THREE.ConeGeometry(2.6, 3, 4), std(0xf2f2f2, { roughness: 0.9 })), 0, 2.2, 0); tent.rotation.y = Math.PI / 4;
  add(r, new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.25, 0.05), glow(0xff2a2a, 3)), 0, 2.0, 1.86);
  add(r, new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.9, 0.05), glow(0xff2a2a, 3)), 0, 2.0, 1.86);
  for (const x of [-4, 4]) { add(r, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), darkWood), x, 1.8, 2.6); add(r, new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), glow(0xffb347, 6)), x, 3.0, 2.6); }
  add(r, new THREE.PointLight(0xffb36b, 25, 30, 1.6), 0, 4, 0);
  shadow(r); dockFx.push({ raft: r });
}
export const dockRing = dockFx[0].a;

export const camp = new THREE.Group(); scene.add(camp);
const tentCols = [0x2f7dd1, 0xeeeeee, 0xd14b2f, 0xf2c14e];
for (let i = 0; i < 12; i++) {
  const g = new THREE.Group();
  const tent = shadow(new THREE.Mesh(new THREE.ConeGeometry(3, 3.6, 4), std(tentCols[i % 4], { roughness: 0.9 }))); tent.rotation.y = Math.PI / 4; add(g, tent, 0, 1.8, 0);
  g.position.set(-46 + i * 8.4, 1.2, 102 + (i % 2) * 7); g.visible = false; camp.add(g);
}
const fires = [];
for (const x of [-20, 18]) {
  const f = new THREE.Group(); f.position.set(x, 1.2, 116); scene.add(f);
  for (let k = 0; k < 4; k++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.6, 6), darkWood); l.rotation.set(Math.PI / 2, 0, k * Math.PI / 4); f.add(l); }
  const flame = add(f, new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.4, 8), glow(0xff7a1a, 5)), 0, 0.7, 0);
  const light = add(f, new THREE.PointLight(0xff8a3d, 30, 30, 1.6), 0, 2, 0);
  fires.push({ flame, light });
}
export function showCamp(total) {   // the camp grows with everyone rescued across all chapters
  const lit = Math.min(camp.children.length, Math.ceil(total / 2));
  camp.children.forEach((c, i) => (c.visible = i < lit));
}
function palm(x, z, s = 1) {
  const g = new THREE.Group(); const bend = (Math.random() - 0.5) * 0.5; let px = 0, py = 0;
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.32 - i * 0.03, 0.38 - i * 0.03, 1.7, 7), std(0x8a6a43)); seg.castShadow = true;
    px += bend * i * 0.12; py += 1.6; add(g, seg, px, py - 0.8, 0); seg.rotation.z = -bend * 0.3;
  }
  for (let k = 0; k < 7; k++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.7, 4.2, 4, 1), std(k % 2 ? 0x2e8b4a : 0x3fa25a, { side: THREE.DoubleSide }));
    leaf.scale.set(1, 1, 0.25); leaf.castShadow = true; leaf.position.set(px, py, 0);
    leaf.rotation.set(0, (k / 7) * Math.PI * 2, 1.9); leaf.geometry.translate(0, 2.1, 0); g.add(leaf);
  }
  g.position.set(x, 1.2, z); g.scale.setScalar(s); scene.add(g);
}
for (let i = 0; i < 28; i++) palm(-160 + i * 12 + Math.random() * 6, 92 + Math.random() * 40, 0.9 + Math.random() * 0.5);
for (let i = 0; i < 9; i++) {   // distant hills behind the village
  const h = new THREE.Mesh(new THREE.ConeGeometry(60 + Math.random() * 50, 40 + Math.random() * 50, 7), std(0x3c5a3a, { flatShading: true, roughness: 1 }));
  add(scene, h, -360 + i * 90 + Math.random() * 30, 10, 300 + Math.random() * 60);
}

// ---------------------------------------------------------------- lighthouse with a sweeping beam
const lighthouse = new THREE.Group(); scene.add(lighthouse);
{ let spot = { x: 110, z: 10 };
  for (let a = 0; a < 96; a++) { const x = Math.cos(a / 96 * Math.PI * 2) * 100, z = 35 + Math.sin(a / 96 * Math.PI * 2) * 100, g = groundH(x, z);
    if (z < 30 && g > 3 && g < 18) { spot = { x, z }; break; } }
  lighthouse.position.set(spot.x, groundH(spot.x, spot.z) - 0.5, spot.z); }
add(lighthouse, shadow(new THREE.Mesh(new THREE.CylinderGeometry(5, 6, 3, 12), std(0x5d6168, { flatShading: true, roughness: 1 }))), 0, 0.5, 0);
for (let i = 0; i < 6; i++) add(lighthouse, shadow(new THREE.Mesh(new THREE.CylinderGeometry(3.2 - i * 0.25, 3.45 - i * 0.25, 4, 16), std(i % 2 ? 0xc0392b : 0xf2f2f2))), 0, 5 + i * 4, 0);
add(lighthouse, new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 2.6, 12), glow(0xfff2b0, 8)), 0, 29.3, 0);
add(lighthouse, new THREE.Mesh(new THREE.ConeGeometry(2.8, 2.4, 12), std(0x222222)), 0, 31.8, 0);
const beamPivot = add(lighthouse, new THREE.Group(), 0, 29.3, 0);
const beamGeo = new THREE.ConeGeometry(9, 110, 24, 1, true); beamGeo.translate(0, -55, 0); beamGeo.rotateZ(Math.PI / 2);
beamPivot.add(new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xfff1c4, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })));

// ---------------------------------------------------------------- flooded village (decor around the play area)
const WIN_GEO = new THREE.BoxGeometry(1, 0.8, 0.1), WIN_DARK = std(0x2b2f36, { roughness: 0.4 }), WIN_LIT = glow(0xffc46b, 2.2);
const houseCols = [0xe8d5b5, 0x9fc5e8, 0xf4b6c2, 0xc5e1a5, 0xffe0a3, 0xd7c4f0];
function house(x, z, flatTop, rotY = Math.random() * Math.PI, lit = false) {
  const g = new THREE.Group(); const col = houseCols[Math.floor(Math.random() * houseCols.length)];
  add(g, new THREE.Mesh(new THREE.BoxGeometry(4.4, 3, 4.4), std(col, { roughness: 0.9 })), 0, -0.6, 0);
  const win = lit ? WIN_LIT : WIN_DARK;
  add(g, new THREE.Mesh(WIN_GEO, win), 0.9, 0.35, 2.21); add(g, new THREE.Mesh(WIN_GEO, win), -0.9, 0.35, 2.21);
  if (lit) { add(g, new THREE.Mesh(WIN_GEO, win), 0.9, 0.35, -2.21); add(g, new THREE.Mesh(WIN_GEO, win), -0.9, 0.35, -2.21); }
  if (flatTop) {
    add(g, new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.3, 4.8), std(0x9a9a96)), 0, 1.05, 0);
    for (const [px, pz, w, d] of [[0, 2.3, 4.8, 0.2], [0, -2.3, 4.8, 0.2], [2.3, 0, 0.2, 4.8], [-2.3, 0, 0.2, 4.8]])
      add(g, new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, d), std(0x9a9a96)), px, 1.45, pz);
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.9, 10), std(0x1f2a33)), -1.4, 1.65, -1.4);
  } else {
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 2.4, 4), std(0x8b3a2b, { flatShading: true })); roof.rotation.y = Math.PI / 4; add(g, roof, 0, 2.1, 0);
  }
  shadow(g); g.position.set(x, 0, z); g.rotation.y = rotY; return g;
}
// villages on the river banks, windows lit for the evening
const village = new THREE.Group(); scene.add(village);
for (const sp of bankSpots(80)) {
  const h = house(sp.x, sp.z, Math.random() < 0.45, sp.face, Math.random() < 0.75);
  h.position.y = sp.h + 2.0; village.add(h);
}
const villageLights = [];
for (const sp of bankSpots(5, 150)) { const l = new THREE.PointLight(0xffb36b, 40, 45, 1.5); l.position.set(sp.x, sp.h + 4, sp.z); scene.add(l); villageLights.push(l); }

// ---------------------------------------------------------------- storm damage along the banks
// Broken trees and wrecked houses, merged into a single mesh so they cost one draw call.
{
  const parts = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  const BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 7), CONE = new THREE.ConeGeometry(0.5, 1, 4), ROCKG = new THREE.DodecahedronGeometry(0.5, 0);
  // add a part in the local frame of `base` (position + yaw + lean)
  function part(geo, color, base, lx, ly, lz, rx, ry, rz, sx, sy, sz) {
    const g = geo.clone();
    m4.compose(v.set(lx, ly, lz), q.setFromEuler(e.set(rx, ry, rz)), sc.set(sx, sy, sz)); g.applyMatrix4(m4);
    g.applyMatrix4(base);
    const n = g.attributes.position.count, c = new Float32Array(n * 3); col.setHex(color);
    const k = 0.85 + Math.random() * 0.25; for (let i = 0; i < n; i++) { c[i * 3] = col.r * k; c[i * 3 + 1] = col.g * k; c[i * 3 + 2] = col.b * k; }
    g.setAttribute("color", new THREE.BufferAttribute(c, 3)); parts.push(g);
  }
  const baseAt = (x, y, z, yaw, leanX = 0, leanZ = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(leanX, yaw, leanZ)), new THREE.Vector3(1, 1, 1));
  const R = (a, b) => a + Math.random() * (b - a);
  const BARK = 0x5b4128, WOOD = 0x8a6a45, DEADLEAF = 0x4f5a2a, ROOT = 0x4a3524;

  function brokenTree(sp) {
    const b = baseAt(sp.x, sp.h - 0.2, sp.z, sp.face + R(-0.6, 0.6));
    const kind = Math.random();
    if (kind < 0.45) {                 // snapped trunk with the top fallen towards the water
      const hgt = R(1.8, 3.6);
      part(CYL, BARK, b, 0, hgt / 2, 0, 0, 0, 0, 0.9, hgt, 0.9);
      part(CONE, WOOD, b, 0.15, hgt + 0.3, 0, 0.3, 0, 0.4, 0.7, 0.8, 0.7);                 // splintered top
      const len = R(6, 10);
      part(CYL, BARK, b, 0.4, 0.5, len / 2 + 0.6, Math.PI / 2 - 0.12, 0, 0, 0.75, len, 0.75);
      for (let i = 0; i < 3; i++) part(CYL, BARK, b, R(-1, 1), 0.9, len * R(0.5, 0.95), R(-1, 1), R(0, 3), R(0.4, 1.2), 0.18, R(1.5, 2.8), 0.18);
      part(ROCKG, DEADLEAF, b, 0.2, 1.0, len + 0.6, 0, 0, 0, R(2.2, 3.4), R(1.4, 2.2), R(2.2, 3.4));
    } else if (kind < 0.8) {           // uprooted: whole tree on its side with the root ball up
      const len = R(7, 11);
      part(ROCKG, ROOT, b, 0, 1.1, -0.3, R(0, 3), R(0, 3), 0, 2.6, 2.4, 1.4);
      for (let i = 0; i < 5; i++) part(CYL, ROOT, b, R(-1.2, 1.2), R(0.4, 2), -0.6, R(-1.2, 1.2), 0, R(-1.2, 1.2), 0.12, R(1, 2), 0.12);
      part(CYL, BARK, b, 0, 0.7, len / 2 + 0.4, Math.PI / 2, 0, 0, 0.8, len, 0.8);
      part(CONE, 0x34502a, b, 0, 1.4, len + 1.8, -Math.PI / 2, 0, 0, 3.6, 5, 3.6);           // pine crown lying down
    } else {                            // stump field: a few short broken stumps
      for (let i = 0; i < 3; i++) { const hh = R(0.6, 1.6), ox = R(-3, 3), oz = R(-3, 3);
        part(CYL, BARK, b, ox, hh / 2, oz, 0, 0, 0, R(0.6, 1), hh, R(0.6, 1));
        part(CONE, WOOD, b, ox, hh + 0.15, oz, R(-0.3, 0.3), 0, R(-0.3, 0.3), 0.5, 0.5, 0.5); }
      part(CYL, BARK, b, 0, 0.35, 2, Math.PI / 2, 0, 0.3, 0.5, R(4, 6), 0.5);
    }
  }
  const WALLS = [0xd9c6a5, 0x9ab8d6, 0xe2a9b4, 0xb5cf98, 0xe9cf92], ROOFS = [0x8b3a2b, 0x8e8e8a, 0x6d4c3d];
  function brokenHouse(sp) {
    const lean = R(-0.12, 0.12), sink = R(0.3, 1.4);
    const b = baseAt(sp.x, sp.h - sink, sp.z, sp.face + R(-0.5, 0.5), lean, R(-0.1, 0.1));
    const wc = WALLS[Math.floor(Math.random() * WALLS.length)], rc = ROOFS[Math.floor(Math.random() * ROOFS.length)];
    const W = 4.6, H = R(2.6, 3.2), T = 0.28;
    part(BOX, 0x6f6a62, b, 0, 0.15, 0, 0, 0, 0, W + 0.4, 0.3, W + 0.4);                 // floor slab
    part(BOX, wc, b, 0, H / 2, -W / 2, 0, 0, 0, W, H, T);                                 // back wall
    part(BOX, wc, b, -W / 2, H / 2, 0, 0, 0, 0, T, H, W);                                 // left wall
    const broken = R(0.8, 1.6);                                                           // right wall: smashed, jagged
    part(BOX, wc, b, W / 2, broken / 2, -W / 4, 0, 0, 0, T, broken, W / 2);
    part(BOX, wc, b, W / 2, broken * 0.4, W / 4, 0, 0, R(-0.2, 0.2), T, broken * 0.8, W / 2 - 0.4);
    part(BOX, wc, b, -W / 4, H * 0.35, W / 2, 0, 0, 0, W / 2, H * 0.7, T);                 // half of the front wall
    part(BOX, 0x22262b, b, -W / 4, H * 0.45, W / 2 + 0.05, 0, 0, 0, 0.9, 0.8, 0.06);      // dark window
    if (Math.random() < 0.5) part(BOX, rc, b, 0.6, H * 0.6, 0.4, R(0.35, 0.6), R(-0.3, 0.3), R(-0.4, 0.4), W + 0.6, 0.28, W * 0.8);   // collapsed roof slab
    else { part(CONE, rc, b, W / 2 + 2.2, 1.0, 1.2, R(-0.9, -0.6), Math.PI / 4, R(0.3, 0.8), W * 0.75, 2.4, W * 0.75); }              // roof slid off
    for (let i = 0; i < 9; i++) {                                                          // rubble and planks
      const isPlank = Math.random() < 0.5;
      part(BOX, isPlank ? WOOD : (Math.random() < 0.5 ? wc : 0x7d776e), b, R(-3.5, 4.5), R(0.1, 0.5), R(-3, 4.5), R(-0.5, 0.5), R(0, 3), R(-0.5, 0.5),
        isPlank ? R(1.2, 2.6) : R(0.4, 0.9), isPlank ? 0.1 : R(0.3, 0.6), isPlank ? 0.25 : R(0.4, 0.8));
    }
  }
  for (const sp of shoreSpots(150, 16)) (Math.random() < 0.62 ? brokenTree : brokenHouse)(sp);
  const geo = mergeGeometries(parts.map((g) => { if (g.index) g = g.toNonIndexed(); g.deleteAttribute("uv"); return g; }));
  const wreck = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }));
  wreck.castShadow = true; wreck.receiveShadow = true; scene.add(wreck);
}

// ---------------------------------------------------------------- Mira's boat
export const boat = new THREE.Group();
export const boatVis = new THREE.Group(); boat.add(boatVis); scene.add(boat);
const engineParts = [], hullPlates = [];
let searchLight, searchBeam;
export let miraOnBoat = null;
{
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, -3.9); hullShape.quadraticCurveTo(1.45, -2.4, 1.4, 0); hullShape.lineTo(1.32, 2.7); hullShape.lineTo(-1.32, 2.7); hullShape.lineTo(-1.4, 0); hullShape.quadraticCurveTo(-1.45, -2.4, 0, -3.9);
  const ext = (shape, depth, bevel) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 16 }); g.rotateX(Math.PI / 2); return g; };
  const hull = new THREE.Mesh(ext(hullShape, 1.25, 0.12), std(0xff6d12, { roughness: 0.45, metalness: 0.05 })); hull.position.y = 1.35; boatVis.add(hull);
  const stripe = new THREE.Mesh(ext(hullShape, 0.18, 0.13), std(0xffffff, { roughness: 0.4 })); stripe.position.y = 1.32; stripe.scale.set(1.015, 1, 1.005); boatVis.add(stripe);
  const keel = new THREE.Mesh(ext(hullShape, 0.25, 0.1), std(0x16324a, { roughness: 0.5 })); keel.position.y = 0.32; keel.scale.set(0.97, 1, 0.98); boatVis.add(keel);
  const deck = new THREE.Mesh(ext(hullShape, 0.06, 0), std(0xb78a5a, { roughness: 0.8 })); deck.position.y = 1.44; deck.scale.set(0.88, 1, 0.9); boatVis.add(deck);
  // cabin with glass windshield
  add(boatVis, new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.1, 1.5), std(0xf4f4f4, { roughness: 0.35 })), 0, 2.0, 0.7);
  add(boatVis, new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.12, 1.7), std(0x1f3b57, { roughness: 0.4 })), 0, 2.6, 0.7);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.7, 0.06), std(0x9fd8ff, { roughness: 0.05, metalness: 0.9, transparent: true, opacity: 0.55 }));
  glass.rotation.x = -0.3; add(boatVis, glass, 0, 2.15, -0.12);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.12, 8, 20), std(0xff3b30, { roughness: 0.5 })); ring.rotation.y = Math.PI / 2; add(boatVis, ring, 0.98, 2.0, 0.7);
  // railings
  const railMat = std(0xdfe6ec, { metalness: 0.8, roughness: 0.25 });
  for (const s of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 2.15, -3.5), new THREE.Vector3(s * 1.1, 2.15, -2.2), new THREE.Vector3(s * 1.25, 2.15, -0.3)]);
    boatVis.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.04, 6), railMat));
    for (const z of [-2.2, -1.2, -0.3]) add(boatVis, new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.7, 6), railMat), s * (z < -2 ? 1.1 : 1.22), 1.8, z);
  }
  // outboard motor and propeller
  add(boatVis, new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.1, 0.9), std(0x22262b, { roughness: 0.35, metalness: 0.3 })), 0, 1.6, 3.05);
  add(boatVis, new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.2, 0.3), std(0x22262b)), 0, 0.6, 3.2);
  for (let i = 0; i < 2; i++) { const e = add(boatVis, new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.95, 0.7), std(0x3a3f45, { metalness: 0.4, roughness: 0.3 })), i ? 0.85 : -0.85, 1.55, 3.0); e.visible = false; engineParts.push(e); }
  for (const s of [-1, 1]) { const p = add(boatVis, new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.7, 4.6), std(0xb0b8c0, { metalness: 0.8, roughness: 0.25 })), s * 1.47, 0.95, 0.2); p.visible = false; hullPlates.push(p); }
  // Mira: yellow raincoat, hood, Arjun's glowing green head rig
  miraOnBoat = makeCharacter("mira", { scale: 1.2 }); miraOnBoat.rotation.y = Math.PI; add(boatVis, miraOnBoat, 0, 1.44, 2.05); setPose(miraOnBoat, "steer");
  // flag
  add(boatVis, new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2, 6), railMat), 0.6, 3.6, 1.2);
  add(boatVis, new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.5), std(0x3ddc84, { side: THREE.DoubleSide })), 1.0, 4.3, 1.2);
  // searchlight (used in fog and at night)
  add(boatVis, new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.35, 12), glow(0xfff4d0, 5)), 0, 2.85, 0.1).rotation.x = Math.PI / 2;
  searchLight = new THREE.SpotLight(0xfff1d0, 0, 70, 0.42, 0.7, 1.6); searchLight.position.set(0, 2.9, 0); boatVis.add(searchLight);
  searchLight.target.position.set(0, 0, -30); boatVis.add(searchLight.target);
  const bg = new THREE.ConeGeometry(6, 34, 24, 1, true); bg.translate(0, -17, 0); bg.rotateX(Math.PI / 2 - 0.12);
  searchBeam = add(boatVis, new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: 0xfff4d6, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })), 0, 2.85, 0.1);
  shadow(boatVis);
}
const SEAT_POS = [[-0.6, -1.2], [0.6, -1.2], [-0.6, -2.2], [0.6, -2.2], [-0.55, -0.4], [0.55, -0.4]];
const shirtCols = [0x4aa3ff, 0xe84393, 0x00b894, 0xfdcb6e, 0x6c5ce7, 0xe17055];
export const seatModels = SEAT_POS.map(([x, z], i) => {
  const g = new THREE.Group();
  add(g, new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.5, 4, 10), std(shirtCols[i])), 0, 1.95, 0);
  add(g, new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), std(0xa0704f)), 0, 2.6, 0);
  // orange life jacket
  add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.35, 10), std(0xff8a1f)), 0, 2.05, 0);
  g.position.set(x, 0, z); g.visible = false; shadow(g); boatVis.add(g); return g;
});
export function showUpgrades(up) {
  engineParts.forEach((e, i) => (e.visible = up.engine > i));
  hullPlates.forEach((p) => (p.visible = up.hull > 0));
}

// ---------------------------------------------------------------- per-chapter atmosphere
export function setAtmosphere(level) {
  const a = level.atmo;
  scene.fog.color.setHex(a.fogColor); scene.fog.density = a.fogDensity;
  renderer.toneMappingExposure = a.exposure;
  rainAmount = a.rain; thunder = a.thunder || null; nextFlash = thunder ? thunder[0] * 0.4 + Math.random() * thunder[0] * 0.5 : 0;
  const u = sky.material.uniforms;
  u.turbidity.value = a.turbidity; u.rayleigh.value = a.rayleigh; u.mieCoefficient.value = 0.006; u.mieDirectionalG.value = 0.85;
  sun.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - a.sunElevation), THREE.MathUtils.degToRad(a.sunAzimuth));
  u.sunPosition.value.copy(sun);
  sunLight.intensity = a.sunIntensity; sunLight.color.setHex(a.sunColor || 0xffb27a); hemi.intensity = a.hemi;
  stars.material.opacity = a.stars || 0; stars.visible = (a.stars || 0) > 0;
  waveScale = a.waves; waterUniforms.uScale.value = a.waves;
  sky.visible = a.showSky;
  scene.background = a.showSky ? null : new THREE.Color(a.fogColor);
  // environment map from the sky, for reflections on the boat
  if (envRT) envRT.dispose();
  const envScene = new THREE.Scene(); const s2 = new Sky(); s2.scale.setScalar(1000); s2.material.uniforms = THREE.UniformsUtils.clone(u); envScene.add(s2);
  if (!a.showSky) envScene.background = new THREE.Color(a.fogColor);
  envRT = pmrem.fromScene(envScene); scene.environment = envRT.texture;
  waterMat.color.setHex(a.waterColor); farWater.material.color.setHex(a.waterColor);
  waterUniforms.uDeep.value.setHex(a.waterColor).multiplyScalar(0.75); waterUniforms.uShallow.value.setHex(a.shallowColor || 0x2a8f8f);
  searchLight.intensity = a.searchlight === 2 ? 14 : a.searchlight ? 30 : 0; searchBeam.visible = !!a.searchlight; searchBeam.material.opacity = a.searchlight === 2 ? 0.07 : 0.04;
  bloom.strength = a.bloom; lighthouse.visible = a.showSky;
}

// ---------------------------------------------------------------- level building
const levelRoot = new THREE.Group(); scene.add(levelRoot);
const rnd = (a, b) => a + Math.random() * (b - a);
const farFrom = (x, z, list, d) => list.every((p) => Math.hypot(p.x - x, p.z - z) > d);
const skinCols = [0x8d5a3b, 0x9c6a48, 0x6e4630, 0xb07a55];

function makePerson(x, z, distress) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  const h = house(0, 0, true, Math.random() * Math.PI, Math.random() < 0.5); h.position.set(0, 0, 0); g.add(h);
  const body = new THREE.Group(); body.position.y = 1.35; g.add(body);
  const shirt = shirtCols[Math.floor(Math.random() * shirtCols.length)], skin = skinCols[Math.floor(Math.random() * skinCols.length)];
  add(body, new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.6, 4, 8), std(0x2d3436)), -0.18, 0.45, 0);
  add(body, new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.6, 4, 8), std(0x2d3436)), 0.18, 0.45, 0);
  add(body, new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.6, 6, 12), std(shirt)), 0, 1.3, 0);
  add(body, new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), std(skin)), 0, 2.05, 0);
  add(body, new THREE.Mesh(new THREE.SphereGeometry(0.31, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2.2), std(0x1b1b1b)), 0, 2.1, 0);
  const armR = new THREE.Group(); armR.position.set(0.42, 1.6, 0); body.add(armR);
  add(armR, new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.6, 4, 8), std(skin)), 0, 0.4, 0);
  const armL = new THREE.Group(); armL.position.set(-0.42, 1.6, 0); body.add(armL);
  add(armL, new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.6, 4, 8), std(skin)), 0, 0.4, 0);
  shadow(body);
  // flag pole with a blinking red beacon
  add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 6, 6), std(0xdddddd, { metalness: 0.6, roughness: 0.3 })), 1.6, 4.2, -1.2);
  const flag = add(g, new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.1, 8, 1), std(0xff2d2d, { side: THREE.DoubleSide, emissive: 0x550000 })), 2.5, 6.4, -1.2);
  const beacon = add(g, new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), glow(0xff3030, 6)), 1.6, 7.35, -1.2);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const ring = add(g, new THREE.Mesh(new THREE.RingGeometry(6.3, 6.8, 64), ringMat), 0, 0.2, 0); ring.rotation.x = -Math.PI / 2;
  const prog = add(g, new THREE.Mesh(new THREE.CircleGeometry(6.3, 64), new THREE.MeshBasicMaterial({ color: 0x3ddc84, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })), 0, 0.18, 0);
  prog.rotation.x = -Math.PI / 2; prog.scale.set(0.001, 0.001, 0.001);
  const bar = new THREE.Group(); bar.position.y = 4.6; g.add(bar);
  bar.add(new THREE.Mesh(new THREE.PlaneGeometry(2.7, 0.38), new THREE.MeshBasicMaterial({ color: 0x0b0f14, transparent: true, opacity: 0.85 })));
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 0.24), new THREE.MeshBasicMaterial({ color: 0xffd166, toneMapped: false })); fill.position.z = 0.01; bar.add(fill);
  bar.visible = !!distress;
  levelRoot.add(g);
  const total = distress ? rnd(distress[0], distress[1]) : Infinity;
  return { g, x, z, house: h, body, arm: armR, armL, flag, beacon, ring, prog, bar, fill, distress: total, total, board: 0, state: "waiting", warned: false, nextWhistle: Math.random() * 3 };
}

function rock() {
  const geo = new THREE.IcosahedronGeometry(2.6, 1); const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i); v.multiplyScalar(0.8 + Math.random() * 0.4); v.y *= 0.75; p.setXYZ(i, v.x, v.y, v.z); }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, std(0x5f646b, { flatShading: true, roughness: 1 })); m.castShadow = true; return m;
}
function log() {
  const geo = new THREE.CylinderGeometry(0.55, 0.6, 5.5, 10); geo.rotateZ(Math.PI / 2);
  const m = new THREE.Mesh(geo, [std(0x5a3a1e, { roughness: 1 }), std(0xc9a36b), std(0xc9a36b)]); m.castShadow = true; return m;
}
const foamRingMat = new THREE.MeshBasicMaterial({ color: 0x9fb3bf, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false });

// Places people far apart along the rivers and lakes; hazards and crates in the channels.
export function buildLevel(level) {
  levelRoot.clear();
  const people = [], hazards = [], crates = [], spots = [];
  const pts = RIVER_POINTS.slice().sort(() => Math.random() - 0.5);
  const inRange = (p) => p.z <= level.zMax && p.z >= level.zMin;
  const tryPlace = (minGap, minDock) => {
    for (const p of pts) {
      if (people.length >= level.people) return;
      if (!inRange(p)) continue;
      const off = (Math.random() - 0.5) * p.w * 0.35, x = p.x + off, z = p.z + off * 0.5;
      if (!isWater(x, z, 3) || !isWater(x + 5, z, 0) || !isWater(x - 5, z, 0) || !isWater(x, z + 5, 0) || !isWater(x, z - 5, 0)) continue;
      if (DOCKS.some((d) => Math.hypot(x - d.x, z - d.z) < minDock)) continue;
      if (!farFrom(x, z, spots, minGap)) continue;
      spots.push({ x, z }); people.push(makePerson(x, z, level.distress));
    }
  };
  tryPlace(level.gap, 45); tryPlace(level.gap * 0.6, 35);   // relax the spacing only if needed
  const avoid = spots.concat(DOCKS.map((d) => ({ x: d.x, z: d.z })), [{ x: 0, z: 55 }]);
  for (const p of pts) {
    if (hazards.length >= level.hazards) break;
    const x = p.x + (Math.random() - 0.5) * p.w * 0.6, z = p.z + (Math.random() - 0.5) * p.w * 0.3;
    if (z > level.zMax + 40 || !isWater(x, z, 1.5) || !farFrom(x, z, avoid, 18) || !farFrom(x, z, hazards, 14)) continue;
    const isRock = hazards.length % level.rockEvery === 0;
    const m = isRock ? rock() : log();
    m.position.set(x, isRock ? 0.4 : 0.25, z); m.rotation.y = Math.random() * Math.PI; if (isRock) m.rotation.x = Math.random() * 0.4;
    levelRoot.add(m);
    const fr = new THREE.Mesh(new THREE.RingGeometry(isRock ? 2.8 : 2.4, isRock ? 3.6 : 3.1, 32), foamRingMat); fr.rotation.x = -Math.PI / 2; fr.position.set(x, 0.12, z); levelRoot.add(fr);
    hazards.push({ m, fr, x, z, r: isRock ? 2.8 : 2.3, dmg: isRock ? 20 : 10, rock: isRock, phase: Math.random() * 6 });
  }
  for (const p of pts) {
    if (crates.length >= level.crates) break;
    const x = p.x + (Math.random() - 0.5) * p.w * 0.5, z = p.z;
    if (!inRange(p) || !isWater(x, z, 1.5) || !farFrom(x, z, avoid, 14) || !farFrom(x, z, hazards, 8) || !farFrom(x, z, crates, 40)) continue;
    const m = new THREE.Group();
    add(m, new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.4), std(0xd9a441, { roughness: 0.8 })));
    add(m, new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.25, 1.45), std(0x7a5232)), 0, 0.45, 0);
    add(m, new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.25, 1.45), std(0x7a5232)), 0, -0.45, 0);
    add(m, new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), glow(0xfff3a0, 2.5)), 0, 1.15, 0);
    shadow(m); m.position.set(x, 0.6, z); levelRoot.add(m);
    crates.push({ m, x, z, taken: false });
  }
  // drifting debris for atmosphere (no collision)
  for (let i = 0; i < 160; i++) {
    const p = pts[i % pts.length], x = p.x + (Math.random() - 0.5) * p.w * 0.8, z = p.z + (Math.random() - 0.5) * 6;
    if (!isWater(x, z, 0.5)) continue;
    const d = new THREE.Mesh(new THREE.BoxGeometry(rnd(0.8, 2.2), 0.12, rnd(0.25, 0.5)), std(i % 3 ? 0x6b4a2b : 0x8a8f96));
    d.position.set(x, 0.1, z); d.rotation.y = Math.random() * Math.PI; d.userData.ph = Math.random() * 6; levelRoot.add(d); debris.push(d);
  }
  return { people, hazards, crates };
}
const debris = [];

// ---------------------------------------------------------------- per-frame environment update and rendering
let fpsAcc = 0, fpsN = 0, lowStrike = 0;
export function updateWorld(dt, t, focus) {
  simT = t; waterUniforms.uTime.value = t;
  if (miraOnBoat) animateCharacter(miraOnBoat, t, dt);
  water.position.set(Math.round(camera.position.x / WATER_CELL) * WATER_CELL, 0, Math.round(camera.position.z / WATER_CELL) * WATER_CELL);
  sky.position.copy(camera.position); stars.position.copy(camera.position);
  for (const d of debris) d.position.y = waveH(d.position.x, d.position.z, t) + 0.08;
  // sun shadow follows the boat
  sunLight.position.set(focus.x + sun.x * 120, Math.max(30, sun.y * 120), focus.z + sun.z * 120); sunLight.target.position.copy(focus);
  foam.update(dt); spray.update(dt);
  // dock rings pulse outward
  const k = (t * 0.6) % 1, k2 = (t * 0.6 + 0.5) % 1;
  for (const f of dockFx) {
    if (f.raft) { f.raft.position.y = waveH(f.raft.position.x, f.raft.position.z, t) * 0.6; f.raft.rotation.z = Math.sin(t * 1.3) * 0.03; continue; }
    f.a.scale.setScalar(0.6 + k * 0.6); f.a.material.opacity = 0.6 * (1 - k);
    f.b.scale.setScalar(0.6 + k2 * 0.6); f.b.material.opacity = 0.6 * (1 - k2);
  }
  beamPivot.rotation.y = t * 0.6;
  for (const f of fires) { const fl = 0.8 + Math.random() * 0.4; f.light.intensity = 30 * fl; f.flame.scale.set(1, fl, 1); }
  // rain follows the camera
  rain.visible = rainAmount > 0;
  if (rain.visible) {
    const n = Math.floor(RAIN_N * rainAmount), cx = camera.position.x, cz = camera.position.z;
    for (let i = 0; i < RAIN_N; i++) {
      const o = i * 3; rainDrop[o + 1] -= 38 * dt; if (rainDrop[o + 1] < 0) rainDrop[o + 1] += 45;
      const x = cx + rainDrop[o], y = i < n ? rainDrop[o + 1] : -50, z = cz + rainDrop[o + 2];
      rainPos.set([x, y, z, x + 0.25, y + 1.3, z], i * 6);
    }
    rainGeo.attributes.position.needsUpdate = true;
  }
  // lightning
  if (thunder) {
    nextFlash -= dt;
    if (nextFlash <= 0) {
      flashT = 0.55; nextFlash = thunder[0] + Math.random() * (thunder[1] - thunder[0]);
      // a jagged bolt over the mountains, somewhere ahead of the camera
      const ang = Math.random() * Math.PI * 2, dist = 160 + Math.random() * 160;
      const gx = camera.position.x + Math.cos(ang) * dist, gz = camera.position.z + Math.sin(ang) * dist, gy = Math.max(0, groundH(gx, gz));
      const pts = []; let x = gx + (Math.random() - 0.5) * 40, z = gz + (Math.random() - 0.5) * 40;
      for (let i = 0; i <= 12; i++) { const y = 260 - (i / 12) * (260 - gy); pts.push(new THREE.Vector3(x, y, z)); x += (Math.random() - 0.5) * 24; z += (Math.random() - 0.5) * 24; }
      pts[pts.length - 1].set(gx, gy, gz);
      if (bolt) { scene.remove(bolt); bolt.geometry.dispose(); }
      bolt = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.1), 60, 0.9, 5),
        new THREE.MeshBasicMaterial({ color: 0xe8f0ff, fog: false, toneMapped: false, transparent: true }));
      bolt.material.color.multiplyScalar(4); scene.add(bolt); boltT = 0.35;
      const delay = 600 + dist * 6;                       // sound travels slower than light
      setTimeout(() => sfx.thunder && sfx.thunder(), delay);
    }
  }
  if (boltT > 0) { boltT -= dt; bolt.visible = boltT > 0.22 || (boltT < 0.15 && boltT > 0.08); if (boltT <= 0) bolt.visible = false; }
  if (flashT > 0) { flashT -= dt; flashLight.intensity = (flashT > 0.42 || (flashT < 0.3 && flashT > 0.2)) ? 5 : 0; } else flashLight.intensity = 0;
}
window.__lastlightStrike = () => { nextFlash = 0; };   // debug helper for testing
export function strike() { nextFlash = 0; }
// live weather change without rebuilding the sky (used for the eye of the storm)
export function setWeatherLive(rain, thun, waves) {
  rainAmount = rain; thunder = thun; nextFlash = thun ? thun[0] : 0; waveScale = waves; waterUniforms.uScale.value = waves;
}
// Eye-gaze searchlight (Intel mode): yaw in radians relative to the boat, + = left. Smoothly follows the eyes.
let beamYaw = 0;
export function aimSearchlight(yaw, dt) {
  beamYaw += (yaw - beamYaw) * Math.min(1, dt * 8);
  searchBeam.rotation.y = beamYaw;
  searchLight.target.position.set(-Math.sin(beamYaw) * 30, 0, -Math.cos(beamYaw) * 30);
  return beamYaw;
}
export function setDockMarkers(v) { for (const f of dockFx) { if (f.a) { f.a.visible = v; f.b.visible = v; f.beam.visible = v; } } }
export function sparks(p, n = 14) { for (let i = 0; i < n; i++) spray.emit(p.x, p.y, p.z, (Math.random() - 0.5) * 5, 2 + Math.random() * 4, (Math.random() - 0.5) * 5, 0.5 + Math.random() * 0.4, 1, 0.6, 0.15); }
export { lighthouse, house as makeHouse, std as stdMat, glow as glowMat };
export function hitFlash(v) { vignette.uniforms.flash.value = Math.max(vignette.uniforms.flash.value, v); }

// Automatic quality fallback: if the game runs below ~28 fps for a while, switch to the light renderer.
export function renderWorld(dt) {
  vignette.uniforms.flash.value = Math.max(0, vignette.uniforms.flash.value - dt * 2.2);
  if (quality === "high") {
    composer.render(dt);
    fpsAcc += dt; fpsN++;
    if (fpsAcc > 3) { if (fpsN / fpsAcc < 28) lowStrike++; else lowStrike = 0; fpsAcc = 0; fpsN = 0; if (lowStrike >= 2 && params.get("quality") !== "high") setQuality("low"); }
  } else renderer.render(scene, camera);
}
