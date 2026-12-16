// Game flow, gameplay, HUD and hands-free menus.
import { LESSONS, FINALE, settings, LEVELS, UPGRADES, save, storeSave, upValue, storeSettings, SETTING_DEFAULTS, loadedExtra } from "./config.js?v=20261216i";
import { audio, tone, sfx, startLoops, updateLoops, startMusic, setMusic, musicEnabled, setVolume } from "./audio.js?v=20261216i";
import { head, calib, startHead, startIntel, stopHead, stopIntel, pollHead, headSteer, headPitch, headSpeed, steerSignal, gazeSteer } from "./head.js?v=20261216i";
import {
  THREE, camera, setAtmosphere, waveH, DOCK, DOCKS, groundH, isWater, MAP, mapCanvas, showCamp, boat, boatVis, seatModels, showUpgrades,
  splash, emitWake, hitFlash, buildLevel, updateWorld, renderWorld, aimSearchlight, setQuality, getQuality, setWeatherLive,
} from "./world.js?v=20261216i";
import { ai, detectGPU, showBoot, finishBoot, cancelBoot, resetLevelStats, toggleCompact, updateIntelHUD, intelSummary, requestRadio, setRadioSink, genaiReady } from "./intel.js?v=20261216i";

import { playCinematic, skipCinematic, updateCinematic, cine } from "./cinematic.js?v=20261216i";

const $ = (id) => document.getElementById(id);

// ---------------------------------------------------------------- keyboard / mouse input
const keys = {};
addEventListener("keydown", (e) => {
  keys[e.key.toLowerCase()] = true;
  if ((e.key === "p" || e.key === "P" || e.key === "Escape") && mode === "play") pause("Paused.");
  if (e.key === "Escape" && mode === "cinematic") skipCinematic();
  if ((e.key === "i" || e.key === "I") && head.source === "intel") { settings.intelHud = { full: "compact", compact: "off", off: "full" }[settings.intelHud] || "full"; storeSettings(); }
  if (e.key === "Escape" && mode === "settings") closeSettings();
  if (e.key === "Enter") { const b = visibleButtons()[0]; if (b) activate(b); }
});
addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });
const keySteer = () => (keys["arrowright"] || keys["d"] ? 1 : 0) - (keys["arrowleft"] || keys["a"] ? 1 : 0);
const keySpeed = () => (keys["arrowdown"] || keys["s"] || keys[" "] ? -1 : keys["arrowup"] || keys["w"] ? 1 : 0);
document.addEventListener("click", (e) => { const b = e.target.closest(".btn"); if (b) activate(b); });

// ---------------------------------------------------------------- state
let mode = "title";
let levelIndex = 0, level = LEVELS[0];
let people = [], hazards = [], crates = [];
const game = { heading: 0, speed: 0, time: 0 };

function startLevel(i) {
  levelIndex = i; level = LEVELS[i];
  ({ people, hazards, crates } = buildLevel(level));
  setAtmosphere(level);
  Object.assign(game, {
    heading: 0, speed: 0, maxSpeed: upValue("engine"), maxHull: upValue("hull"), hull: upValue("hull"), seats: upValue("seats"),
    passengers: 0, coins: 0, saved: 0, heli: 0, tows: 0, time: 0, penalty: 0, lastHit: 0, shake: 0, firstPick: false,
  });
  boat.position.set(0, 0, 55); boat.rotation.y = 0;
  seatModels.forEach((s) => (s.visible = false));
  showUpgrades(save.up); showCamp(save.rescued);
  resetLevelStats(); game.radioT = 0; game.comfort = null; game.lastHitRadio = -99;
  setupLessons();
  updateHUD();
}

