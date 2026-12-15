// Webcam head tracking with MediaPipe Face Landmarker. Runs fully on-device.
import { settings } from "./config.js";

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

export const head = { x: 0, y: 0, face: false, lastSeen: 0, ready: false };
// Calibration values (normalised nose offsets). Defaults are replaced by the calibration screen.
export const calib = { cx: 0, cy: 0, left: 0.18, right: -0.18, yRange: 0.07 };

const fx = new OneEuro(), fy = new OneEuro();
let landmarker = null, lastVideoTime = -1, video = null;

export async function startHead(videoEl) {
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

// Call once per frame. Head yaw/pitch are estimated from where the nose sits
// between the face edges (left/right) and between forehead and chin (up/down).
export function pollHead(nowMs) {
  if (!landmarker || !video || video.readyState < 2 || video.currentTime === lastVideoTime) return;
  lastVideoTime = video.currentTime;
  let res; try { res = landmarker.detectForVideo(video, nowMs); } catch (e) { return; }
  const lm = res && res.faceLandmarks && res.faceLandmarks[0];
  if (lm) {
    const nose = lm[1], L = lm[234], R = lm[454], T = lm[10], B = lm[152];
    const w = Math.hypot(R.x - L.x, R.y - L.y) || 1e-3, h = Math.hypot(B.x - T.x, B.y - T.y) || 1e-3;
    const ox = (nose.x - (L.x + R.x) / 2) / w, oy = (nose.y - (T.y + B.y) / 2) / h;
    head.x = fx.filter(ox, nowMs / 1000); head.y = fy.filter(oy, nowMs / 1000);
    head.face = true; head.lastSeen = nowMs;
  } else if (nowMs - head.lastSeen > 350) head.face = false;
}

function shape(n, curve) {
  n = Math.max(-1, Math.min(1, n * settings.sens));
  const dz = settings.dead; if (Math.abs(n) < dz) return 0;
  n = Math.sign(n) * (Math.abs(n) - dz) / (1 - dz);
  return curve ? Math.sign(n) * n * n : n;   // squared curve: fine control near centre
}

// -1 (left) .. +1 (right), scaled to the player's calibrated range.
export function headSteer(curve = true) {
  const v = head.x - calib.cx, toR = calib.right - calib.cx, toL = calib.left - calib.cx;
  let n = (Math.sign(v) === Math.sign(toR)) ? v / toR : -(v / toL);
  if (!isFinite(n)) n = 0;
  n = shape(n, curve);
  return settings.invert ? -n : n;
}

// -1 (up) .. +1 (down), used for the menu cursor.
export function headPitch() { return shape((head.y - calib.cy) / calib.yRange, false); }
