// River-valley terrain: a large heightmap with terraced mountains, a river network
// and lakes the boat can travel through. Heights are precomputed on a grid so
// collision queries (groundH) are fast.
import * as THREE from "three";

// ---------------------------------------------------------------- seeded gradient noise
let seed = 1337;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const perm = new Uint8Array(512);
{ const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) perm[i] = p[i & 255]; }
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
function grad(h, x, y) { const g = h & 7, u = g < 4 ? x : y, v = g < 4 ? y : x; return ((g & 1) ? -u : u) + ((g & 2) ? -v : v); }
export function noise(x, y) {
  const X = Math.floor(x) & 255, Y = Math.floor(y) & 255; x -= Math.floor(x); y -= Math.floor(y);
  const u = fade(x), v = fade(y), a = perm[X] + Y, b = perm[X + 1] + Y;
  const l1 = grad(perm[a], x, y) + u * (grad(perm[b], x - 1, y) - grad(perm[a], x, y));
  const l2 = grad(perm[a + 1], x, y - 1) + u * (grad(perm[b + 1], x - 1, y - 1) - grad(perm[a + 1], x, y - 1));
  return (l1 + v * (l2 - l1)) * 0.7;   // roughly -1..1
}
function fbm(x, y, oct) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { s += a * noise(x * f, y * f); f *= 2; a *= 0.5; } return s; }
function ridged(x, y, oct) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { const n = 1 - Math.abs(noise(x * f, y * f)); s += a * n * n; f *= 2.1; a *= 0.5; } return s; }
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- rivers and lakes (x, z in metres)
export const MAP = { x0: -520, x1: 520, z0: -940, z1: 80 };
const RIVERS = [
  { w: 40, pts: [[0, 75], [5, 0], [-30, -90], [-45, -170], [-10, -260], [35, -350], [20, -450], [-25, -545]] },
  { w: 32, pts: [[-45, -170], [-120, -205], [-200, -265], [-250, -370]] },
  { w: 32, pts: [[5, 0], [90, -55], [170, -125], [215, -225], [290, -300]] },
  { w: 30, pts: [[35, -350], [115, -400], [170, -485]] },
  { w: 28, pts: [[-10, -260], [-95, -320], [-120, -430]] },
];
export const LAKES = [[0, 35, 88], [-25, -560, 58], [-255, -385, 50], [300, -312, 50], [175, -498, 44], [-45, -170, 42], [-125, -445, 40]];
const SEGS = [];      // [ax, az, bx, bz, halfWidth]
export const RIVER_POINTS = [];   // centreline samples for placing people, hazards and crates
for (const r of RIVERS) {
  const curve = new THREE.CatmullRomCurve3(r.pts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const pts = curve.getSpacedPoints(Math.ceil(curve.getLength() / 6));
  for (let i = 0; i < pts.length - 1; i++) SEGS.push([pts[i].x, pts[i].z, pts[i + 1].x, pts[i + 1].z, r.w / 2]);
  for (const p of pts) RIVER_POINTS.push({ x: p.x, z: p.z, w: r.w });
}
for (const [x, z, rad] of LAKES) for (let i = 0; i < 18; i++) { const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * rad * 0.7; RIVER_POINTS.push({ x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, w: rad }); }

// signed distance to the water's edge: negative = in the water
function channel(x, z) {
  let d = 1e9;
  for (const [ax, az, bx, bz, hw] of SEGS) {
    const vx = bx - ax, vz = bz - az, wx = x - ax, wz = z - az;
    const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / (vx * vx + vz * vz)));
    const dd = Math.hypot(wx - vx * t, wz - vz * t) - hw * (1 + 0.15 * noise(x * 0.03, z * 0.03));
    if (dd < d) d = dd;
  }
  for (const [lx, lz, r] of LAKES) { const dd = Math.hypot(x - lx, z - lz) - r * (1 + 0.12 * noise(x * 0.04 + 5, z * 0.04)); if (dd < d) d = dd; }
  return d;
}