// ---------------------------------------------------------------- cyclone lessons, learned by playing
let lesson = {};
function findWaterAway(minD) {   // a water spot far from the boat, for the rumour
  for (let k = 0; k < 80; k++) {
    const a = Math.random() * Math.PI * 2, d = minD + Math.random() * 80;
    const x = boat.position.x + Math.sin(a) * d, z = boat.position.z + Math.cos(a) * d;
    if (x > MAP.x0 + 30 && x < MAP.x1 - 30 && z > MAP.z0 + 30 && z < 60 && isWater(x, z) && isWater(x + 4, z) && isWater(x - 4, z)) return { x, z };
  }
  return null;
}
function pushBoat(wx, wz, dt) {   // the wind drifts the boat, but never onto land
  const nx = boat.position.x + wx * dt, nz = boat.position.z + wz * dt;
  if (isWater(nx, nz)) { boat.position.x = nx; boat.position.z = nz; }
}
let appaLight = null;
function setupLessons() {
  lesson = { eye: 0, eyeT: 0, down: [], calls: false, rumour: null, fell: false, trusted: false, appa: null, found: false };
  if (levelIndex === 0) {   // storm surge: the houses nearest the coast (south, high z) flood first
    const byCoast = people.slice().sort((a, b) => b.z - a.z);
    byCoast.forEach((p, i) => { p.total = p.distress = 115 + i * 75; p.bar.visible = true; p.surge = true; });
  }
  if (level.appa) {   // Appa: on his overturned boat, flashing his torch, on no map
    const p = people[0]; lesson.appa = p;
    p.x = level.appa[0]; p.z = level.appa[1]; p.g.position.set(p.x, 0, p.z);
    p.house.visible = false; p.flag.visible = false; p.body.position.y = 0.95; p.appa = true;
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 5.2, 12, 1, false, 0, Math.PI), new THREE.MeshStandardMaterial({ color: 0x2b6cb0, roughness: 0.8, side: THREE.DoubleSide }));
    hull.rotation.z = Math.PI / 2; hull.rotation.y = Math.PI / 2; hull.position.y = 0.2; p.g.add(hull);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.2, 160, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    beam.position.y = 80; p.g.add(beam); p.beam = beam;   // a tall beam of light so you can see where Appa is from far away
    appaLight = new THREE.PointLight(0xfff1c2, 0, 120, 1.4); appaLight.position.set(1.6, 7.6, -1.2); p.g.add(appaLight);
    p.beacon.scale.setScalar(1.8); p.beacon.material.color.setHex(0xfff1c2); p.beacon.material.emissive && p.beacon.material.emissive.setHex(0xfff1c2);
  } else if (appaLight) { appaLight = null; }
}
function updateLessons(dt, t) {
  const tt = game.time;
  if (levelIndex === 0) for (const p of people) if (p.surge && p.state === "waiting") {   // floodwater climbs the walls
    const f = Math.max(0, p.distress / p.total); p.house.position.y = -(1 - f) * 2.8;
  }
  if (levelIndex === 1) {   // the eye of the storm
    const a = level.atmo;
    if (lesson.eye === 0) { pushBoat(0.9, 0, dt); if (tt > 70) {
      lesson.eye = 1; lesson.eyeT = 0; setWeatherLive(0.08, null, 0.35);
      lesson.down = people.filter((p) => p.state === "waiting").sort(() => Math.random() - 0.5).slice(0, 2);
      lesson.down.forEach((p) => { p.down = true; });
      say("Leela", "Mira… the wind just stopped. Everything's quiet.", 4500);
      setTimeout(() => mode === "play" && lesson.down.length && say("Villager", "It's over! The storm's gone, I'm going down to find my goats!", 4500), 5000);
    } }
    else if (lesson.eye === 1) {
      lesson.eyeT += dt;
      for (const p of lesson.down) p.body.position.y = Math.max(0.15, 1.35 - lesson.eyeT * 0.25);   // climbing down off the roof
      if (lesson.eyeT > 18) {
        lesson.eye = 2; lesson.eyeT = 0; setWeatherLive(1, [5, 11], a.waves * 1.3);
        if (settings.shake) game.shake = 0.4; hitFlash(0.3);
        for (const p of lesson.down) if (p.state === "waiting" && isFinite(p.total)) { p.distress = Math.min(p.distress, p.total * 0.22); p.warned = true; p.ring.material.color.setHex(0xff4d4d); }
        toast("💨 The wind is back, from the other side!", 3000);
        say("Leela", lesson.down.some((p) => p.state === "waiting") ? "It's back! Blowing the other way! The people who came down are in the water!" : "It's back! Blowing the other way!", 5500);
      }
    }
    else if (lesson.eye === 2) { lesson.eyeT += dt; pushBoat(lesson.eyeT < 14 ? -2.4 : -0.9, 0, dt);
      if (lesson.eyeT > 14 && lesson.eyeT - dt <= 14) setWeatherLive(a.rain, a.thunder, a.waves); }
  }
  if (levelIndex === 2) {   // two calls: one official, one rumour. The player decides where to go.
    if (!lesson.calls && tt > 30) {
      lesson.calls = true;
      const real = people.filter((p) => p.state === "waiting").sort((a, b) => Math.hypot(b.x - boat.position.x, b.z - boat.position.z) - Math.hypot(a.x - boat.position.x, a.z - boat.position.z))[0];
      const spot = findWaterAway(140);
      if (real && spot) {
        real.official = true; lesson.rumour = { ...spot };
        say("Control Room 📻", "Official report: one person trapped on the roof of their house. Marked ! on your map.", 5000);
        setTimeout(() => mode === "play" && say("Unknown caller 📞", "Everyone's trapped by the old temple! Forget the others, go now!", 5000), 5300);
        toast("📻 Two calls: ! official report   ? unknown caller", 4200);
      }
    }
    const r = lesson.rumour;
    if (r && Math.hypot(r.x - boat.position.x, r.z - boat.position.z) < 14) {
      lesson.rumour = null; lesson.fell = true; game.penalty += 15;
      toast("Nobody here. −15 s", 3200); say("Mira", "There's no one here… and the others are still waiting.", 4500);
    }
  }
  if (lesson.appa && lesson.appa.state === "waiting") {   // Appa's torch: three flashes, a pause, again
    const p = lesson.appa, ph = (t % 4), on = ph < 1.5 && (ph % 0.5) < 0.25;
    p.beacon.material.emissiveIntensity = on ? 14 : 0.2; appaLight.intensity = on ? 90 : 0; p.beam.material.opacity = on ? 0.26 : 0.12;
    if (!lesson.found && Math.hypot(p.x - boat.position.x, p.z - boat.position.z) < 95) {
      lesson.found = true; sfx.coin(); toast("🔦 A light! It's Appa!", 3500);
      say("Appa", "Mira?! Mira, over here! I'm here!", 5000);
    }
  }
}
// ---------------------------------------------------------------- HUD
let subTimer = null, toastTimer = null;
function say(who, text, ms = 4500) {
  const el = $("subtitle"); el.innerHTML = `<b>${who}:</b> ${text}`; el.style.display = "block";
  clearTimeout(subTimer); subTimer = setTimeout(() => (el.style.display = "none"), ms);
  try {
    if (window.speechSynthesis && who === "Leela" && settings.voices) { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 1.05; speechSynthesis.speak(u); }
  } catch (e) { /* no speech */ }
}
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
// Leela's live radio: text streams in while the LLM on the laptop writes it, then she speaks it.
setRadioSink((text, meta, done) => {
  const el = $("subtitle"), d = (head.genai && head.genai.device) || "NPU";
  const tag = meta ? `<span class="genTag">✨ written live by generative AI on the ${esc(meta.device)} · ${(meta.ms / 1000).toFixed(1)} s · ${meta.tps} tokens/s</span>`
    : `<span class="genTag live">✨ generating on the ${esc(d)}…</span>`;
  el.innerHTML = `<b>Leela 📻:</b> ${esc(text)} ${tag}`; el.style.display = "block"; clearTimeout(subTimer);
  if (done) {
    subTimer = setTimeout(() => (el.style.display = "none"), 7000);
    try { if (window.speechSynthesis && settings.voices) { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 1.05; speechSynthesis.speak(u); } } catch (e) { /* no speech */ }
  }
});
function radioCtx() {
  const a = level.atmo;
  return { chapter: level.name, left: remaining(), saved: game.saved, hull: Math.round((game.hull / game.maxHull) * 100),
    weather: a.storm ? "storm, thunder and big waves" : a.searchlight === 2 ? "thick fog" : a.rain > 0.5 ? "heavy rain at dusk" : "rain" };
}
const radio = (event, gap) => mode === "play" && requestRadio(event, radioCtx(), game.time, gap);
function toast(text, ms = 1800) {
  const el = $("toast"); el.textContent = text; el.style.display = "block";
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (el.style.display = "none"), ms);
}
const remaining = () => people.filter((p) => p.state === "waiting").length;
function updateHUD() {
  const rem = remaining();
  const ap = lesson.appa;
  if (ap && ap.state === "waiting") { $("objective").textContent = `Find Appa: ${Math.round(Math.hypot(ap.x - boat.position.x, ap.z - boat.position.z))} m (yellow A on the map)`; }
  else if (ap && game.passengers > 0) { $("objective").textContent = "Bring Appa home to the green dock"; }
  else $("objective").textContent = game.passengers >= game.seats ? "Boat full: return to the green dock"
    : rem === 0 && game.passengers > 0 ? "Bring everyone to the green dock" : `Rescue ${rem} more`;
  $("chapterTag").textContent = `Chapter ${levelIndex + 1}: ${level.name}`;
  $("coins").textContent = "🪙 " + (save.coins + game.coins);
  const icons = $("seatIcons"); icons.innerHTML = "";
  for (let i = 0; i < game.seats; i++) { const d = document.createElement("div"); d.className = "seat" + (i < game.passengers ? " full" : ""); icons.appendChild(d); }
  const pct = (game.hull / game.maxHull) * 100;
  $("hullfill").style.width = pct + "%";
  $("hullfill").style.background = pct > 50 ? "var(--good)" : pct > 25 ? "#ffd166" : "var(--bad)";
  $("hullnum").textContent = `${Math.round(game.hull)} / ${game.maxHull}`;
}
const mm = $("minimap").getContext("2d");
function drawMinimap() {
  const W = 170, c = W / 2, s = 0.34, R = W / 2 - 9;   // 0.34 px per metre: about 500 m across
  mm.clearRect(0, 0, W, W); mm.save(); mm.beginPath(); mm.arc(c, c, W / 2 - 2, 0, Math.PI * 2); mm.clip();
  // terrain picture, rotated so the boat always points up
  mm.translate(c, c); mm.rotate(game.heading); mm.scale(s, s); mm.translate(-boat.position.x, -boat.position.z);
  mm.globalAlpha = 0.9; mm.drawImage(mapCanvas, MAP.x0, MAP.z0, MAP.x1 - MAP.x0, MAP.z1 - MAP.z0); mm.globalAlpha = 1;
  mm.setTransform(1, 0, 0, 1, 0, 0);
  const cs = Math.cos(game.heading), sn = Math.sin(game.heading);
  const toM = (x, z) => { const dx = (x - boat.position.x) * s, dz = (z - boat.position.z) * s; let px = dx * cs - dz * sn, pz = dx * sn + dz * cs;
    const d = Math.hypot(px, pz), edge = d > R; if (edge) { px *= R / d; pz *= R / d; } return [c + px, c + pz, edge]; };
  mm.font = "bold 17px sans-serif"; mm.textAlign = "center"; mm.textBaseline = "middle";
  if (lesson.rumour) { const [x, z] = toM(lesson.rumour.x, lesson.rumour.z); mm.fillStyle = "#c792ff"; mm.fillText("?", x, z); }
  if (lesson.appa && lesson.appa.state === "waiting") { const [x, z, edge] = toM(lesson.appa.x, lesson.appa.z), pulse = 6 + Math.sin(performance.now() / 180) * 2;
    mm.fillStyle = "#fff1a8"; mm.beginPath(); mm.arc(x, z, edge ? 6 : pulse + 2, 0, 7); mm.fill(); mm.strokeStyle = "#ff9a3d"; mm.lineWidth = 3; mm.beginPath(); mm.arc(x, z, (edge ? 6 : pulse + 2) + 3, 0, 7); mm.stroke();
    mm.fillStyle = "#0b1424"; mm.font = "bold 11px sans-serif"; mm.fillText("A", x, z + 0.5); mm.font = "bold 17px sans-serif"; }
  for (const p of people) if (p.official && p.state === "waiting") { const [x, z] = toM(p.x, p.z); mm.strokeStyle = "#5cb8ff"; mm.lineWidth = 2; mm.beginPath(); mm.arc(x, z, 9, 0, 7); mm.stroke(); mm.fillStyle = "#5cb8ff"; mm.fillText("!", x + 13, z - 9); }
  for (const d of DOCKS) { const [x, z] = toM(d.x, d.z); mm.fillStyle = "#3ddc84"; mm.beginPath(); mm.arc(x, z, 6, 0, 7); mm.fill(); }
  for (const p of people) if (p.state === "waiting" && !p.appa) {
    const [x, z, edge] = toM(p.x, p.z), f = isFinite(p.total) ? p.distress / p.total : 1;
    mm.fillStyle = f < 0.25 ? "#ff3b3b" : f < 0.6 ? "#ffb020" : "#ffe066";
    mm.beginPath(); mm.arc(x, z, edge ? 4 : (f < 0.25 ? 6 : 5), 0, 7); mm.fill();
    if (edge) { mm.strokeStyle = mm.fillStyle; mm.lineWidth = 2; mm.beginPath(); mm.arc(x, z, 7, 0, 7); mm.stroke(); }
  }
  mm.translate(c, c); mm.fillStyle = "#fff"; mm.strokeStyle = "#000"; mm.lineWidth = 1.5;
  mm.beginPath(); mm.moveTo(0, -9); mm.lineTo(6, 7); mm.lineTo(-6, 7); mm.closePath(); mm.fill(); mm.stroke(); mm.restore();
}

