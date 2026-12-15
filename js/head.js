// Webcam head tracking with MediaPipe Face Landmarker. Runs fully on-device.
//
// Controls (directions are fixed by the physics of the face, never by calibration order):
//   turn or tilt your head LEFT / RIGHT  -> steer left / right
//   bend your head DOWN (or lean in)     -> full speed
//   open your MOUTH                      -> brake / stop
// Calibration only measures how far each player can comfortably move.
import { settings } from "./config.js?v=20261216c";

const MP_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
const MP_WASM = MP_URL + "/wasm";
const MP_MODEL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

// One Euro filter: steady when the head is still, responsive when it moves.
class OneEuro {
  constructor(minCut = 1.0, beta = 6, dCut = 1.0) { Object.assign(this, { minCut, beta, dCut, x: null, dx: 0, t: null }); }
  a(cut, dt) { const tau = 1 / (2 * Math.PI * cut); return 1 / (1 + tau / dt); }
  filter(x, t) {
    if (this.x === null) { this.x = x; this.t = t; return x; }
    const dt = Math.max(1e-3, t - this.t); this.t = t;
    const dx = (x - this.x) / dt; this.dx += this.a(this.dCut, dt) * (dx - this.dx);
    this.x += this.a(this.minCut + this.beta * Math.abs(this.dx), dt) * (x - this.x);
    return this.x;
  }
}

// yaw: nose offset between the cheeks (+ = turned to the player's LEFT, because the camera image is not mirrored)
// roll: angle of the eye line (+ = tilted to the player's LEFT)
export const head = { yaw: 0, pitch: 0, roll: 0, mouth: 0, size: 0, face: false, lastSeen: 0, ready: false, source: "mediapipe", intel: null,
  gazeX: 0, gazeY: 0, hasGaze: false, happy: 0, emo: null, info: null, genai: null };
export const calib = {
  yaw0: 0, pitch0: 0, roll0: 0, mouth0: 0.02, size0: 0.3,
  rangeL: 0.6, rangeR: 0.6,          // comfortable steering range (steer-signal units)
  mouthOpen: 0.09, pitchDown: 0.06, // thresholds measured in calibration (relative to neutral)
  flip: 1, pitchSign: 1,            // only the Intel tracker needs these (its angle signs are learned in calibration)
  gaze0: 0, gazeFlip: 1,            // Intel eye-gaze model: neutral gaze and direction, learned in calibration
};

const f = { yaw: new OneEuro(), pitch: new OneEuro(), roll: new OneEuro(), mouth: new OneEuro(2, 4), size: new OneEuro(0.8, 2),
  gx: new OneEuro(1.2, 3), gy: new OneEuro(1.2, 3), happy: new OneEuro(1.5, 1) };
let intelWS = null;
const radioListeners = new Set();
export function onRadio(fn) { radioListeners.add(fn); return () => radioListeners.delete(fn); }
export function intelSend(obj) { try { if (intelWS && intelWS.readyState === 1) { intelWS.send(JSON.stringify(obj)); return true; } } catch (e) {} return false; }
let landmarker = null, lastVideoTime = -1, video = null;

// Switching control modes: stop one tracker before starting the other, so they never fight over the head values.
export function stopIntel() { try { if (intelWS) { intelWS.onclose = null; intelWS.close(); } } catch (e) {} intelWS = null; if (head.source === "intel") { head.source = "mediapipe"; head.ready = !!landmarker; head.intel = null; head.hasGaze = false; head.emo = null; } }
export function stopHead() {
  landmarker = null;
  try { if (video && video.srcObject) { video.srcObject.getTracks().forEach((t) => t.stop()); video.srcObject = null; } } catch (e) {}
  if (head.source !== "intel") head.ready = false;
}
export async function startHead(videoEl) {
  stopIntel(); head.source = "mediapipe";
  video = videoEl;
  const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: "user" }, audio: false });
  video.srcObject = stream; await video.play();
  const { FilesetResolver, FaceLandmarker } = await import(MP_URL);
  const vision = await FilesetResolver.forVisionTasks(MP_WASM);
  const opts = (delegate) => ({ baseOptions: { modelAssetPath: MP_MODEL, delegate }, runningMode: "VIDEO", numFaces: 1 });
  try { landmarker = await FaceLandmarker.createFromOptions(vision, opts("GPU")); }
  catch (e) { landmarker = await FaceLandmarker.createFromOptions(vision, opts("CPU")); }
  head.ready = true;
}

