// Stylised 3D characters with faces, simple poses and talking mouths,
// plus illustrated SVG portraits for the dialogue box.
import * as THREE from "three";

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
const add = (p, m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); p.add(m); return m; };

export const CAST = {
  mira:  { name: "Mira",  skin: 0x8d5a3b, shirt: 0xffd21f, pants: 0x2d3e50, hair: 0x1a1210, style: "braid", female: true, noHands: true, rig: true, scale: 0.92 },
  appa:  { name: "Appa",  skin: 0x7a4a30, shirt: 0x2f6fb0, pants: 0xe8e2d2, hair: 0x2a2a2a, style: "short", mustache: true, cap: 0xd9d2c0, scale: 1.05 },
  arjun: { name: "Arjun", skin: 0x8f5d3e, shirt: 0x3a3f46, pants: 0x3b5b7a, hair: 0x161616, style: "messy", goggles: true, scale: 1.0 },
  leela: { name: "Captain Leela", skin: 0x9a6848, shirt: 0xf4f4f4, pants: 0x1f3557, hair: 0x1b1412, style: "bun", female: true, officer: true, scale: 1.0 },
  paati: { name: "Paati", skin: 0x84553a, shirt: 0x8e2b55, pants: 0x8e2b55, hair: 0xd8d4cc, style: "bun", female: true, sari: true, bindi: true, scale: 0.9 },
  villager: { name: "Villager", skin: 0x7d5035, shirt: 0x5c8a3a, pants: 0x4a4038, hair: 0x1c1c1c, style: "short", scale: 1.0 },
};

// Characters face +Z. Height is about 1.75 m at scale 1.
export function makeCharacter(key, over = {}) {
  const c = { ...CAST[key], ...over };
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const skin = std(c.skin), shirt = std(c.shirt), pants = std(c.pants), hairM = std(c.hair, { roughness: 0.9 });
  // legs / skirt
  if (c.sari || c.female) {
    add(body, new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.9, 12, 1, true), c.sari ? shirt : pants), 0, 0.45, 0).material.side = THREE.DoubleSide;
    add(body, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.12, 8), std(0x2b2b2b)), -0.1, 0.05, 0.02);
    add(body, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.12, 8), std(0x2b2b2b)), 0.1, 0.05, 0.02);
  } else {
    add(body, new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.7, 4, 8), pants), -0.11, 0.42, 0);
    add(body, new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.7, 4, 8), pants), 0.11, 0.42, 0);
  }
  // torso
  add(body, new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.42, 6, 12), shirt), 0, 1.08, 0).scale.set(1.05, 1, 0.75);
  if (c.sari) { const pallu = add(body, new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.7, 0.3), std(0xc9a227)), -0.12, 1.1, 0.02); pallu.rotation.z = 0.5; }
  if (c.officer) { add(body, new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.02), std(0xd4af37, { metalness: 0.8, roughness: 0.3 })), 0.1, 1.2, 0.15); }
  if (c.rig) { add(body, new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.38), std(0xff8a1f)), 0, 1.0, 0); }   // life jacket band
  // arms: shoulder pivots so poses can rotate them
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = add(body, new THREE.Group(), s * 0.27, 1.3, 0);
    add(sh, new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.3, 4, 8), shirt), 0, -0.18, 0);
    const el = add(sh, new THREE.Group(), 0, -0.36, 0);
    if (c.noHands) {
      add(el, new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.14, 4, 8), skin), 0, -0.1, 0);
      add(el, new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), std(0xf2efe8)), 0, -0.2, 0);       // bandaged ends
    } else {
      add(el, new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.26, 4, 8), skin), 0, -0.16, 0);
      add(el, new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), skin), 0, -0.34, 0);
    }
    sh.rotation.z = s * 0.08; arms.push({ sh, el });
  }
  // head
  const head = add(body, new THREE.Group(), 0, 1.62, 0);
  add(head, new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.12, 8), skin), 0, -0.13, 0);
  add(head, new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 16), skin), 0, 0.04, 0).scale.set(0.95, 1.08, 0.95);
  const eyeW = std(0xffffff, { roughness: 0.3 }), eyeB = std(0x1a120c, { roughness: 0.2 });
  const eyes = [];
  for (const s of [-1, 1]) {
    add(head, new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), eyeW), s * 0.072, 0.06, 0.162).scale.set(1, 0.85, 0.6);
    eyes.push(add(head, new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), eyeB), s * 0.072, 0.058, 0.188));
    const brow = add(head, new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.014, 0.02), hairM), s * 0.075, 0.125, 0.172); brow.rotation.z = -s * 0.12;
  }
  add(head, new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.06, 6), skin), 0, 0.0, 0.2).rotation.x = Math.PI / 2;
  const mouth = add(head, new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.016, 0.02), std(0x5a1f1a)), 0, -0.075, 0.172);
  if (c.mustache) add(head, new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.03), hairM), 0, -0.04, 0.178);
  if (c.bindi) add(head, new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), std(0xd0102a)), 0, 0.12, 0.192);
  // hair styles
  const cap = add(head, new THREE.Mesh(new THREE.SphereGeometry(0.212, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hairM), 0, 0.06, -0.01);
  cap.rotation.x = -0.25;
  if (c.style === "braid") for (let i = 0; i < 5; i++) add(head, new THREE.Mesh(new THREE.SphereGeometry(0.055 - i * 0.005, 10, 8), hairM), 0, -0.02 - i * 0.085, -0.19 - i * 0.02);
  if (c.style === "bun") add(head, new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), hairM), 0, 0.1, -0.2);
  if (c.style === "messy") for (let i = 0; i < 6; i++) add(head, new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 5), hairM), Math.cos(i) * 0.1, 0.24, Math.sin(i * 2) * 0.08 - 0.02).rotation.set(Math.random() - 0.5, 0, Math.random() - 0.5);
  if (c.cap) { add(head, new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.21, 0.1, 16), std(c.cap)), 0, 0.2, 0); add(head, new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.02, 0.14), std(c.cap)), 0, 0.16, 0.2); }
  if (c.officer) { add(head, new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.09, 16), std(0x1f3557)), 0, 0.22, 0); add(head, new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.235, 0.03, 16), std(0xffffff)), 0, 0.28, 0);
    add(head, new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.02, 0.12), std(0x111111)), 0, 0.19, 0.2); add(head, new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), std(0xd4af37, { metalness: 0.8 })), 0, 0.24, 0.215); }
  if (c.goggles) for (const s of [-1, 1]) add(head, new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.014, 8, 16), std(0x333333, { metalness: 0.6 })), s * 0.07, 0.19, 0.16).rotation.x = -0.5;
  if (c.rig) { const band = add(head, new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.022, 8, 28), new THREE.MeshStandardMaterial({ color: 0x3ddc84, emissive: 0x3ddc84, emissiveIntensity: 3 })), 0, 0.12, 0); band.rotation.x = Math.PI / 2 - 0.15;
    add(head, new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.06), std(0x222222)), 0.2, 0.12, 0.02); }
  root.scale.setScalar(c.scale || 1);
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  root.userData = { body, head, mouth, eyes, arms, talking: 0, pose: "idle", phase: Math.random() * 6, blinkT: 2 + Math.random() * 3 };
  return root;
}

