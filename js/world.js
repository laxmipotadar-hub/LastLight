// The 3D world: renderer, sea, shore camp, Mira's boat, and level objects.
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";
export { THREE };

export const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById("game"), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
export const scene = new THREE.Scene();
scene.background = new THREE.Color(0x56708a);
scene.fog = new THREE.Fog(0x56708a, 70, 230);
export const camera = new THREE.PerspectiveCamera(60, 1, 0.5, 600);
scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x1d2b38, 1.0));
const sun = new THREE.DirectionalLight(0xffffff, 1.2); sun.position.set(40, 80, 30); scene.add(sun);

function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener("resize", resize); resize();

export function setAtmosphere(level) {
  scene.background.setHex(level.sky);
  scene.fog.color.setHex(level.fog.color); scene.fog.near = level.fog.near; scene.fog.far = level.fog.far;
}

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.8, ...extra });

// ---------------------------------------------------------------- sea
const seaGeo = new THREE.PlaneGeometry(520, 520, 90, 90); seaGeo.rotateX(-Math.PI / 2);
const sea = new THREE.Mesh(seaGeo, new THREE.MeshStandardMaterial({ color: 0x1f6491, flatShading: true, roughness: 0.35, metalness: 0.1 }));
scene.add(sea);
const seaBase = Float32Array.from(seaGeo.attributes.position.array);
export function waveH(x, z, t) {
  return Math.sin(x * 0.07 + t * 1.1) * 0.35 + Math.cos(z * 0.06 + t * 1.4) * 0.3 + Math.sin((x + z) * 0.11 + t * 2.0) * 0.12;
}
let seaFrame = 0;
export function animateSea(t) {
  if ((seaFrame++ & 1) === 1) return;             // update every other frame
  const p = seaGeo.attributes.position.array;
  for (let i = 0; i < p.length; i += 3) p[i + 1] = waveH(seaBase[i], seaBase[i + 2], t);
  seaGeo.attributes.position.needsUpdate = true; seaGeo.computeVertexNormals();
}

// ---------------------------------------------------------------- shore, dock, relief camp
export const DOCK = new THREE.Vector3(0, 0, 70);
const shore = new THREE.Mesh(new THREE.BoxGeometry(520, 2, 120), mat(0xd9c38c)); shore.position.set(0, 0.2, 140); scene.add(shore);
const pier = new THREE.Mesh(new THREE.BoxGeometry(5, 0.6, 14), mat(0x7a5232)); pier.position.set(0, 0.9, 81); scene.add(pier);
export const dockRing = new THREE.Mesh(new THREE.CircleGeometry(8, 40), new THREE.MeshBasicMaterial({ color: 0x3ddc84, transparent: true, opacity: 0.35 }));
dockRing.rotation.x = -Math.PI / 2; dockRing.position.set(DOCK.x, 0.6, DOCK.z); scene.add(dockRing);
const dockBeam = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 14, 32, 1, true),
  new THREE.MeshBasicMaterial({ color: 0x3ddc84, transparent: true, opacity: 0.12, side: THREE.DoubleSide }));
dockBeam.position.set(DOCK.x, 7, DOCK.z); scene.add(dockBeam);

export const camp = new THREE.Group(); scene.add(camp);
for (let i = 0; i < 12; i++) {
  const tent = new THREE.Mesh(new THREE.ConeGeometry(3, 4, 4), mat([0x2f7dd1, 0xe0e0e0, 0xd14b2f][i % 3]));
  tent.position.set(-40 + i * 7.5, 3, 100 + (i % 2) * 6); tent.rotation.y = Math.PI / 4; tent.visible = false; camp.add(tent);
}
export function showCamp(total) {   // the camp grows with everyone rescued across all chapters
  const lit = Math.min(camp.children.length, Math.ceil(total / 2));
  camp.children.forEach((c, i) => (c.visible = i < lit));
}
function palm(x, z) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 9, 6), mat(0x8a6a43)); trunk.position.y = 4.5; g.add(trunk);
  const top = new THREE.Mesh(new THREE.ConeGeometry(3.5, 3, 7), mat(0x2e8b4a)); top.position.y = 9.5; g.add(top);
  g.position.set(x, 1, z); g.rotation.z = (Math.random() - 0.5) * 0.3; scene.add(g);
}
for (let i = 0; i < 16; i++) palm(-120 + i * 16 + Math.random() * 6, 90 + Math.random() * 30);