// ---------------------------------------------------------------- screens and dwell-to-select buttons
const screens = ["sSettings", "sTitle", "sLoad", "sCalib", "sMenu", "sChapters", "sGarage", "sStory", "sPause", "sCount", "sResults", "sCine", "sIntel", "sLearn"];
function show(id) {
  screens.forEach((s) => $(s).classList.toggle("show", s === id));
  $("hud").style.display = (id === null || id === "sPause" || id === "sCount") ? "block" : "none";
}
function visibleButtons() {
  return [...document.querySelectorAll(".screen.show .btn")].filter((b) => b.offsetParent !== null && !b.disabled);
}

// Hands-free menus. The orange ring always sits ON a button:
//   turn / tilt LEFT or RIGHT, bend DOWN or lift UP  -> jump to the next button in that direction
//   open your MOUTH (and hold briefly)                 -> select   (or "hold still on a button" if chosen in Settings)
const cursor = { x: innerWidth / 2, y: innerHeight / 2, focus: null, armed: true, repeatT: 0, sel: 0, mouthLock: true, t: 0, key: "" };
const BACKS = ["back", "title", "loadBack", "calBack", "setBack", "quit"];
const NAV_ON = 0.42, NAV_OFF = 0.22, MOUTH_HOLD = 0.35;
function navMove(btns, dx, dy) {
  const c = cursor.focus.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2;
  let best = null, bs = 1e9;
  for (const b of btns) {
    if (b === cursor.focus) continue;
    const r = b.getBoundingClientRect(), x = r.left + r.width / 2 - cx, y = r.top + r.height / 2 - cy;
    const along = dx ? x * dx : y * dy, across = dx ? Math.abs(y) : Math.abs(x);
    if (along < 8) continue;                                  // must lie in that direction
    const score = along + across * 2.2;
    if (score < bs) { bs = score; best = b; }
  }
  if (best) { cursor.focus = best; cursor.sel = 0; cursor.t = 0; sfx.tick(0.3); }
}
function clearBtn(b) { b.classList.remove("hot"); b.querySelector(".fill").style.width = "0"; }
function updateCursor(dt) {
  const el = $("cursor"), btns = visibleButtons(), hint = $("navHint");
  const active = settings.useHead && head.ready && btns.length && mode !== "calib";
  document.querySelectorAll(".btn").forEach((b) => { if (!active || b !== cursor.focus) clearBtn(b); });
  if (!active) { el.style.display = "none"; hint.style.display = "none"; cursor.focus = null; cursor.mouthLock = true; return; }
  // a new screen: start on its first button, and wait for the mouth to close before anything can be selected
  const key = btns.map((b) => b.dataset.act).join("|");
  if (key !== cursor.key || !btns.includes(cursor.focus)) { cursor.key = key; cursor.focus = btns.includes(cursor.focus) ? cursor.focus : (btns.find((b) => !BACKS.includes(b.dataset.act)) || btns[0]); cursor.mouthLock = true; cursor.sel = 0; cursor.t = 0; cursor.armed = false; }
  const s = head.face ? headSteer(false) : 0, p = head.face ? headPitch() : 0;   // -1 left .. +1 right, -1 up .. +1 down
  const big = Math.max(Math.abs(s), Math.abs(p));
  if (big < NAV_OFF) { cursor.armed = true; cursor.repeatT = 0; }
  else if (big > NAV_ON) {
    cursor.repeatT -= dt;
    if (cursor.armed || cursor.repeatT <= 0) {               // one step per tilt; keep holding to keep moving
      if (Math.abs(s) >= Math.abs(p)) navMove(btns, Math.sign(s), 0); else navMove(btns, 0, Math.sign(p));
      cursor.armed = false; cursor.repeatT = 0.75;
    }
  }
  const b = cursor.focus, r = b.getBoundingClientRect();
  b.classList.add("hot");
  // the ring sits on the button and leans a little the way your head points, so you can see the input
  const tx = r.left + r.width / 2 + s * Math.min(40, r.width * 0.25), ty = r.top + r.height / 2 + p * Math.min(24, r.height * 0.25);
  cursor.x += (tx - cursor.x) * Math.min(1, dt * 14); cursor.y += (ty - cursor.y) * Math.min(1, dt * 14);
  el.style.display = "block"; el.style.left = cursor.x + "px"; el.style.top = cursor.y + "px";
  el.classList.toggle("lost", !head.face);
  // select
  let prog = 0;
  if (settings.selectBy === "hold") {
    cursor.t = big < NAV_OFF && head.face ? cursor.t + dt : 0;
    prog = cursor.t / (settings.dwell * (mode === "cinematic" ? 2 : 1));
    hint.textContent = "Turn / tilt to move · hold still on a button to select";
  } else {
    const open = head.face && head.mouth - calib.mouth0 > calib.mouthOpen * 0.8;
    if (!open && head.face) cursor.mouthLock = false;
    cursor.sel = open && !cursor.mouthLock ? cursor.sel + dt : Math.max(0, cursor.sel - dt * 3);
    prog = cursor.sel / MOUTH_HOLD;
    hint.textContent = head.face ? "Turn / tilt to move · open your mouth to select" : "Face not found: look at the screen";
  }
  hint.style.display = "block";
  b.querySelector(".fill").style.width = Math.min(100, prog * 100) + "%";
  if (prog >= 1) { cursor.sel = 0; cursor.t = 0; cursor.mouthLock = true; activate(b); }
}