// pose: idle | wave | plead | hammer | radio | point | panic | steer
export function setPose(ch, pose) { ch.userData.pose = pose; }
export function setTalking(ch, on) { ch.userData.talking = on ? 1 : 0; }

export function animateCharacter(ch, t, dt) {
  const u = ch.userData, [L, R] = u.arms, p = t + u.phase;
  u.body.position.y = Math.sin(p * 1.6) * 0.01;
  u.head.rotation.y = Math.sin(p * 0.5) * 0.12; u.head.rotation.x = Math.sin(p * 0.37) * 0.04;
  // talking mouth and blinking eyes
  u.mouth.scale.y = u.talking ? 1 + Math.abs(Math.sin(p * 13)) * 3.2 : 1;
  u.blinkT -= dt; const blink = u.blinkT < 0.12; if (u.blinkT < 0) u.blinkT = 2.5 + Math.random() * 3;
  for (const e of u.eyes) e.scale.y = blink ? 0.15 : 1;
  const set = (a, x, z, ex = 0) => { a.sh.rotation.x += (x - a.sh.rotation.x) * Math.min(1, dt * 8); a.sh.rotation.z += (z - a.sh.rotation.z) * Math.min(1, dt * 8); a.el.rotation.x += (ex - a.el.rotation.x) * Math.min(1, dt * 8); };
  switch (u.pose) {
    case "wave": set(L, 0, -0.15); set(R, 0, 2.6 + Math.sin(p * 9) * 0.35, 0); break;
    case "panic": set(L, 0, -2.5 - Math.sin(p * 8) * 0.4); set(R, 0, 2.5 + Math.sin(p * 8 + 1) * 0.4); break;
    case "plead": set(L, -1.2 + Math.sin(p * 3) * 0.1, -0.25, -0.4); set(R, -1.2 + Math.sin(p * 3 + 1) * 0.1, 0.25, -0.4); break;
    case "hammer": set(L, -0.8, -0.2, -0.5); set(R, -1.6 + Math.abs(Math.sin(p * 5)) * 1.3, 0.2, -0.6); break;
    case "radio": set(L, 0, -0.1); set(R, -0.5, 0.2, -2.3); break;
    case "point": set(L, 0, -0.1); set(R, -1.5, 0.1, 0); break;
    case "steer": set(L, -0.6, -0.2, -0.3); set(R, -0.6, 0.2, -0.3); u.head.rotation.y = Math.sin(p * 0.8) * 0.25; break;
    default: set(L, Math.sin(p * 1.6) * 0.05, -0.08); set(R, -Math.sin(p * 1.6) * 0.05, 0.08);
  }
}