// ---------------------------------------------------------------- Mira's boat
export const boat = new THREE.Group();
export const boatVis = new THREE.Group(); boat.add(boatVis); scene.add(boat);
const engineParts = [], hullPlates = [];
{
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 5), mat(0xff7a1a)); hull.position.y = 0.45; boatVis.add(hull);
  const bowGeo = new THREE.ConeGeometry(1.84, 2.2, 4); bowGeo.rotateY(Math.PI / 4); bowGeo.rotateX(-Math.PI / 2);
  const bow = new THREE.Mesh(bowGeo, mat(0xff7a1a)); bow.scale.set(1, 0.42, 1); bow.position.set(0, 0.45, -3.6); boatVis.add(bow);
  const rim = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.18, 5.1), mat(0xffffff)); rim.position.y = 1.05; boatVis.add(rim);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.1, 1.3), mat(0xf2f2f2)); cabin.position.set(0, 1.55, 0.9); boatVis.add(cabin);
  const motor = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.0, 0.7), mat(0x2b2b2b)); motor.position.set(0, 0.8, 2.85); boatVis.add(motor);
  // Mira: yellow raincoat and Arjun's green head rig
  const mira = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.1, 8), mat(0xffd21f)); mira.position.set(0, 1.65, 2.0); boatVis.add(mira);
  const mhead = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), mat(0x8d5a3b)); mhead.position.set(0, 2.4, 2.0); boatVis.add(mhead);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.06, 6, 16), mat(0x3ddc84)); band.rotation.x = Math.PI / 2; band.position.set(0, 2.5, 2.0); boatVis.add(band);
  // upgrade visuals
  for (let i = 0; i < 2; i++) {
    const e = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.9, 0.6), mat(0x444444)); e.position.set(i ? 0.75 : -0.75, 0.8, 2.85); e.visible = false; boatVis.add(e); engineParts.push(e);
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.6, 4.2), mat(0xb0b8c0, { metalness: 0.6 })); p.position.set(i ? 1.36 : -1.36, 0.5, 0); p.visible = false; boatVis.add(p); hullPlates.push(p);
  }
}
const SEAT_POS = [[-0.6, -0.9], [0.6, -0.9], [-0.6, -2.0], [0.6, -2.0], [-0.6, -3.0], [0.6, -3.0]];
export const seatModels = SEAT_POS.map(([x, z]) => {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 0.8, 7), mat(0x4aa3ff)); b.position.y = 1.4; g.add(b);
  const h = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), mat(0xa0704f)); h.position.y = 2.0; g.add(h);
  g.position.set(x, 0, z); g.visible = false; boatVis.add(g); return g;
});
export function showUpgrades(up) {
  engineParts.forEach((e, i) => (e.visible = up.engine > i));
  hullPlates.forEach((p) => (p.visible = up.hull > 0));
}

// ---------------------------------------------------------------- splash particles
const splashes = [];
export function splash(pos, color = 0xffffff, n = 18) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshBasicMaterial({ color, transparent: true }));
    m.position.copy(pos); m.position.y = 1;
    m.userData.v = new THREE.Vector3((Math.random() - 0.5) * 8, 5 + Math.random() * 5, (Math.random() - 0.5) * 8); m.userData.life = 1;
    scene.add(m); splashes.push(m);
  }
}
export function updateSplashes(dt) {
  for (let i = splashes.length - 1; i >= 0; i--) {
    const s = splashes[i]; s.userData.life -= dt * 1.3; s.userData.v.y -= 15 * dt;
    s.position.addScaledVector(s.userData.v, dt); s.material.opacity = Math.max(0, s.userData.life);
    if (s.userData.life <= 0) { scene.remove(s); s.geometry.dispose(); s.material.dispose(); splashes.splice(i, 1); }
  }
}

// ---------------------------------------------------------------- level building
const levelRoot = new THREE.Group(); scene.add(levelRoot);
const rnd = (a, b) => a + Math.random() * (b - a);
const farFrom = (x, z, list, d) => list.every((p) => Math.hypot(p.x - x, p.z - z) > d);

