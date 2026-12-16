// Intel AI PC mode: hardware check screen, live "silicon" HUD, and Leela's generative-AI radio.
// The numbers shown here come straight from the OpenVINO tracker running on the player's laptop.
import { head, intelSend, onRadio } from "./head.js?v=20261216i";
import { renderer } from "./world.js?v=20261216i";

const $ = (id) => document.getElementById(id);
const brand = (s) => String(s || "").replace(/\(R\)/g, "®").replace(/\(TM\)/g, "™").replace(/\s+/g, " ").trim();
const esc = (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export const ai = { gpuName: "", gpuRaw: "", gpuIntel: false, inf0: 0, pipeSum: 0, pipeN: 0, spotted: 0, calmed: 0, radio: 0, compact: false };

// ---------------------------------------------------------------- which GPU is drawing the game (WebGL renderer string)
export function detectGPU() {
  try {
    const gl = renderer.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info");
    const raw = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    ai.gpuRaw = String(raw); ai.gpuIntel = /intel/i.test(ai.gpuRaw);
    const m = ai.gpuRaw.match(/ANGLE \([^,]+,\s*(.+?)(?:\s*\(0x[0-9a-f]+\))?(?:\s+Direct3D[^,]*)?,/i);
    ai.gpuName = brand(m ? m[1] : ai.gpuRaw);
  } catch (e) { ai.gpuName = "WebGL GPU"; }
  return ai.gpuName;
}
const dev = (id) => (head.info && head.info.devices || []).find((d) => d.id === id);
const devName = (id, fb) => brand((dev(id) || {}).name || fb);

// ---------------------------------------------------------------- AI PC check: a boot screen built from the real hardware
let bootTimers = [], bootDone = null;
export function showBoot(done) {
  bootDone = done;
  const wait = (ms) => new Promise((r) => bootTimers.push(setTimeout(r, ms)));
  const run = async () => {
    for (let i = 0; i < 15 && !head.info; i++) await wait(100);   // the tracker sends its hardware list on connect
    const info = head.info || { devices: [], models: {}, openvino: "?" };
    const gpuWebGL = detectGPU();
    const models = Object.entries(info.models || {});
    const onNPU = models.filter(([, m]) => m.device === "NPU").length;
    const g = info.genai || {};
    const cards = [
      ["cpu", "CPU", devName("CPU", info.cpu || "Processor"), "Game logic · audio · webcam capture"],
      ["gpu", "GPU", ai.gpuIntel ? gpuWebGL : devName("GPU", gpuWebGL), `Renders the 3D storm in real time${ai.gpuIntel ? "" : " (" + esc(gpuWebGL) + ")"}`],
      ["npu", "NPU", dev("NPU") ? devName("NPU") : "No NPU found", dev("NPU") ? `${onNPU} of ${models.length} AI models run here${(dev("NPU") || {}).driver ? " · driver " + esc(dev("NPU").driver) : ""}` : "Install the Intel NPU driver"],
    ];
    $("bootCards").innerHTML = cards.map(([k, tag, name, role]) =>
      `<div class="bootCard ${k}" id="boot-${k}"><div class="chip ${k}">${tag}</div><div class="bcName">${esc(name)}</div><div class="bcRole">${role}</div><div class="bcOk">✓ ONLINE</div></div>`).join("");
    $("bootLog").innerHTML = ""; $("bootReady").style.opacity = 0;
    const log = (html) => { const d = document.createElement("div"); d.innerHTML = html; $("bootLog").appendChild(d); };
    log(`&gt; Intel® OpenVINO™ ${esc(info.openvino)} runtime connected${info.demo ? " (demo data)" : ""}`);
    for (const k of ["cpu", "gpu", "npu"]) { await wait(650); $("boot-" + k).classList.add("on"); }
    await wait(400);
    for (const [, m] of models) { log(`&gt; ${esc(m.name)} <span class="d ${m.device.toLowerCase()}">${esc(m.device)}</span> <i>${m.compileMs ? "compiled in " + m.compileMs + " ms" : ""}</i>`); await wait(220); }
    log(g.state === "ready" ? `&gt; Leela's radio: generative AI <b>${esc(g.name || "LLM")}</b> <span class="d ${String(g.device).toLowerCase()}">${esc(g.device)}</span>`
      : g.state === "loading" ? "&gt; Leela's radio: generative AI warming up in the background…"
      : "&gt; Leela's radio: scripted lines (run run_intel.bat to download the LLM)");
    await wait(500); $("bootReady").style.opacity = 1;
    await wait(2600); finishBoot();
  };
  run();
}
export function cancelBoot() { bootTimers.forEach(clearTimeout); bootTimers = []; bootDone = null; }
export function finishBoot() {
  bootTimers.forEach(clearTimeout); bootTimers = [];
  const d = bootDone; bootDone = null; if (d) d();
}

// ---------------------------------------------------------------- live silicon HUD
const spark = [];
let hudT = 0;
export function resetLevelStats() {
  Object.assign(ai, { inf0: (head.intel && head.intel.inf) || 0, pipeSum: 0, pipeN: 0, spotted: 0, calmed: 0, radio: 0 });
}
export function toggleCompact() { ai.compact = !ai.compact; $("intelBadge").classList.toggle("compact", ai.compact); }
export function updateIntelHUD(dt, gameFps, playing) {
  const m = head.intel; if (!m) return;
  if (playing && m.ms && m.ms.total) { ai.pipeSum += m.ms.total; ai.pipeN++; }
  hudT += dt; if (hudT < 0.5) return; hudT = 0;
  const el = $("intelBadge");
  if (m.disconnected) { el.innerHTML = "⚠ Intel tracker disconnected: restart run_intel.bat"; return; }
  spark.push(m.ms && m.ms.total || 0); if (spark.length > 60) spark.shift();
  const devs = m.devices || {}, groups = {};
  for (const [k, d] of Object.entries(devs)) (groups[d] = groups[d] || []).push(k);
  const label = { face: "face", pose: "head pose", lmk: "landmarks", gaze: "eye gaze", emotion: "emotion" };
  const aiLine = (d) => groups[d] ? `<span class="aiTag">${groups[d].length} AI model${groups[d].length > 1 ? "s" : ""}</span> ${groups[d].map((k) => label[k]).join(" · ")}` : "";
  const load = m.load || {}, g = head.genai || {};
  const npuName = dev("NPU") ? devName("NPU") : (m.deviceName ? brand(m.deviceName) : "NPU");
  const rows = [];
  if (groups.NPU || dev("NPU")) rows.push(["npu", "NPU", npuName, `${aiLine("NPU") ? aiLine("NPU") + "<br>" : ""}${(m.ms.total || 0).toFixed(1)} ms per frame · <b>${m.ips || 0}</b> inferences/s`]);
  rows.push(["gpu", "GPU", ai.gpuName || devName("GPU", "GPU"), `3D world · <b>${Math.round(gameFps)}</b> fps${groups.GPU ? "<br>" + aiLine("GPU") : ""}`]);
  rows.push(["cpu", "CPU", devName("CPU", m.cpu), `game logic${load.cpu !== undefined ? ` · ${Math.round(load.cpu)}% load · RAM ${Math.round(load.ram)}%` : ""}${groups.CPU ? "<br>" + aiLine("CPU") : ""}`]);
  if (groups.DEMO) rows.push(["npu", "AI", "Demo data", aiLine("DEMO")]);
  const gen = g.state === "ready" ? `✨ Radio LLM on <b>${esc(g.device)}</b>${ai.radio ? ` · ${ai.radio} line${ai.radio > 1 ? "s" : ""} generated` : ""}`
    : g.state === "loading" ? "✨ Radio LLM warming up…" : "";
  el.innerHTML = `<div class="ihTitle">⚡ INTEL® AI PC ENGINE <span>camera ${Math.round(m.fps || 0)} fps · I hides</span></div>` +
    rows.map(([k, tag, name, info]) => `<div class="ihRow"><span class="chip ${k}">${tag}</span><div><b>${esc(name)}</b><div class="ihInfo">${info}</div></div></div>`).join("") +
    (gen ? `<div class="ihGen">${gen}</div>` : "") + `<canvas id="ihSpark" width="260" height="34"></canvas>`;
  const c = $("ihSpark").getContext("2d"), mx = Math.max(4, ...spark);
  c.fillStyle = "rgba(200,230,255,0.75)"; c.font = "10px Inter, sans-serif"; c.fillText(`AI pipeline latency, last 30 s (top ${mx.toFixed(1)} ms)`, 2, 9);
  c.strokeStyle = "#7fd4ff"; c.lineWidth = 2; c.beginPath();
  spark.forEach((v, i) => { const x = (i / 59) * 258 + 1, y = 33 - (v / mx) * 20; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke();
}

export function intelSummary() {
  const m = head.intel; if (!m) return "";
  const n = Math.max(0, (m.inf || 0) - ai.inf0), d = (m.devices || {}).pose || "NPU";
  const avg = ai.pipeN ? ai.pipeSum / ai.pipeN : 0;
  const bits = [`<b>${n.toLocaleString()}</b> AI inferences on the ${esc(d)}`, `${avg.toFixed(1)} ms per frame`];
  if (head.hasGaze) bits.push(`${ai.spotted} survivor${ai.spotted === 1 ? "" : "s"} spotted with your eyes`);
  if (head.emo) bits.push(`${ai.calmed} calmed with a smile`);
  if (ai.radio) bits.push(`${ai.radio} radio line${ai.radio > 1 ? "s" : ""} written live by generative AI`);
  return "⚡ Intel® AI PC: " + bits.join(" · ");
}

// ---------------------------------------------------------------- Leela's radio: an LLM on the laptop writes her lines live
let rid = 0, pending = null, lastT = -1e9, sink = null;
export const genaiReady = () => head.source === "intel" && head.genai && head.genai.state === "ready";
export function setRadioSink(fn) { sink = fn; }
export function requestRadio(event, ctx, nowS, minGap = 16) {
  if (!genaiReady() || (pending && performance.now() - pending.t0 < 20000) || nowS - lastT < minGap) return false;
  pending = { id: ++rid, t0: performance.now() }; lastT = nowS;
  if (!intelSend({ type: "radio", id: pending.id, event, ctx })) { pending = null; return false; }
  return true;
}
onRadio((m) => {
  if (!pending || m.id !== pending.id || !sink) return;
  if (m.done) {
    pending = null;
    if (m.text) { ai.radio++; sink(m.text, m, true); }
  } else if (m.partial) sink(m.partial, null, false);
});