function activate(btn) {
  const act = btn.dataset.act; if (!act || btn.disabled) return;
  audio(); startLoops(); startMusic(); sfx.select();
  if (act === "startHead") beginHead();
  else if (act === "startIntel") beginIntel();
  else if (act === "bootGo") finishBoot();
  else if (act === "startKeys") { settings.useHead = false; if (mode === "calib" && cal.back !== goTitle) { cal.back(); refreshSettings(); } else playIntro(openMenu); }
  else if (act === "settings") openSettings();
  else if (act === "setBack") closeSettings();
  else if (act === "setReset") { Object.assign(settings, SETTING_DEFAULTS); setMusic(true); setVolume(settings.volume); refreshSettings(); toast("Settings reset"); }
  else if (act === "title") goTitle();
  else if (act === "loadBack") { cancelBoot(); stopIntel(); if (settings.useHead && !head.ready) settings.useHead = false; loadBack(); }
  else if (act === "calBack") cal.back();
  else if (act === "toKeys") { settings.useHead = false; refreshSettings(); toast("Keyboard controls: ← → steer · ↑ fast · ↓ stop"); }
  else if (act === "toHead") { if (head.ready && head.source === "mediapipe") { settings.useHead = true; startCalib(backToSettings, backToSettings); } else beginHead(backToSettings, backToSettings); }
  else if (act === "toIntel") beginIntel(backToSettings, backToSettings);
  else if (act === "deadDown") { settings.dead = Math.max(0.04, +(settings.dead - 0.02).toFixed(2)); refreshSettings(); }
  else if (act === "deadUp") { settings.dead = Math.min(0.36, +(settings.dead + 0.02).toFixed(2)); refreshSettings(); }
  else if (act === "selectBy") { settings.selectBy = settings.selectBy === "hold" ? "mouth" : "hold"; refreshSettings(); }
  else if (act === "dwellDown") { settings.dwell = Math.max(0.6, +(settings.dwell - 0.2).toFixed(1)); refreshSettings(); }
  else if (act === "dwellUp") { settings.dwell = Math.min(3.0, +(settings.dwell + 0.2).toFixed(1)); refreshSettings(); }
  else if (act === "shake") { settings.shake = !settings.shake; refreshSettings(); }
  else if (act === "voices") { settings.voices = !settings.voices; if (!settings.voices) try { speechSynthesis.cancel(); } catch (e) {} refreshSettings(); }
  else if (act === "quality") { setQuality(getQuality() === "high" ? "low" : "high"); refreshSettings(); }
  else if (act === "intelHud") { settings.intelHud = { full: "compact", compact: "off", off: "full" }[settings.intelHud] || "full"; refreshSettings(); }
  else if (act === "volDown") { settings.volume = Math.max(0, +(settings.volume - 0.1).toFixed(1)); setVolume(settings.volume); refreshSettings(); }
  else if (act === "volUp") { settings.volume = Math.min(1, +(settings.volume + 0.1).toFixed(1)); setVolume(settings.volume); refreshSettings(); }
  else if (act === "story") playIntro(openMenu);
  else if (act === "skipCine") skipCinematic();
  else if (act === "continue") openChapter(Math.min(save.unlocked, LEVELS.length) - 1);
  else if (act === "chapters") openChapters();
  else if (act === "learnNext") show("sResults");
  else if (act === "garage") openGarage();
  else if (act === "back") openMenu();
  else if (act.startsWith("ch:")) openChapter(+act.slice(3));
  else if (act.startsWith("up:")) buy(act.slice(3));
  else if (act === "skipStory") beginPlay();
  else if (act === "resume") startCountdown();
  else if (act === "recal") {
    if (!head.ready) { toast("Turn on head tracking first", 2200); return; }
    settings.useHead = true;
    if (mode === "settings") startCalib(backToSettings, backToSettings);
    else startCalib(() => { mode = "paused"; show("sPause"); }, () => { mode = "paused"; show("sPause"); });
  }
  else if (act === "sensDown") { settings.sens = Math.max(0.5, +(settings.sens - 0.1).toFixed(2)); refreshSettings(); }
  else if (act === "sensUp") { settings.sens = Math.min(2.0, +(settings.sens + 0.1).toFixed(2)); refreshSettings(); }
  else if (act === "calm") { settings.calm = !settings.calm; refreshSettings(); }
  else if (act === "invert") { settings.invert = !settings.invert; refreshSettings(); }
  else if (act === "music") { setMusic(!musicEnabled()); refreshSettings(); }
  else if (act === "quit") openMenu();
  else if (act === "again") openChapter(levelIndex, true);
  else if (act === "next") openChapter(Math.min(levelIndex + 1, LEVELS.length - 1));
}
const onOff = (v) => (v ? "ON" : "OFF");
function refreshSettings() {
  const cur = !settings.useHead ? "keyboard" : head.source === "intel" ? "intel" : "head";
  $("setMode").textContent = "Now using: " + { keyboard: "⌨ keyboard / mouse", head: "🙂 head tracking (webcam)", intel: "⚡ Intel AI PC mode (OpenVINO tracker)" }[cur];
  document.querySelectorAll("#sSettings [data-act=toKeys],#sSettings [data-act=toHead],#sSettings [data-act=toIntel]").forEach((b) =>
    b.classList.toggle("on", b.dataset.act === { keyboard: "toKeys", head: "toHead", intel: "toIntel" }[cur]));
  $("sensLbl").textContent = `${Math.round(settings.sens * 100)}%`;
  $("deadLbl").textContent = `${Math.round(settings.dead * 100)}%`;
  $("dwellLbl").textContent = `${settings.dwell.toFixed(1)} s`;
  $("selLbl").textContent = `Select by: ${settings.selectBy === "hold" ? "holding still" : "opening mouth"}`;
  $("invLbl").textContent = `Invert steering: ${onOff(settings.invert)}`;
  $("calmLbl").textContent = `Calm mode: ${onOff(settings.calm)}`;
  $("shakeLbl").textContent = `Camera shake: ${onOff(settings.shake)}`;
  $("qualLbl").textContent = `Graphics: ${getQuality() === "high" ? "High" : "Low"}`;
  $("hudLbl").textContent = `Intel panel: ${{ full: "Full", compact: "Small", off: "Hidden" }[settings.intelHud]}`;
  $("volLbl").textContent = `${Math.round(settings.volume * 100)}%`;
  $("musicLbl").textContent = `Music: ${onOff(musicEnabled())}`;
  $("voiceLbl").textContent = `Voices: ${onOff(settings.voices)}`;
  storeSettings({ music: musicEnabled(), quality: getQuality() });
}

// ---------------------------------------------------------------- settings screen and back navigation
let setFrom = "sTitle", setPrevMode = "title", loadBack = () => goTitle();
function goTitle() { mode = "title"; show("sTitle"); }
function openSettings(keepOrigin = false) {
  if (mode !== "settings" && !keepOrigin) { setFrom = (document.querySelector(".screen.show") || {}).id || "sTitle"; setPrevMode = mode; }
  mode = "settings"; refreshSettings(); show("sSettings");
  $("setBackLbl").textContent = { sPause: "← Back to the game", sMenu: "← Back to the menu", sTitle: "← Back", sResults: "← Back" }[setFrom] || "← Back";
}
function backToSettings() { openSettings(true); }
function closeSettings() { mode = setPrevMode; show(setFrom); if (setFrom === "sMenu") openMenu(); }

// ---------------------------------------------------------------- menus
function openMenu() {
  mode = "menu";
  $("menuCoins").textContent = `🪙 ${save.coins} coins · ${save.rescued} people rescued so far`;
  $("continueLbl").textContent = `▶ Play Chapter ${Math.min(save.unlocked, LEVELS.length)}`;
  showCamp(save.rescued); show("sMenu");
}
function openChapters() {
  mode = "menu";
  LEVELS.forEach((lv, i) => {
    const b = $("ch" + i), locked = i >= save.unlocked && i !== LEVELS.length - 1;   // the last chapter, saving Appa, is always open
    b.disabled = locked;
    b.querySelector(".lbl").innerHTML = `${i + 1}. ${lv.name}<br><small>${locked ? "🔒 Locked" : "★".repeat(save.stars[i]) + "☆".repeat(3 - save.stars[i])}</small>`;
  });
  show("sChapters");
}
function openGarage() { mode = "menu"; refreshGarage(); show("sGarage"); }
function refreshGarage() {
  $("garageCoins").textContent = `🪙 ${save.coins} coins`;
  for (const part of Object.keys(UPGRADES)) {
    const u = UPGRADES[part], lvl = save.up[part], max = lvl >= u.costs.length, b = $("up-" + part);
    const next = max ? "MAX" : `${u.values[lvl + 1]}${u.unit} · 🪙 ${u.costs[lvl]}`;
    b.querySelector(".lbl").innerHTML = `${u.name}: ${u.values[lvl]}${u.unit}<br><small>${max ? "Fully upgraded" : "Next: " + next}</small>`;
    b.disabled = max || save.coins < u.costs[lvl];
  }
  showUpgrades(save.up);
}
function buy(part) {
  const u = UPGRADES[part], lvl = save.up[part];
  if (lvl >= u.costs.length || save.coins < u.costs[lvl]) return;
  save.coins -= u.costs[lvl]; save.up[part]++; storeSave(); sfx.buy();
  $("garageMsg").textContent = { engine: "Arjun: “More power! Hold on tight.”", hull: "Arjun: “Steel plates. Logs won't scare you now.”", seats: "Arjun: “Two more seats. Fewer trips!”" }[part];
  refreshGarage();
}