// ---------------------------------------------------------------- Intel OpenVINO tracker (runs on the NPU, streams over WebSocket)
export function startIntel(url = "ws://127.0.0.1:8766", timeoutMs = 4000) {
  stopHead(); stopIntel();
  return new Promise((resolve, reject) => {
    let ws, opened = false;
    try { ws = new WebSocket(url); } catch (e) { reject(e); return; }
    const timer = setTimeout(() => { if (!opened) { try { ws.close(); } catch (e) {} reject(new Error("no tracker")); } }, timeoutMs);
    ws.onopen = () => { opened = true; clearTimeout(timer); intelWS = ws; head.source = "intel"; head.ready = true; resolve(); };
    ws.onerror = () => { if (!opened) { clearTimeout(timer); reject(new Error("no tracker")); } };
    ws.onclose = () => { if (opened) { head.face = false; head.intel = { ...(head.intel || {}), disconnected: true }; } };
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      const now = performance.now(), t = now / 1000;
      if (m.type === "hello") { head.info = m; head.genai = m.genai; return; }
      if (m.type === "genai") { head.genai = m; return; }
      if (m.type === "radio") { radioListeners.forEach((fn) => fn(m)); return; }
      head.intel = m;
      if (m.face && m.gaze) { head.gazeX = f.gx.filter(m.gaze[0], t); head.gazeY = f.gy.filter(m.gaze[1], t); head.hasGaze = true; }
      if (m.face && m.emo) { head.emo = m.emo; head.happy = f.happy.filter(m.emo[1], t); }
      if (m.face && m.yaw !== undefined) {
        // degrees -> the same units the webcam (MediaPipe) path produces
        head.yaw = f.yaw.filter(m.yaw / 90, t);
        head.pitch = f.pitch.filter(m.pitch * 0.0047, t);
        head.roll = f.roll.filter((m.roll * Math.PI) / 180, t);
        head.mouth = f.mouth.filter(m.mouth, t);
        head.size = f.size.filter(m.size, t);
        head.face = true; head.lastSeen = now;
      } else if (now - head.lastSeen > 350) head.face = false;
    };
  });
}

export function pollHead(nowMs) {
  if (!landmarker || !video || video.readyState < 2 || video.currentTime === lastVideoTime) return;
  lastVideoTime = video.currentTime;
  let res; try { res = landmarker.detectForVideo(video, nowMs); } catch (e) { return; }
  const lm = res && res.faceLandmarks && res.faceLandmarks[0];
  const t = nowMs / 1000;
  if (lm) {
    const nose = lm[1], L = lm[234], R = lm[454], T = lm[10], B = lm[152];
    const eyeR = lm[33], eyeL = lm[263], lipU = lm[13], lipD = lm[14];
    const w = Math.hypot(R.x - L.x, R.y - L.y) || 1e-3, h = Math.hypot(B.x - T.x, B.y - T.y) || 1e-3;
    head.yaw = f.yaw.filter((nose.x - (L.x + R.x) / 2) / w, t);
    head.pitch = f.pitch.filter((nose.y - (T.y + B.y) / 2) / h, t);
    head.roll = f.roll.filter(Math.atan2(eyeL.y - eyeR.y, eyeL.x - eyeR.x), t);
    head.mouth = f.mouth.filter(Math.hypot(lipD.x - lipU.x, lipD.y - lipU.y) / h, t);
    head.size = f.size.filter(w, t);
    head.face = true; head.lastSeen = nowMs;
  } else if (nowMs - head.lastSeen > 350) head.face = false;
}

// Raw steering signal: negative = player turning or tilting LEFT, positive = RIGHT.
export function steerSignal() {
  const yaw = -(head.yaw - calib.yaw0) / 0.2;
  const roll = -(head.roll - calib.roll0) / 0.3;
  return calib.flip * (Math.abs(roll) > Math.abs(yaw) ? roll + yaw * 0.3 : yaw + roll * 0.3);
}

function shape(n, curve) {
  n = Math.max(-1, Math.min(1, n * settings.sens));
  const dz = settings.dead; if (Math.abs(n) < dz) return 0;
  n = Math.sign(n) * (Math.abs(n) - dz) / (1 - dz);
  return curve ? Math.sign(n) * Math.pow(Math.abs(n), 1.6) : n;
}

// -1 (left) .. +1 (right), scaled to the player's comfortable range.
export function headSteer(curve = true) {
  const s = steerSignal();
  const n = shape(s < 0 ? s / calib.rangeL : s / calib.rangeR, curve);
  return settings.invert ? -n : n;
}

// -1 (up) .. +1 (down), used for the menu cursor.
export function headPitch() { return shape(calib.pitchSign * (head.pitch - calib.pitch0) / 0.07, false); }

// Speed control: -1 = brake (mouth open), 0 = cruise, up to +1 = full speed (head bent down or leaning in).
export function headSpeed() {
  if (head.mouth - calib.mouth0 > calib.mouthOpen) return -1;
  const pd = Math.abs(calib.pitchDown) < 0.025 ? 0.06 : calib.pitchDown;   // signed: measured in calibration
  const down = (head.pitch - calib.pitch0) / pd;
  const lean = (head.size / Math.max(1e-3, calib.size0) - 1) / 0.18;
  return Math.max(0, Math.min(1, Math.max(down, lean)));
}

// Eye gaze, -1 (looking left) .. +1 (right), relative to the calibrated neutral gaze. 0 when there is no gaze model.
export function gazeSteer() {
  if (!head.hasGaze) return 0;
  return Math.max(-1, Math.min(1, calib.gazeFlip * (head.gazeX - calib.gaze0) / 0.32));
}
