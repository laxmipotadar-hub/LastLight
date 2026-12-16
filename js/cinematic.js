// The opening cinematic, played in the game engine with real 3D characters:
// the village, a goodbye on the pier, the cyclone, Appa leaving, the flood,
// Mira's house collapsing, her plea at the relief camp, Arjun building the boat,
// Captain Leela on the radio, and the launch.
import { LEVELS, settings } from "./config.js?v=20261216i";
import { tone, sfx } from "./audio.js?v=20261216i";
import { makeCharacter, animateCharacter, setPose, setTalking, portraitSVG, CAST } from "./characters.js?v=20261216i";
import {
  THREE, scene, camera, setAtmosphere, boat, boatVis, miraOnBoat, buildLevel, showCamp, strike, sparks, hitFlash,
  lighthouse, makeHouse, stdMat, glowMat, groundH, waveH, setDockMarkers,
} from "./world.js?v=20261216i";

const $ = (id) => document.getElementById(id);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ease = (k) => k * k * (3 - 2 * k);
const mk = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; return m; };

// ---------------------------------------------------------------- set pieces (built once, hidden outside the cinematic)
let built = false, keyLight, root, actors, fishBoat, miraHouse, workshop, people = [];
function build() {
  built = true; root = new THREE.Group(); scene.add(root);
  actors = {
    mira: makeCharacter("mira", { rig: false }), appa: makeCharacter("appa"), arjun: makeCharacter("arjun"),
    leela: makeCharacter("leela"), paati: makeCharacter("paati"),
    v1: makeCharacter("villager"), v2: makeCharacter("villager", { shirt: 0xb5533c, style: "bun", female: true }),
    v3: makeCharacter("villager", { shirt: 0x3c6fb5 }), v4: makeCharacter("villager", { shirt: 0x9b59b6, female: true, style: "braid" }),
  };
  for (const a of Object.values(actors)) root.add(a);
  keyLight = new THREE.PointLight(0xffe6cc, 9, 9, 1.2); root.add(keyLight);
  // the shore village
  for (let i = 0; i < 12; i++) {
    const x = -70 + i * 13 + (Math.random() - 0.5) * 4, z = 142 + (i % 3) * 9;
    const h = makeHouse(x, z, Math.random() < 0.4, Math.PI + (Math.random() - 0.5) * 0.5, true); h.position.y = 1.8 + 2.0; root.add(h);
  }
  miraHouse = makeHouse(28, 126, false, Math.PI - 0.3, true); miraHouse.position.y = 1.2 + 2.0; root.add(miraHouse);
  // Appa's fishing boat
  fishBoat = new THREE.Group(); root.add(fishBoat);
  fishBoat.add(mk(new THREE.BoxGeometry(1.8, 0.8, 5), stdMat(0x2f6fb0), 0, 0.45, 0));
  fishBoat.add(mk(new THREE.ConeGeometry(1.25, 1.6, 4), stdMat(0x2f6fb0), 0, 0.45, -3.2, -Math.PI / 2, Math.PI / 4, 0));
  fishBoat.add(mk(new THREE.BoxGeometry(1.9, 0.12, 5.1), stdMat(0xf2f2f2), 0, 0.86, 0));
  fishBoat.add(mk(new THREE.CylinderGeometry(0.05, 0.05, 3, 6), stdMat(0x5a4632), 0, 2.3, 0.5));
  fishBoat.add(mk(new THREE.SphereGeometry(0.1, 10, 8), glowMat(0xffd27a, 3), 0, 3.8, 0.5));   // "look for the light on my boat"
  // Arjun's workshop
  workshop = new THREE.Group(); workshop.position.set(-38, 1.2, 124); root.add(workshop);
  const wood = stdMat(0x6b4a2b), roof = stdMat(0x7d8288, { metalness: 0.4, roughness: 0.5 });
  for (const [x, z] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) workshop.add(mk(new THREE.BoxGeometry(0.25, 3.4, 0.25), wood, x, 1.7, z));
  workshop.add(mk(new THREE.BoxGeometry(9, 0.15, 9), roof, 0, 3.45, 0, 0.08, 0, 0));
  workshop.add(mk(new THREE.BoxGeometry(8.2, 3.2, 0.15), wood, 0, 1.6, 4));
  workshop.add(mk(new THREE.BoxGeometry(2.4, 0.9, 1), wood, 3, 0.45, 2.6));
  workshop.add(mk(new THREE.SphereGeometry(0.2, 10, 8), glowMat(0xffb347, 6), 0, 3.1, 0));
  const wl = new THREE.PointLight(0xffb36b, 25, 18, 1.6); wl.position.set(0, 3, 0); workshop.add(wl);
  root.visible = false;
}