// ---------------------------------------------------------------- camera start and calibration
function playIntro(done) {
  mode = "cinematic"; show("sCine"); $("hud").style.display = "none";
  const finish = () => { try { startLevel(Math.min(save.unlocked, LEVELS.length) - 1); } catch (e) { console.error(e); } done(); };
  try { playCinematic(finish); } catch (e) { console.error("Story failed to start", e); finish(); }
}
async function beginHead(after = () => playIntro(openMenu), back = goTitle) {
  loadBack = back; mode = "loading"; show("sLoad"); $("loadFallback").style.display = "none";
  $("loadMsg").textContent = "Starting camera and head tracking…";
  $("loadHint").textContent = "Allow camera access when the browser asks. Nothing is recorded or uploaded: tracking runs on your device.";
  const fb = setTimeout(() => { $("loadFallback").style.display = "flex"; }, 12000);
  try { await startHead($("cam")); clearTimeout(fb); if (mode !== "loading") return; settings.useHead = true; startCalib(after, back); }
  catch (e) { failHead(fb); }
}
async function beginIntel(after = () => playIntro(openMenu), back = goTitle) {
  loadBack = back; mode = "loading"; show("sLoad"); $("loadFallback").style.display = "none";
  $("loadMsg").textContent = "Connecting to the Intel OpenVINO tracker…";
  $("loadHint").textContent = "It runs the head-tracking AI on this laptop's Intel NPU.";
  try {
    await startIntel(); if (mode !== "loading") { stopIntel(); return; } settings.useHead = true;
    mode = "boot"; show("sIntel");
    showBoot(() => startCalib(after, back));
  } catch (e) {
    $("loadMsg").textContent = "Intel tracker not found.";
    $("loadHint").innerHTML = "On the Intel AI PC, double-click <b>intel\\run_intel.bat</b> in the project folder and wait for the line <i>WebSocket: ws://127.0.0.1:8766</i>. Then try again, or play with the keyboard below.";
    $("loadFallback").style.display = "flex";
  }
}
function failHead(fb) {
  {
    clearTimeout(fb); mode = "loading"; show("sLoad"); $("loadMsg").textContent = "Camera or head tracking could not start.";
    $("loadHint").textContent = "Check the camera permission (icon in the address bar) and that no other app is using the camera. You can still play with the keyboard.";
    $("loadFallback").style.display = "flex";
  }
}
const cal = { step: 0, t: 0, wait: 0, acc: {}, n: 0, done: null, back: () => goTitle() };
const CAL_TEXT = [
  "Sit comfortably and look at the orange dot.",
  "Turn or tilt your head LEFT, only as far as is comfortable, and hold.",
  "Now turn or tilt your head RIGHT, only as far as is comfortable, and hold.",
  "Open your mouth wide and hold. That's your BRAKE.",
  "Now bend your head DOWN a little and hold. That's FULL SPEED.",
  "Calibrated! Turn or tilt to steer, bend down to go fast, open your mouth to stop.",
];
const HOLD = [3, 1, 1, 0.8, 0.8];
function startCalib(done, back = goTitle) { mode = "calib"; Object.assign(cal, { step: 0, t: 0, wait: 0, acc: {}, n: 0, done, back }); show("sCalib"); }
function calNext() { Object.assign(cal, { step: cal.step + 1, t: 0, wait: 0, acc: {}, n: 0 }); sfx.select(); }
function updateCalib(dt) {
  if (cal.step > 4) return;
  if (!head.face) { $("calibText").textContent = "Looking for your face… face the camera and check the lighting."; return; }
  $("calibText").textContent = CAL_TEXT[cal.step] + (cal.step >= 3 && cal.wait > 6 ? "  (or wait, it will skip)" : "");
  cal.wait += dt;
  const a = cal.acc, add = (k, v) => (a[k] = (a[k] || 0) + v);
  let ok = false;
  if (cal.step === 0) { ok = true; add("yaw", head.yaw); add("pitch", head.pitch); add("roll", head.roll); add("mouth", head.mouth); add("size", head.size); add("gx", head.gazeX); }
  else if (cal.step === 1) {
    // the direction is LEARNED here (works with mirrored and normal webcams): whatever you do now is "left"
    calib.flip = 1; const sg = steerSignal(); ok = Math.abs(sg) > 0.25; if (ok) { add("s", sg); add("gx", head.gazeX); }
  }
  else if (cal.step === 2) { const sg = steerSignal(); ok = sg > 0.22; if (ok) add("s", sg); }
  else if (cal.step === 3) { const d = head.mouth - calib.mouth0; ok = d > 0.04; if (ok) add("d", d); }
  else if (cal.step === 4) { const d = head.pitch - calib.pitch0; ok = Math.abs(d) > 0.03 && Math.abs(steerSignal()) < 0.5; if (ok) add("d", d); }
  if (ok) { cal.t += dt; cal.n++; } else cal.t = Math.max(0, cal.t - dt * 2);
  $("calibFill").style.width = Math.min(100, (cal.t / HOLD[cal.step]) * 100) + "%";
  const skip = cal.step >= 3 && cal.wait > 9;   // brake / boost steps are optional
  if (cal.t >= HOLD[cal.step] || skip) {
    const n = Math.max(1, cal.n);
    if (cal.step === 0) Object.assign(calib, { yaw0: a.yaw / n, pitch0: a.pitch / n, roll0: a.roll / n, mouth0: a.mouth / n, size0: a.size / n, gaze0: a.gx / n });
    else if (cal.step === 1) {
      calib.flip = a.s < 0 ? 1 : -1; calib.rangeL = Math.max(0.3, Math.abs(a.s / n) * 0.85);
      const dg = a.gx / n - calib.gaze0; if (head.hasGaze && Math.abs(dg) > 0.02) calib.gazeFlip = dg > 0 ? -1 : 1;   // looking left = negative
    }
    else if (cal.step === 2) calib.rangeR = Math.max(0.3, a.s / n * 0.85);
    else if (cal.step === 3 && !skip) calib.mouthOpen = Math.max(0.03, (a.d / n) * 0.5);
    else if (cal.step === 4 && !skip) { calib.pitchDown = (a.d / n) * 0.8; calib.pitchSign = Math.sign(calib.pitchDown) || 1; }
    calNext();
    if (cal.step === 5) { $("calibText").textContent = CAL_TEXT[5]; $("calibFill").style.width = "100%"; cal.step = 6; setTimeout(() => mode === "calib" && cal.done && cal.done(), 1800); }
  }
}