function rawHeight(x, z) {
  const c = channel(x, z);
  if (c < 0) return Math.max(-6, -1 + c * 0.35);
  const n = fbm(x * 0.0045, z * 0.0045, 5) * 0.5 + 0.5;
  const r = ridged(x * 0.006 + 31, z * 0.006 - 7, 4);
  let mount = 14 + Math.pow(Math.max(0, n), 1.5) * 60 + r * 55;
  const edge = Math.max(Math.abs(x) / 520, -z / 940);           // taller walls near the edge of the map
  mount += smooth(0.75, 1, edge) * 60;
  mount *= 1 - smooth(30, 78, z) * 0.85;                        // low land near the southern shore
  const bank = smooth(0, 46, c);
  let h = Math.min(c * 0.3, 2.2) + bank * bank * mount;
  if (h > 3) {                                                   // Minecraft-like terraces
    const step = 5, f = h / step, fl = Math.floor(f), fr = f - fl;
    h = h * 0.25 + (fl * step + step * smooth(0.78, 1, fr)) * 0.75;
  }
  return h;
}

// ---------------------------------------------------------------- precomputed height grid
const CELL = 4;
const NX = Math.round((MAP.x1 - MAP.x0) / CELL) + 1, NZ = Math.round((MAP.z1 - MAP.z0) / CELL) + 1;
const H = new Float32Array(NX * NZ);
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) H[j * NX + i] = rawHeight(MAP.x0 + i * CELL, MAP.z0 + j * CELL);

export function groundH(x, z) {
  const fx = (x - MAP.x0) / CELL, fz = (z - MAP.z0) / CELL;
  if (fx < 0 || fz < 0 || fx >= NX - 1 || fz >= NZ - 1) return 80;
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, o = j * NX + i;
  return (H[o] * (1 - u) + H[o + 1] * u) * (1 - v) + (H[o + NX] * (1 - u) + H[o + NX + 1] * u) * v;
}
export const isWater = (x, z, margin = 0) => groundH(x, z) < -0.8 - margin;

// ---------------------------------------------------------------- terrain mesh with height/slope colours
export function makeTerrainMesh() {
  const geo = new THREE.PlaneGeometry(MAP.x1 - MAP.x0, MAP.z1 - MAP.z0, NX - 1, NZ - 1);
  geo.rotateX(-Math.PI / 2); geo.translate((MAP.x0 + MAP.x1) / 2, 0, (MAP.z0 + MAP.z1) / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
  const sand = new THREE.Color(0xcdb27a), grass = new THREE.Color(0x4f8a36), grass2 = new THREE.Color(0x6e9a40),
    rock = new THREE.Color(0x857f76), rock2 = new THREE.Color(0x6a6660), snow = new THREE.Color(0xe9eef3), mud = new THREE.Color(0x3b3428), c = new THREE.Color();
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k), z = pos.getZ(k), h = groundH(x, z); pos.setY(k, h);
    const slope = Math.hypot(groundH(x + 3, z) - groundH(x - 3, z), groundH(x, z + 3) - groundH(x, z - 3)) / 6;
    const n = noise(x * 0.05, z * 0.05) * 0.5 + 0.5;
    if (h < -0.5) c.copy(mud);
    else if (h < 2.2) c.copy(sand).lerp(grass, smooth(1, 2.2, h));
    else c.copy(grass).lerp(grass2, n);
    if (h > 2.2) c.lerp(n > 0.5 ? rock : rock2, smooth(0.45, 0.9, slope));
    if (h > 80) c.lerp(snow, smooth(80, 105, h + n * 10) * (1 - smooth(0.9, 1.4, slope)));
    col.set([c.r, c.g, c.b], k * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }));
  mesh.receiveShadow = true;
  return mesh;
}