// place an actor on the ground (or a deck) facing a point
function put(a, x, z, y = null, faceX = null, faceZ = null) {
  const ground = z > 78 ? (z < 135 ? 1.2 : 1.8) : Math.max(groundH(x, z), 0.5);   // the shore is outside the terrain grid
  a.visible = true; a.position.set(x, y ?? ground, z);
  if (faceX !== null) a.rotation.y = Math.atan2(faceX - x, faceZ - z);
}
const headOf = (a) => V(a.position.x, a.position.y + 1.62 * a.scale.y, a.position.z);

// ---------------------------------------------------------------- the script
const BASE = LEVELS[0].atmo;
const CALM = { ...BASE, rain: 0, waves: 0.5, thunder: null, exposure: 0.5, fogDensity: 0.0018, sunElevation: 3, sunIntensity: 2.2, stars: 0.3 };
const STORM = { ...LEVELS[1].atmo, rain: 1, waves: 3.0, thunder: [2, 4.5], exposure: 0.42, fogDensity: 0.0042, storm: true };
const DAWN = { ...BASE, rain: 0.3, waves: 0.8, thunder: null, exposure: 0.52, sunElevation: 5, sunAzimuth: 100, sunColor: 0xc9c2d6, fogColor: 0x7c8190, fogDensity: 0.0026, stars: 0 };
const NIGHT_WORK = { ...BASE, rain: 0.2, waves: 0.6, thunder: null, exposure: 0.42, sunElevation: -2, stars: 0.8, sunIntensity: 0.4 };
const LAUNCH = { ...BASE, rain: 0.3, thunder: [20, 30], exposure: 0.48 };