// ---------------------------------------------------------------- story, play, pause, results
let storyIdx = 0, storyT = 0;
function setStory(text) { const el = $("storyText"); el.style.animation = "none"; void el.offsetHeight; el.style.animation = ""; el.textContent = text; }
function openChapter(i, skipStory = false) {
  startLevel(i);
  if (skipStory) { beginPlay(); return; }
  mode = "story"; storyIdx = 0; storyT = 0; setStory(level.story[0]); show("sStory");
}
function updateStory(dt) {
  storyT += dt;
  if (storyT > 3.8) { storyT = 0; storyIdx++; if (storyIdx >= level.story.length) beginPlay(); else setStory(level.story[storyIdx]); }
}
function beginPlay() {
  mode = "play"; show(null);
  setTimeout(() => say("Leela", level.intro, 5500), 500);
  game.radioT = 0;
}
function pause(why) { if (mode !== "play") return; mode = "paused"; $("pauseWhy").textContent = why; refreshSettings(); show("sPause"); }
let countT = 0;
function startCountdown() { mode = "count"; countT = 3; show("sCount"); }

function finish() {
  mode = "results";
  let stars = 1; if (game.heli === 0) stars++; if (game.heli === 0 && game.hull > game.maxHull / 2 && game.tows === 0) stars++;
  const bonus = stars * 25; game.coins += bonus;
  save.coins += game.coins; save.rescued += game.saved;
  save.stars[levelIndex] = Math.max(save.stars[levelIndex], stars);
  save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, levelIndex + 2));
  storeSave();
  $("resTitle").textContent = `${level.appa ? "Appa is home!" : `Chapter ${levelIndex + 1} complete: ${game.heli === 0 ? "everyone is home!" : "everyone is safe."}`}`;
  $("stars").textContent = "★".repeat(stars) + "☆".repeat(3 - stars);
  $("resSaved").textContent = `Rescued by Mira: ${game.saved}   ·   Helicopter pick-ups: ${game.heli}`;
  $("resCoins").textContent = `Coins earned: ${game.coins} (includes ${bonus} star bonus)`;
  const tt = Math.round(game.time + game.penalty);
  $("resTime").textContent = `Time: ${Math.floor(tt / 60)}:${String(tt % 60).padStart(2, "0")}`;
  $("resIntel").innerHTML = head.source === "intel" ? intelSummary() : ""; $("resIntel").style.display = head.source === "intel" ? "block" : "none";
  const last = levelIndex >= LEVELS.length - 1;
  $("nextBtn").style.display = last ? "none" : "";
  const L = LESSONS[levelIndex], lost = (list) => list.filter((p) => p.state === "heli").length;
  let happened = "";
  if (levelIndex === 0) { const first = people.slice().sort((a, b) => b.z - a.z)[0];
    happened = first && first.state === "heli" ? "The house nearest the coast flooded first, before you reached it, and a helicopter had to take that family."
      : game.heli ? "You saw the water climb up the walls, and the houses nearest the coast went under first." : "You reached the houses nearest the coast before the water covered them. Those homes were always going to flood first."; }
  if (levelIndex === 1) { const d = lesson.down || [];
    happened = !d.length ? "When the storm went quiet, it wasn't over: the wind came back from the other side and pushed your boat."
      : `When the storm went quiet, ${d.length} villagers thought it was over and climbed down. Then the wind came back from the other side${lost(d) ? ", and a helicopter had to rescue " + (lost(d) > 1 ? "them" : "one of them") : ", and you had to race to save them"}.`; }
  if (levelIndex === 2) happened = lesson.fell ? "You went where the unknown caller said and found nobody, while real people kept waiting."
      : lesson.trusted ? "You followed the official report and found a real person who needed help." : "Two calls came in: one official, one from an unknown caller. Only one was true.";
  if (levelIndex === 3) happened = "You found Appa because he stayed with his boat and kept flashing his torch: a fisherman saw the light and reported where it was.";
  $("resLearn").innerHTML = L ? `<div class="lkick">🎓 What just happened</div><h3>${esc(L.title)}</h3><p class="lnote">${esc(happened)}</p>`
    + `<p>${esc(L.rule)} <span class="lsrc">Source: ${esc(L.src)}</span></p>`
    + (last ? `<p class="lfin">${esc(FINALE)}</p><p>And you did all of this without your hands, just like Mira. Many people live this way every day, so games, apps and buildings should be designed for them too.</p>` : "") : "";
  $("resEnd").textContent = last ? "Appa is home. Sagarpur is safe. Thank you for playing Last Light." : "";
  sfx.dock(); show($("resLearn").innerHTML ? "sLearn" : "sResults");
}