// Pine forest on gentle slopes (one instanced mesh, cheap to draw).
export function makeForest(count = 2200) {
  const g = new THREE.ConeGeometry(2.2, 7, 6); g.translate(0, 3.5, 0);
  const merged = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.9 }), count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
  let n = 0;
  for (let tries = 0; n < count && tries < count * 20; tries++) {
    const x = MAP.x0 + rand() * (MAP.x1 - MAP.x0), z = MAP.z0 + rand() * (MAP.z1 - MAP.z0 - 20), h = groundH(x, z);
    if (h < 3 || h > 75) continue;
    const slope = Math.hypot(groundH(x + 3, z) - groundH(x - 3, z), groundH(x, z + 3) - groundH(x, z - 3)) / 6;
    if (slope > 0.8 || noise(x * 0.02, z * 0.02) < -0.15) continue;
    const sc = 0.7 + rand() * 0.9;
    m.compose(p.set(x, h - 0.3, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6), s.set(sc, sc * (0.9 + rand() * 0.5), sc));
    merged.setMatrixAt(n, m); merged.setColorAt(n, c.setHSL(0.3 + rand() * 0.06, 0.45, 0.16 + rand() * 0.1)); n++;
  }
  merged.count = n; merged.instanceMatrix.needsUpdate = true; merged.castShadow = false;
  return merged;
}

// Points on dry land close to a river bank (for village houses).
export function bankSpots(count, minGap = 22) {
  const out = [];
  for (let tries = 0; out.length < count && tries < 20000; tries++) {
    const rp = RIVER_POINTS[Math.floor(rand() * RIVER_POINTS.length)];
    const a = rand() * Math.PI * 2, d = rp.w / 2 + 6 + rand() * 14;
    const x = rp.x + Math.cos(a) * d, z = rp.z + Math.sin(a) * d, h = groundH(x, z);
    if (h < 0.6 || h > 7 || z > 50) continue;
    if (out.some((o) => Math.hypot(o.x - x, o.z - z) < minGap)) continue;
    out.push({ x, z, h, face: Math.atan2(rp.x - x, rp.z - z) });
  }
  return out;
}

// Top-down picture of the map for the minimap.
export function makeMapCanvas(px = 512) {
  const w = px, h = Math.round(px * (MAP.z1 - MAP.z0) / (MAP.x1 - MAP.x0));
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const ctx = cv.getContext("2d"), img = ctx.createImageData(w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = MAP.x0 + (i / w) * (MAP.x1 - MAP.x0), z = MAP.z0 + (j / h) * (MAP.z1 - MAP.z0), g = groundH(x, z), o = (j * w + i) * 4;
    if (g < -0.8) { img.data[o] = 40; img.data[o + 1] = 110; img.data[o + 2] = 170; }
    else { const k = Math.min(1, g / 90); img.data[o] = 60 + k * 120; img.data[o + 1] = 80 + k * 90; img.data[o + 2] = 50 + k * 100; }
    img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0); return cv;
}

// Terrain height as a texture, so the water shader knows how deep the water is.
export function makeDepthTexture() {
  const data = new Uint8Array(NX * NZ * 4);
  for (let k = 0; k < NX * NZ; k++) { const v = Math.max(0, Math.min(1, (H[k] + 8) / 12)) * 255; data[k * 4] = v; data[k * 4 + 3] = 255; }
  const tex = new THREE.DataTexture(data, NX, NZ, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  return tex;
}

// Points right at the water's edge (for storm damage along the banks).
export function shoreSpots(count, minGap = 14) {
  const out = [];
  for (let tries = 0; out.length < count && tries < 40000; tries++) {
    const rp = RIVER_POINTS[Math.floor(rand() * RIVER_POINTS.length)];
    const a = rand() * Math.PI * 2, d = rp.w / 2 + rand() * 12;
    const x = rp.x + Math.cos(a) * d, z = rp.z + Math.sin(a) * d, h = groundH(x, z);
    if (h < 0.15 || h > 6 || z > 35) continue;
    if (out.some((o) => Math.hypot(o.x - x, o.z - z) < minGap)) continue;
    out.push({ x, z, h, face: Math.atan2(rp.x - x, rp.z - z) });
  }
  return out;
}