const PIER_Y = 1.575;
const SHOTS = [
  { atmo: CALM, min: 10,
    setup() { put(actors.mira, -1.2, 86, PIER_Y, 1, 85.6); put(actors.appa, 1.0, 85.6, PIER_Y, -1.2, 86); fishBoat.position.set(4.3, 0, 84); fishBoat.rotation.y = 0; },
    cam: (k) => ({ pos: V(-70, 34, 190).lerp(V(-22, 12, 118), ease(k)), look: V(0, 4, 95).lerp(V(0, 3, 87), ease(k)) }),
    captions: [[0.3, "SAGARPUR: a fishing village where the rivers meet the sea."], [4.8, "Mira lived here with her father, the bravest fisherman on the river."]] },
  { atmo: CALM, min: 4, talk: true,
    lines: [["appa", "The sky looks angry tonight, Mira. Stay close to Paati."], ["mira", "Only if you promise to come home early, Appa."],
      ["appa", "I always come home. And if I'm ever late, look for the light on my boat."], ["mira", "Promise?"], ["appa", "Promise."]] },
  { atmo: STORM, min: 9, shake: 0.35,
    setup() { strike(); put(actors.paati, -18, 112, null, 0, 60); put(actors.v1, -22, 110, null, 0, 60); put(actors.v2, -12, 111, null, 0, 60);
      for (const a of [actors.paati, actors.v1, actors.v2]) setPose(a, "panic"); setPose(actors.mira, "panic"); },
    cam: (k) => ({ pos: V(46, 22, 152).lerp(V(22, 13, 128), ease(k)), look: V(0, 2, 70) }),
    captions: [[0.4, "That night, the cyclone hit."]] },
  { atmo: STORM, min: 3, talk: true, shake: 0.2,
    setup() { put(actors.appa, 4.3, 84, 0.9, 4.3, 70); fishBoat.userData.go = true; setPose(actors.appa, "point"); setPose(actors.mira, "plead"); },
    cam: (k, cur) => cur && cur.who === "mira"
      ? { pos: V(-1.2, 3.4, 83.2), look: V(-1.2, 2.9, 86) }
      : { pos: V(-2.2, 3.6, 90), look: fishBoat.position.clone().add(V(0, 2, 0)) },
    lines: [["appa", "The fishermen are trapped near the reef! I have to help them!"], ["mira", "Appa, no! The waves are too big!"],
      ["appa", "Stay safe, my little light! I'll be back!"]],
    after: [[0.5, "He never came back."]] },
  { atmo: STORM, min: 11, shake: 0.1,
    setup() { actors.appa.visible = false; fishBoat.visible = false; },
    cam: (k) => {
      const a = people[0] || { x: 0, z: -60 }, b = people[1] || a;
      if (k < 0.5) { const q = k / 0.5, ang = q * 1.4; return { pos: V(a.x + Math.cos(ang) * 16, 7, a.z + Math.sin(ang) * 16), look: V(a.x, 2, a.z) }; }
      const q = ease((k - 0.5) / 0.5); return { pos: V(a.x, 9, a.z + 14).lerp(V(b.x + 10, 6, b.z + 12), q), look: V(a.x, 2, a.z).lerp(V(b.x, 2, b.z), q) };
    },
    captions: [[0.4, "The rivers burst their banks. Families were trapped on rooftops across the valley."], [5.8, "The rescue teams could not reach them all."]] },
  { atmo: STORM, min: 12, shake: 0.15,
    setup() { miraHouse.userData.fall = 0; actors.mira.visible = false; },
    cam: () => ({ pos: V(38, 6, 140), look: V(28, 3.5, 126) }),
    captions: [[4.2, "Mira's house collapsed in the storm."], [7.6, "She survived... but she lost both of her hands."]], blackFrom: 3.3 },
  { atmo: DAWN, min: 4, talk: true,
    setup() { showCamp(24); put(actors.mira, -14, 113, null, -20, 112); setPose(actors.mira, "plead");
      put(actors.v1, -19.5, 111.5, null, -14, 113); put(actors.v3, -21, 114.2, null, -14, 113); put(actors.paati, -17.5, 116.5, null, -14, 113);
      for (const a of [actors.v1, actors.v3, actors.paati]) setPose(a, "idle"); actors.v2.visible = false; },
    lines: [["mira", "Please, somebody help me! My father is still out there!"], ["villager", "The coast guard can't reach the valley, child. The rivers are full of debris."],
      ["paati", "Mira, you are hurt. Please, rest..."], ["mira", "Rest? Appa never rested when someone needed him."], ["mira", "If nobody else will go... then I will go myself."]],
    speakers: { villager: "v1" } },
  { atmo: NIGHT_WORK, min: 4, talk: true,
    setup() { for (const a of [actors.v1, actors.v3, actors.paati]) a.visible = false;
      boat.position.set(-38, 1.0, 121); boat.rotation.y = Math.PI / 2; boatVis.position.y = 0; miraOnBoat.visible = false;
      put(actors.arjun, -35.8, 124.6, null, -40.6, 125.2); setPose(actors.arjun, "hammer"); put(actors.mira, -40.6, 125.2, null, -35.8, 124.6); setPose(actors.mira, "idle"); },
    lines: [["arjun", "Go out there? With what hands, Mira?"], ["mira", "I lost my hands, Arjun. Not my courage."], ["mira", "Build me something that doesn't need them."],
      ["arjun", "A boat you steer with your head. Turn or tilt to steer, bend down to go fast, open your mouth to stop."],
      ["arjun", "Give me one night. I'll build you the bravest boat on this river."]],
    sparks: true },
  { atmo: NIGHT_WORK, min: 4, talk: true,
    setup() { actors.mira.visible = false; actors.arjun.visible = false;
      const lp = lighthouse.position, x = lp.x + 6, z = lp.z + 6; put(actors.leela, x, z, groundH(x, z) + 0.05, x, z + 10); setPose(actors.leela, "radio"); },
    lines: [["leela", "This is Captain Leela, coast guard. Mira, I'll be your eyes on the radio."], ["leela", "Eight people are out there who believe no one is coming."],
      ["leela", "Show them they're wrong. Tonight, you are their last light."]] },
  { atmo: LAUNCH, min: 3, talk: true,
    setup() { actors.leela.visible = false; boat.position.set(0, 0, 66); boat.rotation.y = 0; miraOnBoat.visible = true; boat.userData.cineGo = true; },
    lines: [["mira", "As long as I can move my head, I can move this boat."], ["mira", "Hold on, Appa. I'm coming."]],
    speakers: { mira: "boat" }, title: true },
];

// ---------------------------------------------------------------- voice
let voices = [];
function loadVoices() { try { voices = speechSynthesis.getVoices(); } catch (e) { voices = []; } }
if (window.speechSynthesis) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
const VOICE = { mira: [1.35, 1.0], appa: [0.75, 0.92], arjun: [1.1, 1.08], leela: [1.0, 1.0], paati: [1.25, 0.85], villager: [0.85, 0.95] };
function speak(who, text) {
  try {
    if (!window.speechSynthesis || !settings.voices) return; speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text), [pitch, rate] = VOICE[who] || [1, 1];
    u.pitch = pitch; u.rate = rate; u.volume = 1;
    const female = ["mira", "leela", "paati"].includes(who);
    const pick = voices.filter((v) => /en[-_]IN/i.test(v.lang)).concat(voices.filter((v) => /^en/i.test(v.lang)));
    const v = pick.find((v) => female === /female|zira|heera|veena|samantha|susan|hazel|neerja/i.test(v.name)) || pick[0];
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  } catch (e) { /* no speech: subtitles still show */ }
}