// ---------------------------------------------------------------- gameplay
const fwd = new THREE.Vector3();
function updatePlay(dt, t) {
  game.time += dt;
  if (settings.useHead && head.ready && !head.face && performance.now() - head.lastSeen > 1000) {
    pause("Face not found. Rest your neck, then look back at the screen. Open your mouth on Resume to continue."); return;
  }
  const steer = settings.useHead ? (head.face ? headSteer() : 0) : keySteer();

  // speed: slow down automatically near a person you can pick up, or the dock
  const nearPerson = people.some((p) => p.state === "waiting" && game.passengers < game.seats && Math.hypot(p.x - boat.position.x, p.z - boat.position.z) < 13);
  const nearDock = game.passengers > 0 && DOCKS.some((d) => Math.hypot(d.x - boat.position.x, d.z - boat.position.z) < 16);
  // speed: bend down = full speed, open mouth = brake, otherwise cruise
  const sp = settings.useHead ? (head.face ? headSpeed() : 0) : keySpeed();
  const cruise = game.maxSpeed * 0.55;
  const top = game.maxSpeed * 2.0;   // FAST mode: double the engine rating
  let target = sp < 0 ? 0 : cruise + (top - cruise) * Math.min(1, sp * 1.4);
  if ((nearPerson || nearDock) && sp >= 0) target = Math.min(target, 4.5);
  game.speed += (target - game.speed) * Math.min(1, dt * (sp < 0 ? 3 : sp > 0.15 ? 2.6 : 1.5));
  if (sp > 0.15 && !(game.throttle > 0.15)) tone(180, 0.5, "sawtooth", 0.05, 0, 0, 420);        // boost whoosh
  if (sp < 0 && !(game.throttle < 0)) tone(300, 0.45, "triangle", 0.06, 0, 0, 90);               // brake
  game.throttle = sp;
  // waves slapping the hull when moving fast
  game.slapT = (game.slapT || 0) - dt;
  if (game.speed > 5 && game.slapT <= 0) { sfx.slap(Math.min(1.2, game.speed / game.maxSpeed) * (0.6 + level.atmo.waves * 0.4)); game.slapT = (0.3 + Math.random() * 0.7) * (game.maxSpeed / game.speed); }
  // steering assist: a gentle nudge away from the river banks (head control is never precise)
  let assist = 0;
  {
    const ahx = -Math.sin(game.heading), ahz = -Math.cos(game.heading), rx = Math.cos(game.heading), rz = -Math.sin(game.heading);
    const px = boat.position.x + ahx * 9, pz = boat.position.z + ahz * 9;
    const left = isWater(px - rx * 7, pz - rz * 7, 0.2) ? 0 : 1, right = isWater(px + rx * 7, pz + rz * 7, 0.2) ? 0 : 1;
    assist = (left - right) * 0.55;
    if (left && right && !isWater(px, pz, 0.2)) assist = (groundH(px - rx * 12, pz - rz * 12) < groundH(px + rx * 12, pz + rz * 12) ? -1 : 1) * 0.7;
  }
  game.steer = steer;
  game.heading -= Math.max(-1.2, Math.min(1.2, steer + assist)) * 1.5 * dt;
  fwd.set(-Math.sin(game.heading), 0, -Math.cos(game.heading));

  // move, sliding along river banks instead of passing through land
  const nx = boat.position.x + fwd.x * game.speed * dt, nz = boat.position.z + fwd.z * game.speed * dt;
  const ok = (x, z) => isWater(x + fwd.x * 2.5, z + fwd.z * 2.5) && isWater(x, z);
  if (ok(nx, nz)) { boat.position.x = nx; boat.position.z = nz; }
  else if (ok(nx, boat.position.z)) { boat.position.x = nx; game.speed *= 0.97; }
  else if (ok(boat.position.x, nz)) { boat.position.z = nz; game.speed *= 0.97; }
  else { game.speed = Math.min(game.speed, 1.5); if (game.time - (game.lastBank || 0) > 1.2) { game.lastBank = game.time; sfx.scrape(); toast("Riverbank: turn away"); } }
  boat.position.x = Math.max(MAP.x0 + 20, Math.min(MAP.x1 - 20, boat.position.x));
  boat.position.z = Math.max(MAP.z0 + 20, Math.min(74, boat.position.z));
  boat.rotation.y = game.heading;
  // ride the waves: height plus pitch and roll from the wave slope
  const bx = boat.position.x, bz = boat.position.z, wh = waveH(bx, bz, t);
  const sl = (waveH(bx - fwd.x * 2, bz - fwd.z * 2, t) - waveH(bx + fwd.x * 2, bz + fwd.z * 2, t)) / 4;
  const sr = (waveH(bx - fwd.z * 1.5, bz + fwd.x * 1.5, t) - waveH(bx + fwd.z * 1.5, bz - fwd.x * 1.5, t)) / 3;
  boatVis.position.y = wh - 0.15;
  boatVis.rotation.x = -sl * 0.9 - game.speed * 0.004; boatVis.rotation.z = sr * 0.9 + steer * 0.1;
  emitWake(dt, boat.position, game.heading, game.speed);

  // Intel AI PC: the searchlight follows the player's EYES (gaze-estimation-adas-0002 on the NPU)
  const useGaze = head.source === "intel" && head.hasGaze && head.face;
  const beam = aimSearchlight(useGaze ? -gazeSteer() * 0.75 : -steer * 0.3, dt);
  // Intel AI PC: a frightened survivor calms down when you SMILE at them (emotions-recognition-retail-0003 on the NPU)
  if (game.comfort) {
    const c = game.comfort; c.t -= dt;
    c.acc = head.happy > 0.5 ? c.acc + dt : Math.max(0, c.acc - dt * 0.5);
    $("smileFill").style.width = Math.min(100, (c.acc / 0.9) * 100) + "%";
    $("smileFace").textContent = head.happy > 0.5 ? "🙂" : "😟";
    if (c.acc >= 0.9) {
      game.comfort = null; ai.calmed++; game.coins += 8; sfx.coin(); $("smilePrompt").style.display = "none";
      toast("😊 Your smile calmed them +8", 2200); say("Rescued villager", ["…okay. I'm okay. Thank you.", "Your smile… I feel safe now.", "Thank you, Mira. I can breathe again."][ai.calmed % 3], 3000);
      radio("calm", 10); updateHUD();
    } else if (c.t <= 0) { game.comfort = null; $("smilePrompt").style.display = "none"; }
  }
  // Leela checks in on the radio now and then (an LLM on the laptop writes each line)
  updateLessons(dt, t);
  if (lesson.appa && lesson.appa.state === "waiting") { game.hudT = (game.hudT || 0) + dt; if (game.hudT > 0.5) { game.hudT = 0; updateHUD(); } }
  game.radioT += dt;
  if (game.radioT > 45) { game.radioT = 0; radio("checkin"); }

  // hazards
  for (const h of hazards) {
    h.m.position.y = h.rock ? 0.4 : waveH(h.x, h.z, t) + 0.2; if (!h.rock) h.fr.position.y = h.m.position.y - 0.1;
    if (!h.rock) h.m.rotation.y += dt * 0.05;
    const d = Math.hypot(h.x - boat.position.x, h.z - boat.position.z);
    if (d >= h.r + 1.9) continue;
    const nx = (boat.position.x - h.x) / (d || 1), nz = (boat.position.z - h.z) / (d || 1);
    boat.position.x = h.x + nx * (h.r + 2.0); boat.position.z = h.z + nz * (h.r + 2.0);
    if (game.time - game.lastHit < 0.8) continue;
    game.lastHit = game.time; game.speed = 2; sfx.hit(); if (settings.shake) game.shake = 0.35;
    hitFlash(settings.calm ? 0.25 : 0.7); splash(new THREE.Vector3((boat.position.x + h.x) / 2, 0, (boat.position.z + h.z) / 2), 0xcfe6f2, 24);
    if (!settings.calm) { game.hull = Math.max(0, game.hull - h.dmg); toast(`Hull −${h.dmg}`); }
    if (game.time - game.lastHitRadio > 40) { game.lastHitRadio = game.time; radio("hit", 8); }
    if (game.hull <= 0) {
      game.tows++; game.penalty += 30; game.hull = game.maxHull; boat.position.set(0, 0, 60); game.heading = 0; game.speed = 0;
      say("Arjun", "Got you! I towed you back to the dock and patched the hull. Your passengers are fine.");
    } else if (game.hull <= game.maxHull * 0.3) say("Leela", "Careful, Mira. Your hull is badly damaged.", 3000);
    updateHUD();
  }

  // supply crates
  for (const c of crates) if (!c.taken) {
    c.m.rotation.y += dt; c.m.position.y = waveH(c.x, c.z, t) + 0.5;
    if (Math.hypot(c.x - boat.position.x, c.z - boat.position.z) < 3.2) { c.taken = true; c.m.visible = false; game.coins += 5; sfx.coin(); toast("Supply crate +5"); updateHUD(); }
  }

  // stranded people
  for (const p of people) {
    if (p.state !== "waiting") continue;
    p.g.position.y = waveH(p.x, p.z, t) * 0.15;
    p.flag.rotation.y = Math.sin(t * 4 + p.z) * 0.4;
    p.arm.rotation.z = p.appa ? -2.6 + Math.sin(t * 2) * 0.15 : -0.35 + Math.sin(t * 7 + p.x) * 0.45;       // waving for help (Appa holds his torch up)
    p.armL.rotation.z = 0.35 - Math.sin(t * 7 + p.x + 1) * 0.45;
    if (!p.appa) p.beacon.material.emissiveIntensity = ((t * 1.6 + p.x) % 1) < 0.5 ? 9 : 0.6;
    p.ring.material.opacity = 0.35 + Math.sin(t * 3 + p.z) * 0.2;
    const d = Math.hypot(p.x - boat.position.x, p.z - boat.position.z);
    if (useGaze && !p.spotted) {   // look at someone with the searchlight to spot them
      let diff = Math.atan2(-(p.x - boat.position.x), -(p.z - boat.position.z)) - (game.heading + beam);
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      p.spotT = Math.abs(diff) < 0.17 && d > 9 && d < 120 ? (p.spotT || 0) + dt : Math.max(0, (p.spotT || 0) - dt);
      if (p.spotT > 0.6) {
        p.spotted = true; ai.spotted++; game.coins += 3; sfx.coin();
        if (isFinite(p.total)) p.distress = Math.min(p.total, p.distress + p.total * 0.25);
        p.ring.material.color.setHex(0x7fd4ff); p.ring.material.opacity = 0.9;
        toast("👁 Spotted with your eyes! +3 · more time for them", 2200); radio("spotted", 20); updateHUD();
      }
    }
    if (isFinite(p.total)) {
      if (!settings.calm) p.distress -= dt;
      const f = Math.max(0, p.distress / p.total);
      p.fill.scale.x = Math.max(0.001, f); p.fill.position.x = -1.25 * (1 - f);
      p.fill.material.color.setHex(f < 0.25 ? 0xff3b3b : f < 0.6 ? 0xffb020 : 0xffd166);
      p.bar.quaternion.copy(camera.quaternion);
      if (f < 0.25) {
        const s = 1 + Math.sin(t * 8) * 0.12; p.flag.scale.set(s, s, s);
        if (!p.warned) { p.warned = true; say("Leela", "Someone is in serious trouble! Follow the flashing red dot on your map."); }
      }
      if (p.distress <= 0) { p.state = "heli"; p.g.visible = false; game.heli++; sfx.heli(); toast("A coast guard helicopter picked someone up"); updateHUD(); continue; }
    }
    // whistles in the fog: panned left/right by direction, quieter with distance
    // calls for help: panned left/right by direction, louder when close (loudest in the fog)
    p.nextWhistle -= dt;
    if (p.nextWhistle <= 0 && d < 170) {
      p.nextWhistle = (level.whistles ? 2.5 : 4.5) + Math.random() * 2;
      const ang = Math.atan2(p.x - boat.position.x, -(p.z - boat.position.z)) + game.heading;
      const vol = Math.max(0.015, (level.whistles ? 0.18 : 0.1) * (1 - d / 170));
      if (Math.random() < 0.5) sfx.whistle(Math.sin(ang), vol); else sfx.help(Math.sin(ang), vol);
    }
    if (d < 6.8 && game.passengers < game.seats) {
      p.board += dt;
      const k = Math.min(1, p.board / settings.board); p.prog.scale.set(k, k, k);
      if (p.board >= settings.board) {
        p.state = "aboard"; p.g.visible = false; seatModels[game.passengers].visible = true; game.passengers++;
        sfx.pick(); splash(new THREE.Vector3(p.x, 0, p.z), 0xbfe9ff);
        if (p.official) lesson.trusted = true;
        if (p.appa) { say("Appa", "My brave girl. I stayed with the boat and kept flashing my torch. I knew someone would see it.", 7000);
          setTimeout(() => mode === "play" && say("Mira", "Let's go home, Appa.", 3500), 7200); }
        else if (!game.firstPick) { game.firstPick = true; say("Rescued villager", "Thank you! My neighbours are still out there!"); }
        if (game.passengers >= game.seats) say("Leela", "Boat's full! Head for the green dock on the shore.");
        if (head.source === "intel" && head.emo && head.face) { game.comfort = { t: 8, acc: 0 }; $("smilePrompt").style.display = "flex"; $("smileFill").style.width = "0"; }
        if (remaining() === 1) setTimeout(() => radio("last", 6), 2500);
        updateHUD();
      }
    } else {
      p.board = Math.max(0, p.board - dt * 2);
      const k = Math.max(0.001, Math.min(1, p.board / settings.board)); p.prog.scale.set(k, k, k);
    }
  }

  // dock: drop everyone off
  const atDock = DOCKS.find((d) => Math.hypot(d.x - boat.position.x, d.z - boat.position.z) < 9.5);
  if (game.passengers > 0 && atDock) {
    const n = game.passengers; game.passengers = 0; game.saved += n; game.coins += n * 10;
    seatModels.forEach((s) => (s.visible = false)); sfx.dock(); splash(atDock.clone(), 0x3ddc84, 30);
    toast(`${n} safe! +${n * 10} coins`, 2400);
    if (atDock === DOCK) say("Paati", n > 1 ? `${n} more home! There is hot food for everyone.` : "Welcome home. Come and get warm.");
    else say("Medic", n > 1 ? `${n} more aboard the aid raft. We'll take care of them, go!` : "Got them. The aid raft is here whenever you need it.");
    showCamp(save.rescued + game.saved); updateHUD();
    if (remaining() > 0) setTimeout(() => radio("dock", 10), 3200);
  }
  if (remaining() === 0 && game.passengers === 0) { game.comfort = null; $("smilePrompt").style.display = "none"; finish(); return; }
}