function makePerson(x, z, distress) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.5, 3.4), mat(0x8b4a2b)); roof.position.y = 0.3; roof.rotation.y = Math.random(); g.add(roof);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 1.2, 8), mat([0x6c5ce7, 0x00b894, 0xe17055, 0x0984e3][Math.floor(Math.random() * 4)])); body.position.y = 1.2; g.add(body);
  const hd = new THREE.Mesh(new THREE.SphereGeometry(0.33, 10, 8), mat(0x9c6a48)); hd.position.y = 2.05; g.add(hd);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.8, 0.14), mat(0x9c6a48)); arm.position.set(0.45, 2.1, 0); g.add(arm);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 6, 5), mat(0xdddddd)); pole.position.set(1.3, 3.3, 0); g.add(pole);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.1), new THREE.MeshBasicMaterial({ color: 0xff3030, side: THREE.DoubleSide, fog: false })); flag.position.set(2.2, 5.6, 0); g.add(flag);
  const ring = new THREE.Mesh(new THREE.RingGeometry(6.3, 6.8, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.55; g.add(ring);
  const prog = new THREE.Mesh(new THREE.CircleGeometry(6.3, 48), new THREE.MeshBasicMaterial({ color: 0x3ddc84, transparent: true, opacity: 0.4 }));
  prog.rotation.x = -Math.PI / 2; prog.position.y = 0.5; prog.scale.set(0.001, 0.001, 0.001); g.add(prog);
  const bar = new THREE.Group(); bar.position.y = 3.4; g.add(bar);
  bar.add(new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.34), new THREE.MeshBasicMaterial({ color: 0x111111 })));
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 0.26), new THREE.MeshBasicMaterial({ color: 0xffd166 })); fill.position.z = 0.01; bar.add(fill);
  bar.visible = !!distress;
  levelRoot.add(g);
  const total = distress ? rnd(distress[0], distress[1]) : Infinity;
  return { g, x, z, arm, flag, prog, bar, fill, distress: total, total, board: 0, state: "waiting", warned: false, nextWhistle: Math.random() * 3 };
}

export function buildLevel(level) {
  levelRoot.clear();
  const people = [], hazards = [], crates = [], spots = [];
  const zMin = level.people <= 3 ? -40 : -120;
  for (let tries = 0; people.length < level.people && tries < 3000; tries++) {
    const x = rnd(-95, 95), z = rnd(zMin, 30);
    if (!farFrom(x, z, spots, level.people <= 3 ? 25 : 30) || Math.hypot(x - DOCK.x, z - DOCK.z) < 40) continue;
    spots.push({ x, z }); people.push(makePerson(x, z, level.distress));
  }
  const avoid = spots.concat([{ x: DOCK.x, z: DOCK.z }, { x: 0, z: 55 }]);
  for (let tries = 0; hazards.length < level.hazards && tries < 4000; tries++) {
    const x = rnd(-110, 110), z = rnd(-135, 45);
    if (!farFrom(x, z, avoid, 14) || !farFrom(x, z, hazards, 9)) continue;
    const isRock = hazards.length % level.rockEvery === 0;
    let m;
    if (isRock) { m = new THREE.Mesh(new THREE.DodecahedronGeometry(2.6), mat(0x6d7178)); m.position.set(x, 0.6, z); m.rotation.set(Math.random(), Math.random(), 0); }
    else { const gm = new THREE.CylinderGeometry(0.55, 0.55, 5.5, 8); gm.rotateZ(Math.PI / 2); m = new THREE.Mesh(gm, mat(0x6b4423)); m.position.set(x, 0.3, z); m.rotation.y = Math.random() * Math.PI; }
    levelRoot.add(m);
    hazards.push({ m, x, z, r: isRock ? 2.8 : 2.3, dmg: isRock ? 20 : 10, rock: isRock, phase: Math.random() * 6 });
  }
  for (let tries = 0; crates.length < level.crates && tries < 2000; tries++) {
    const x = rnd(-90, 90), z = rnd(zMin, 40);
    if (!farFrom(x, z, avoid, 12) || !farFrom(x, z, hazards, 6)) continue;
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.4), mat(0xc9a227)); m.position.set(x, 0.6, z); levelRoot.add(m);
    crates.push({ m, x, z, taken: false });
  }
  return { people, hazards, crates };
}