// ---------------------------------------------------------------- player
const lineDur = (text) => Math.max(2.6, Math.min(6.5, text.split(/\s+/).length * 0.34 + 1.3));
let active = false, shotI = -1, shotT = 0, shot = null, onDone = null, lineI = -1, lineT = 0, timeline = [], camPos = V(0, 10, 100), camLook = V(0, 2, 80), finishing = 0;
export const cine = { get active() { return active; }, atmo: BASE };

function startShot(i) {
  shotI = i; shot = SHOTS[i]; shotT = 0; lineI = -1; lineT = 0;
  if (!shot) return end();
  cine.atmo = shot.atmo; setAtmosphere({ atmo: shot.atmo });
  shot.setup && shot.setup();
  timeline = []; let tt = 0.4;
  for (const [who, text] of shot.lines || []) { const d = lineDur(text); timeline.push({ who, text, at: tt, dur: d }); tt += d + 0.25; }
  shot.dur = Math.max(shot.min, tt + 0.6 + (shot.after ? 2.6 : 0) + (shot.title ? 3.2 : 0));
  $("cineCaption").classList.remove("show"); $("cineDialog").classList.remove("show");
  $("cineBlack").style.opacity = shot.blackFrom !== undefined ? 0 : $("cineBlack").style.opacity;
  if (i > 0 && !shot.blackFrom) $("cineBlack").style.opacity = 0;
}
function showCaption(text) { const el = $("cineCaption"); el.textContent = text; el.classList.remove("show"); void el.offsetWidth; el.classList.add("show"); }
function actorFor(who) {
  if (shot.speakers && shot.speakers[who]) return shot.speakers[who] === "boat" ? miraOnBoat : actors[shot.speakers[who]];
  return actors[who] || actors.v1;
}

export function playCinematic(done) {
  if (!built) build();
  people = buildLevel(LEVELS[1]).people.slice().sort((a, b) => Math.hypot(a.x, a.z - 35) - Math.hypot(b.x, b.z - 35)).slice(0, 2);
  root.visible = true; active = true; onDone = done; finishing = 0; setDockMarkers(false);
  Object.values(actors).forEach((a) => { a.visible = false; setTalking(a, false); setPose(a, "idle"); });
  fishBoat.visible = true; fishBoat.userData.go = false; miraHouse.rotation.set(0, Math.PI - 0.3, 0); miraHouse.position.y = 3.2; miraHouse.userData.fall = -1;
  boat.userData.cineGo = false;
  $("cineBlack").style.opacity = 1; $("cineTitle").classList.remove("show");
  camPos.set(-70, 34, 190); camLook.set(0, 4, 95);
  setTimeout(() => { $("cineBlack").style.opacity = 0; }, 300);
  startShot(Math.min(SHOTS.length - 1, +DBG.get("shot") || 0));
}
export function skipCinematic() { if (active) end(); }
function end() {
  if (!active && !onDone) return;
  active = false; root.visible = false; setDockMarkers(true); try { speechSynthesis.cancel(); } catch (e) {}
  Object.values(actors).forEach((a) => setTalking(a, false));
  miraOnBoat.visible = true; boat.userData.cineGo = false;
  $("cineCaption").classList.remove("show"); $("cineDialog").classList.remove("show"); $("cineTitle").classList.remove("show"); $("cineBlack").style.opacity = 0;
  const d = onDone; onDone = null; d && d();
}