// ---------------------------------------------------------------- camera: follows the boat, never the head
const camPos = new THREE.Vector3(0, 12, 72), camLook = new THREE.Vector3();
function updateCamera(dt) {
  fwd.set(-Math.sin(game.heading), 0, -Math.cos(game.heading));
  const desired = boat.position.clone().addScaledVector(fwd, -15 - Math.min(30, game.speed || 0) * 0.25);
  desired.y = Math.max(7.5 + (game.speed || 0) * 0.1, groundH(desired.x, desired.z) + 4);   // never inside a hill
  const fov = 58 + (mode === "play" ? Math.min(30, game.speed || 0) * 0.55 : 0);
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 2); camera.updateProjectionMatrix(); }
  camPos.lerp(desired, Math.min(1, dt * 2.5));
  camera.position.copy(camPos);
  if (game.shake > 0) { game.shake -= dt; camera.position.x += (Math.random() - 0.5) * 0.6; camera.position.y += (Math.random() - 0.5) * 0.4; }
  camLook.copy(boat.position).addScaledVector(fwd, 8); camLook.y = 1.5;
  camera.lookAt(camLook);
  if (mode === "play" && game.steer) camera.rotateZ(-game.steer * 0.035);
}

// ---------------------------------------------------------------- main loop
const CALSPEED = +(new URLSearchParams(location.search).get("calspeed") || 1);   // test hook
window.__ll = { game, head, calib, ai, people: () => people, boat, setMode: (m) => (mode = m), lesson: () => lesson, startLevel, finish };     // debug handle for automated tests
startLevel(0);
detectGPU();
setVolume(settings.volume);
if (loadedExtra("music") === false) setMusic(false);
if (loadedExtra("quality") === "low" && !new URLSearchParams(location.search).get("quality")) setQuality("low");
if (new URLSearchParams(location.search).get("tracker") === "intel") $("intelHint").style.display = "block";
let last = performance.now(), hudT = 0, gameFps = 60;
function frame(now) {
  const rawDt = Math.max(1e-3, (now - last) / 1000), dt = Math.min(0.05, rawDt); last = now; const t = now / 1000;
  gameFps += (1 / rawDt - gameFps) * 0.05;
  pollHead(now);
  updateWorld(dt, t, boat.position);
  updateLoops(dt, { speed: game.speed || 0, maxSpeed: game.maxSpeed || 13, playing: mode === "play", ...(() => { const a = mode === "cinematic" ? cine.atmo : level.atmo; return { rain: a.rain, storm: a.storm, waves: a.waves }; })() });
  if (mode === "play") { updatePlay(dt, t); hudT += dt; if (hudT > 0.25) { hudT = 0; updateHUD(); } }
  else if (mode === "calib") updateCalib(dt * CALSPEED);
  else if (mode === "story") updateStory(dt);
  else if (mode === "cinematic") { try { updateCinematic(dt, t); } catch (e) { console.error("Story error", e); skipCinematic(); } }
  else if (mode === "count") {
    countT -= dt; $("countdown").textContent = Math.max(1, Math.ceil(countT));
    if (countT <= 0) { mode = "play"; show(null); }
  } else if (mode !== "paused" && !(mode === "settings" && setPrevMode === "paused") && !(mode === "calib" && cal.back !== goTitle && setPrevMode === "paused")) {   // gentle idle drift behind menus
    game.heading = Math.sin(t * 0.1) * 0.6; boat.rotation.y = game.heading; game.speed = 0;
    boatVis.position.y = waveH(boat.position.x, boat.position.z, t) - 0.15;
    boatVis.rotation.z = Math.sin(t * 1.7) * 0.04;
  }
  if (mode !== "cinematic") updateCamera(dt);
  updateCursor(dt);
  const dot = $("headDot");
  const s = settings.useHead ? (head.face ? headSteer() : 0) : keySteer();
  dot.classList.toggle("lost", settings.useHead && !head.face); dot.style.left = 50 + s * 45 + "%";
  if (mode === "play") {
    const th = game.throttle || 0, lbl = th < 0 ? "STOP" : th > 0.15 ? "FAST" : "CRUISE";
    if ($("speedLbl").textContent !== lbl) { $("speedLbl").textContent = lbl; $("speedLbl").className = "spd " + lbl.toLowerCase(); }
  }
  if (mode === "play" || mode === "paused" || mode === "count") drawMinimap();
  if (head.source === "intel") {
    const showBadge = (mode === "play" || mode === "count") && settings.intelHud !== "off";   // never over menu buttons
    $("intelBadge").classList.toggle("compact", settings.intelHud === "compact");
    $("intelBadge").style.display = showBadge ? "block" : "none";
    if (showBadge) updateIntelHUD(dt, gameFps, mode === "play");
  }
  renderWorld(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