// ---------------------------------------------------------------- illustrated portraits for the dialogue box
const hex = (n) => "#" + n.toString(16).padStart(6, "0");
export function portraitSVG(key) {
  const c = CAST[key] || CAST.villager, sk = hex(c.skin), hr = hex(c.hair), sh = hex(c.shirt);
  const bg = { mira: "#ffb347", appa: "#4a90c2", arjun: "#5a6470", leela: "#1f3557", paati: "#8e2b55", villager: "#5c8a3a" }[key] || "#555";
  let hairBack = "", hairTop = `<path d="M30 52 Q32 18 60 16 Q88 18 90 52 Q84 34 60 32 Q36 34 30 52Z" fill="${hr}"/>`, extra = "";
  if (c.style === "braid") hairBack = `<path d="M28 60 Q26 98 40 112 L50 104 Q38 92 40 62Z" fill="${hr}"/>`;
  if (c.style === "bun") hairBack = `<circle cx="60" cy="16" r="13" fill="${hr}"/>`;
  if (c.style === "messy") hairTop = `<path d="M28 52 L30 26 L40 32 L44 14 L54 26 L60 10 L68 26 L78 14 L80 32 L90 26 L92 52 Q84 34 60 32 Q36 34 28 52Z" fill="${hr}"/>`;
  if (c.mustache) extra += `<path d="M48 76 Q60 70 72 76 Q60 80 48 76Z" fill="${hr}"/>`;
  if (c.cap) extra += `<path d="M30 40 Q60 10 90 40 L94 44 L26 44Z" fill="${hex(c.cap)}"/><rect x="40" y="42" width="44" height="5" rx="2" fill="#bbb"/>`;
  if (c.officer) extra += `<path d="M28 38 Q60 8 92 38 L92 44 L28 44Z" fill="#1f3557"/><rect x="26" y="34" width="68" height="6" rx="3" fill="#fff"/><circle cx="60" cy="30" r="4" fill="#d4af37"/><rect x="36" y="44" width="48" height="4" fill="#111"/>`;
  if (c.goggles) extra += `<circle cx="47" cy="36" r="7" fill="none" stroke="#333" stroke-width="3"/><circle cx="73" cy="36" r="7" fill="none" stroke="#333" stroke-width="3"/><rect x="54" y="34" width="12" height="3" fill="#333"/>`;
  if (c.rig) extra += `<path d="M28 44 Q60 34 92 44" stroke="#3ddc84" stroke-width="5" fill="none"/><rect x="88" y="40" width="8" height="8" fill="#222"/>`;
  if (c.bindi) extra += `<circle cx="60" cy="46" r="2.4" fill="#d0102a"/>`;
  return `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><rect width="120" height="120" rx="20" fill="${bg}"/>
    ${hairBack}<path d="M20 120 Q22 96 60 92 Q98 96 100 120Z" fill="${sh}"/><rect x="52" y="80" width="16" height="16" fill="${sk}"/>
    <ellipse cx="60" cy="56" rx="30" ry="34" fill="${sk}"/>${hairTop}
    <ellipse cx="48" cy="56" rx="6" ry="5" fill="#fff"/><ellipse cx="72" cy="56" rx="6" ry="5" fill="#fff"/>
    <circle cx="49" cy="57" r="3.2" fill="#1a120c"/><circle cx="71" cy="57" r="3.2" fill="#1a120c"/>
    <path d="M41 47 Q48 43 55 47" stroke="${hr}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M65 47 Q72 43 79 47" stroke="${hr}" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M60 58 Q57 68 61 70" stroke="#000" stroke-opacity=".25" stroke-width="2" fill="none"/>
    <path d="M50 79 Q60 85 70 79" stroke="#5a1f1a" stroke-width="3" fill="none" stroke-linecap="round"/>${extra}</svg>`;
}