const DBG = new URLSearchParams(location.search), CSPEED = +DBG.get("cinespeed") || 1;
export function updateCinematic(dt, t) {
  if (!active || !shot) return;
  dt *= CSPEED;
  shotT += dt;
  for (const a of Object.values(actors)) if (a.visible) animateCharacter(a, t, dt);
  // captions at set times
  for (const [at, text] of shot.captions || []) if (shotT - dt < at && shotT >= at) showCaption(text);
  // dialogue lines
  const cur = timeline.find((l) => shotT >= l.at && shotT < l.at + l.dur);
  const idx = cur ? timeline.indexOf(cur) : -1;
  if (idx !== lineI) {
    if (lineI >= 0) setTalking(actorFor(timeline[lineI].who), false);
    lineI = idx;
    if (cur) {
      setTalking(actorFor(cur.who), true);
      $("cinePortrait").innerHTML = portraitSVG(cur.who); $("cineName").textContent = (CAST[cur.who] || CAST.villager).name;
      $("cineText").textContent = cur.text; const box = $("cineDialog"); box.classList.remove("show"); void box.offsetWidth; box.classList.add("show");
      speak(cur.who, cur.text);
    } else $("cineDialog").classList.remove("show");
  }
  const lastEnd = timeline.length ? timeline[timeline.length - 1].at + timeline[timeline.length - 1].dur : 0;
  for (const [at, text] of shot.after || []) if (shotT - dt < lastEnd + at && shotT >= lastEnd + at) { $("cineDialog").classList.remove("show"); showCaption(text); }
  // per-shot action
  if (fishBoat.userData.go) {
    fishBoat.position.z -= dt * 7; fishBoat.position.x -= dt * 1.2; fishBoat.rotation.y = 0.1;
    actors.appa.position.set(fishBoat.position.x, fishBoat.position.y + 0.9, fishBoat.position.z + 0.6);
  }
  fishBoat.position.y = waveH(fishBoat.position.x, fishBoat.position.z, t) * 0.8; fishBoat.rotation.z = Math.sin(t * 2.2) * 0.12;
  if (miraHouse.userData.fall >= 0) {
    if (shotT > 1.6) { miraHouse.userData.fall = Math.min(1, miraHouse.userData.fall + dt * 1.4); const f = ease(miraHouse.userData.fall);
      miraHouse.rotation.z = f * 0.55; miraHouse.position.y = 3.2 - f * 2.2;
      if (f > 0.1 && f < 0.98) { sparks(V(28 + (Math.random() - 0.5) * 6, 2, 126 + (Math.random() - 0.5) * 6), 3); }
      if (miraHouse.userData.fall < 1 && Math.random() < 0.1) { sfx.hit(); hitFlash(0.3); } }
  }
  if (shot.blackFrom !== undefined && shotT > shot.blackFrom) $("cineBlack").style.opacity = Math.min(1, (shotT - shot.blackFrom) / 0.8);
  if (shot.sparks && Math.random() < dt * 4) { sparks(V(-36.4, 2.0, 124.9), 10); tone(1800 + Math.random() * 600, 0.06, "square", 0.04); }
  if (boat.userData.cineGo) {
    boat.position.z -= dt * 4; boatVis.position.y = waveH(boat.position.x, boat.position.z, t) - 0.15; boatVis.rotation.z = Math.sin(t * 1.7) * 0.04;
  }
  if (shot.title && lastEnd && shotT > lastEnd + 0.3) $("cineTitle").classList.add("show");
  // camera: scripted path, or frame whoever is speaking
  let target;
  if (shot.cam) target = shot.cam(Math.min(1, shotT / shot.dur), cur);
  else {
    const who = cur ? cur.who : (timeline[0] && timeline[0].who) || "mira";
    const a = actorFor(who), h = headOf(a);
    const other = Object.values(actors).find((o) => o.visible && o !== a) || a;
    const away = h.clone().sub(headOf(other)); away.y = 0; if (away.lengthSq() < 0.01) away.set(0, 0, 1); away.normalize();
    const fwd = V(Math.sin(a.rotation.y + (a === miraOnBoat ? boat.rotation.y : 0)), 0, Math.cos(a.rotation.y + (a === miraOnBoat ? boat.rotation.y : 0)));
    if (a === miraOnBoat) { const p = V(0, 0, 0); miraOnBoat.getWorldPosition(p); target = { pos: p.clone().add(V(3.0, 2.6, -1.0)), look: p.clone().add(V(0, 2.3, 0)) }; }
    else {
      const side = V(fwd.z, 0, -fwd.x), sgn = side.dot(away) > 0 ? 1 : -1;   // step to the side away from the listener
      target = { pos: h.clone().addScaledVector(fwd, 2.3).addScaledVector(side, 0.9 * sgn).add(V(0, 0.3, 0)), look: h.clone().add(V(0, -0.28, 0)) };
    }
  }
  const k = shotT < 0.05 ? 1 : Math.min(1, dt * 2.2);
  camPos.lerp(target.pos, k); camLook.lerp(target.look, k);
  camera.position.copy(camPos);
  if (shot.shake) { camera.position.x += (Math.random() - 0.5) * shot.shake; camera.position.y += (Math.random() - 0.5) * shot.shake; }
  if (camera.fov !== 50) { camera.fov = 50; camera.updateProjectionMatrix(); }
  camera.lookAt(camLook);
  keyLight.position.copy(camera.position).add(V(0, 0.6, 0));
  if (shotT >= shot.dur) startShot(shotI + 1);
}
