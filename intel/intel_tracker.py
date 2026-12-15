"""Last Light - Intel(R) AI PC engine: OpenVINO(TM) vision AI on the NPU + on-device generative AI.

What runs where on an Intel Core Ultra laptop:
  NPU (Intel AI Boost)  five Intel pre-trained vision models, every webcam frame:
                          face-detection-retail-0004        find the player's face
                          head-pose-estimation-adas-0001    yaw / pitch / roll -> steering, speed
                          facial-landmarks-35-adas-0002     35 face points -> mouth brake, eye crops
                          gaze-estimation-adas-0002         where the eyes look -> the boat's searchlight
                          emotions-recognition-retail-0003  smiles -> calm frightened survivors
                        + Leela's radio voice: a small LLM through OpenVINO GenAI (falls back to the GPU)
  GPU (Intel Arc)       the 3D game itself (WebGL in Edge / Chrome)
  CPU (Core Ultra)      game logic, audio, webcam capture

    python intel/intel_tracker.py               # everything; serves the game and opens it
    python intel/intel_tracker.py --no-genai    # vision models only
    python intel/intel_tracker.py --demo        # no webcam / models: synthetic data (for testing)

Game: http://localhost:8000/?tracker=intel     WebSocket: ws://127.0.0.1:8766
"""
import argparse
import asyncio
import functools
import http.server
import json
import math
import os
import platform
import random
import re
import socketserver
import subprocess
import threading
import time
import webbrowser
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
MODELS = HERE / "models"
CACHE = HERE / ".ovcache"
LLM_DIR = MODELS / "llm"

# key: (Open Model Zoo name, required)
SPECS = {
    "face": ("face-detection-retail-0004", True),
    "pose": ("head-pose-estimation-adas-0001", True),
    "lmk": ("facial-landmarks-35-adas-0002", True),
    "gaze": ("gaze-estimation-adas-0002", False),
    "emotion": ("emotions-recognition-retail-0003", False),
}
LABEL = {"face": "face detection", "pose": "head pose", "lmk": "facial landmarks", "gaze": "eye gaze", "emotion": "emotion"}
EMOTIONS = ["neutral", "happy", "sad", "surprise", "anger"]


def blob(img, w, h):
    import cv2
    return cv2.resize(img, (w, h)).transpose(2, 0, 1)[None].astype(np.float32)


def eye_crop(frame, a, b, out=60):
    """Square crop around one eye, rotated so the eye corners are level (as the Open Model Zoo gaze demo does)."""
    import cv2
    cx, cy = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    w = math.hypot(b[0] - a[0], b[1] - a[1])
    side = max(12.0, 1.5 * w)
    ang = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
    if ang > 90: ang -= 180
    if ang < -90: ang += 180
    M = cv2.getRotationMatrix2D((cx, cy), ang, out / side)
    M[0, 2] += out / 2 - cx
    M[1, 2] += out / 2 - cy
    return cv2.warpAffine(frame, M, (out, out), borderMode=cv2.BORDER_REPLICATE).transpose(2, 0, 1)[None].astype(np.float32)


# ---------------------------------------------------------------- OpenVINO vision pipeline
class Vision:
    def __init__(self, prefer: str):
        import openvino as ov
        self.ov_version = ov.get_version().split("-")[0]
        self.core = ov.Core()
        try:
            CACHE.mkdir(exist_ok=True)
            self.core.set_property({"CACHE_DIR": str(CACHE)})   # compiled NPU blobs are cached: 2nd start is fast
        except Exception:
            pass
        self.available = self.core.available_devices
        self.hw = {d: self._info(d) for d in self.available}
        order = [prefer] if prefer != "AUTO" else ["NPU", "GPU", "CPU"]
        order += [d for d in ("NPU", "GPU", "CPU") if d not in order]
        self.m, self.dev, self.req, self.compile_ms = {}, {}, {}, {}
        for key, (name, required) in SPECS.items():
            xml = MODELS / f"{name}.xml"
            if not xml.exists():
                if required:
                    raise SystemExit(f"Missing model {xml}. Run: python intel/download_models.py")
                print(f"  (optional model {name} not found: that feature is off)")
                continue
            self.m[key], self.dev[key], self.compile_ms[key] = self._compile(xml, order)
            self.req[key] = self.m[key].create_infer_request()
        self.pose_out = self._pose_outputs()
        self.counts = {d: 0 for d in self.available}
        self.total = 0

    def _info(self, dev):
        info = {"id": dev, "name": dev}
        for prop, k in (("FULL_DEVICE_NAME", "name"), ("DEVICE_ARCHITECTURE", "arch"), ("NPU_DRIVER_VERSION", "driver"),
                        ("GPU_DEVICE_TOTAL_MEM_SIZE", "mem")):
            try:
                v = self.core.get_property(dev, prop)
                info[k] = (f"{int(v) / 2**30:.1f} GB" if k == "mem" else str(v))
            except Exception:
                pass
        return info

    def _compile(self, xml, order):
        model = self.core.read_model(xml)
        errors = []
        for dev in order:
            if dev not in self.available:
                continue
            cfgs = [{"PERFORMANCE_HINT": "LATENCY"}]
            if dev == "NPU":
                cfgs.insert(0, {"PERFORMANCE_HINT": "LATENCY", "NPU_TURBO": True})   # NPU turbo when the driver offers it
            for cfg in cfgs:
                try:
                    t = time.perf_counter()
                    compiled = self.core.compile_model(model, dev, cfg)
                    return compiled, dev, round((time.perf_counter() - t) * 1000)
                except Exception as e:  # e.g. an operation this device's compiler does not support
                    errors.append(f"{dev}: {str(e).splitlines()[0][:120]}")
        raise SystemExit(f"Could not compile {xml.name} on any device:\n  " + "\n  ".join(errors))

    def _pose_outputs(self):
        found = {}
        for out in self.m["pose"].outputs:
            n = " ".join(out.get_names()).lower()
            for key, tags in (("yaw", ("fc_y", "angle_y")), ("pitch", ("fc_p", "angle_p")), ("roll", ("fc_r", "angle_r"))):
                if any(t in n for t in tags):
                    found[key] = out
        if len(found) != 3:
            outs = list(self.m["pose"].outputs)
            found = {"yaw": outs[0], "pitch": outs[1], "roll": outs[2]}
        return found

    def _count(self, key):
        self.counts[self.dev[key]] = self.counts.get(self.dev[key], 0) + 1
        self.total += 1

    @staticmethod
    def _lat(req, fallback):
        try:
            return float(req.latency)
        except Exception:
            return fallback

    def run(self, frame):
        """One webcam frame through the whole pipeline. Returns (result or None, timings in ms)."""
        H, W = frame.shape[:2]
        tm = {}
        t0 = time.perf_counter()
        _, _, fh, fw = self.m["face"].inputs[0].shape
        det = self.req["face"].infer({0: blob(frame, fw, fh)})[self.m["face"].outputs[0]].reshape(-1, 7)
        self._count("face")
        tm["face"] = (time.perf_counter() - t0) * 1000
        det = det[det[:, 2] > 0.6]
        if len(det) == 0:
            tm["total"] = tm["face"]
            return None, tm
        x0, y0, x1, y1 = max(det, key=lambda d: (d[5] - d[3]) * (d[6] - d[4]))[3:7]
        bw, bh = (x1 - x0) * W, (y1 - y0) * H
        cx, cy = (x0 + x1) / 2 * W, (y0 + y1) / 2 * H
        s = max(bw, bh) * 1.15
        ax, ay, bx, by = int(max(0, cx - s / 2)), int(max(0, cy - s / 2)), int(min(W, cx + s / 2)), int(min(H, cy + s / 2))
        crop = frame[ay:by, ax:bx]
        if crop.size == 0:
            tm["total"] = tm["face"]
            return None, tm

        # stage 2: head pose, landmarks and emotion are independent -> run them in parallel (async infer requests)
        t1 = time.perf_counter()
        par = ["pose", "lmk"] + (["emotion"] if "emotion" in self.m else [])
        sizes = {"pose": 60, "lmk": 60, "emotion": 64}
        for k in par:
            self.req[k].start_async({0: blob(crop, sizes[k], sizes[k])})
        for k in par:
            self.req[k].wait()
            self._count(k)
        wall = (time.perf_counter() - t1) * 1000
        for k in par:
            tm[k] = self._lat(self.req[k], wall)
        yaw, pitch, roll = (float(np.ravel(self.req["pose"].get_tensor(self.pose_out[k]).data)[0]) for k in ("yaw", "pitch", "roll"))
        lm = np.ravel(self.req["lmk"].get_output_tensor(0).data).reshape(35, 2) * [bx - ax, by - ay] + [ax, ay]
        mouth = float(abs(lm[11][1] - lm[10][1]) / max(1, by - ay))      # outer lip centres, relative to the face crop
        res = {"yaw": yaw, "pitch": pitch, "roll": roll, "mouth": mouth, "size": float(bw / W), "box": [ax, ay, bx, by], "lm": lm}
        if "emotion" in self.m:
            res["emo"] = [float(v) for v in np.ravel(self.req["emotion"].get_output_tensor(0).data)[:5]]

        # stage 3: eye gaze needs both eye crops (from the landmarks) and the head pose
        if "gaze" in self.m:
            t2 = time.perf_counter()
            le, re_ = eye_crop(frame, lm[0], lm[1]), eye_crop(frame, lm[2], lm[3])
            out = self.req["gaze"].infer({"left_eye_image": le, "right_eye_image": re_,
                                          "head_pose_angles": np.array([[yaw, pitch, 0.0]], np.float32)})
            g = np.ravel(out[self.m["gaze"].outputs[0]]).astype(float)
            g = g / (np.linalg.norm(g) or 1.0)
            res["gaze"] = [float(v) for v in g[:3]]
            self._count("gaze")
            tm["gaze"] = self._lat(self.req["gaze"], (time.perf_counter() - t2) * 1000)
        tm["total"] = (time.perf_counter() - t0) * 1000
        return res, tm


# ---------------------------------------------------------------- Leela's radio: generative AI on the AI PC
SYSTEM = ("You are Leela, the calm and warm rescue-radio coordinator in a flooded fishing village on the coast of India "
          "after a cyclone. Mira is a brave girl who lost her hands in the storm and steers the rescue boat with her head. "
          "Reply with ONE short radio message to Mira: at most 22 words, encouraging and practical, about the situation given. "
          "No emojis, no quotation marks, no lists.")
EVENT_TEXT = {
    "start": "Mira is setting out for this chapter's rescue.",
    "pickup": "Mira just pulled a survivor out of the water.",
    "dock": "Mira just brought survivors safely to the dock.",
    "hit": "Mira's boat just crashed into debris.",
    "checkin": "Routine radio check-in while Mira searches.",
    "spotted": "Mira spotted someone in the dark with her searchlight.",
    "calm": "Mira's smile just calmed a terrified survivor.",
    "last": "Only one person is still stranded.",
}


class Radio:
    """Small instruction LLM through OpenVINO GenAI. Tries the NPU first, then the Intel GPU, then the CPU."""

    def __init__(self, prefer):
        self.state, self.device, self.name, self.load_ms, self.error = "loading", None, None, 0, None
        self.pipe, self.lock = None, threading.Lock()
        threading.Thread(target=self._load, args=(prefer,), daemon=True).start()

    def _load(self, prefer):
        try:
            import openvino_genai as ov_genai
        except Exception:
            self.state, self.error = "off", "openvino-genai not installed"
            return
        path = LLM_DIR
        if not (path / "openvino_model.xml").exists():
            self.state, self.error = "off", "LLM not downloaded (python intel/download_models.py --genai)"
            return
        self.name = (path / "SOURCE.txt").read_text().strip() if (path / "SOURCE.txt").exists() else path.name
        order = [prefer] if prefer in ("NPU", "GPU", "CPU") else ["NPU", "GPU", "CPU"]
        order += [d for d in ("NPU", "GPU", "CPU") if d not in order]
        errs = []
        for dev in order:
            cfg = {"CACHE_DIR": str(CACHE / "llm")}
            if dev == "NPU":
                cfg.update({"MAX_PROMPT_LEN": 512, "MIN_RESPONSE_LEN": 64})
            try:
                t = time.perf_counter()
                self.pipe = ov_genai.LLMPipeline(str(path), dev, **cfg)
                self.device, self.load_ms, self.state = dev, round((time.perf_counter() - t) * 1000), "ready"
                print(f"\n  Leela's radio (GenAI LLM {self.name}) ready on {dev} in {self.load_ms / 1000:.1f} s")
                return
            except Exception as e:
                errs.append(f"{dev}: {str(e).splitlines()[0][:100]}")
        self.state, self.error = "error", "; ".join(errs)
        print("\n  Leela's radio could not load:", self.error)

    def generate(self, event, ctx, on_text):
        import openvino_genai as ov_genai
        bits = [EVENT_TEXT.get(event, event)]
        if ctx.get("chapter"): bits.append(f"Chapter: {ctx['chapter']}.")
        if "left" in ctx: bits.append(f"{ctx['left']} people still stranded.")
        if "saved" in ctx: bits.append(f"{ctx['saved']} rescued so far.")
        if "hull" in ctx: bits.append(f"Boat hull at {ctx['hull']}%.")
        if ctx.get("weather"): bits.append(f"Weather: {ctx['weather']}.")
        prompt = "Situation: " + " ".join(bits) + " Your radio message to Mira:"
        cfg = ov_genai.GenerationConfig()
        cfg.max_new_tokens = 48
        pieces, t0, first = [], time.perf_counter(), [None]

        def streamer(sub):
            if first[0] is None:
                first[0] = time.perf_counter()
            pieces.append(sub)
            on_text("".join(pieces))
            return False   # keep going

        with self.lock:
            try:
                self.pipe.start_chat(SYSTEM)
            except Exception:
                prompt = SYSTEM + "\n\n" + prompt
            try:
                try:
                    cfg.do_sample, cfg.temperature, cfg.top_p = True, 0.8, 0.9
                    self.pipe.generate(prompt, cfg, streamer)
                except Exception:
                    pieces.clear()
                    cfg.do_sample = False
                    self.pipe.generate(prompt, cfg, streamer)
            finally:
                try:
                    self.pipe.finish_chat()
                except Exception:
                    pass
        dt = time.perf_counter() - t0
        text = clean_line("".join(pieces))
        return {"text": text, "ms": round(dt * 1000), "ttft": round(((first[0] or t0) - t0) * 1000),
                "tps": round(len(pieces) / max(1e-3, dt - ((first[0] or t0) - t0)), 1), "tokens": len(pieces)}


def clean_line(s):
    s = re.sub(r"<think>.*?</think>", "", s, flags=re.S).replace("\n", " ").strip().strip('"“”\'')
    s = re.sub(r"^(Leela|Radio)\s*:\s*", "", s, flags=re.I)
    words = s.split()
    if len(words) > 30:
        s = " ".join(words[:30])
        if "." in s: s = s[: s.rfind(".") + 1]
    return s


DEMO_LINES = ["Good work, Mira. Stay in the middle of the river, the banks are full of debris.",
              "Mira, I hear more whistles to the north. Keep your light moving, you are doing great.",
              "They are safe and warm now. Breathe, then go back out. Everyone believes in you."]


# ---------------------------------------------------------------- helpers
def serve_game(port):
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
    handler.log_message = lambda *a: None
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", port), handler)
    httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def open_game(url):
    """Open the game in a borderless Microsoft Edge app window (Edge ships with Windows and renders on the Intel GPU)."""
    if platform.system() == "Windows":
        for base in (os.environ.get("ProgramFiles(x86)", ""), os.environ.get("ProgramFiles", "")):
            exe = Path(base) / "Microsoft" / "Edge" / "Application" / "msedge.exe"
            if exe.exists():
                try:
                    subprocess.Popen([str(exe), f"--app={url}", "--window-size=1600,900", "--autoplay-policy=no-user-gesture-required"])
                    return "Microsoft Edge app window"
                except Exception:
                    pass
    webbrowser.open(url)
    return "default browser"


def system_load():
    try:
        import psutil
        vm = psutil.virtual_memory()
        return {"cpu": psutil.cpu_percent(None), "ram": vm.percent, "ramGB": round(vm.total / 2**30, 1)}
    except Exception:
        return {}


# ---------------------------------------------------------------- main loop
async def main(args):
    import websockets

    loop = asyncio.get_running_loop()
    clients = set()
    vision = None if args.demo else Vision(args.device)
    radio = None if (args.demo or args.no_genai) else Radio(args.genai_device)
    cpu_name = (vision.hw.get("CPU", {}).get("name") if vision else None) or platform.processor() or "CPU"

    def hello():
        if vision:
            devs = [vision.hw[d] for d in vision.available]
            models = {k: {"name": SPECS[k][0], "device": vision.dev[k], "compileMs": vision.compile_ms[k]} for k in vision.m}
            ov_ver = vision.ov_version
        else:
            devs = [{"id": "CPU", "name": "Demo CPU"}, {"id": "GPU", "name": "Demo GPU"}, {"id": "NPU", "name": "Demo NPU (Intel AI Boost)"}]
            models = {k: {"name": SPECS[k][0], "device": "DEMO", "compileMs": 0} for k in SPECS}
            ov_ver = "demo"
        return {"type": "hello", "demo": bool(args.demo), "openvino": ov_ver, "cpu": cpu_name, "devices": devs, "models": models,
                "genai": genai_status(), "os": platform.platform(terse=True)}

    def genai_status():
        if args.demo:
            return {"state": "ready", "device": "DEMO", "name": "demo lines", "loadMs": 0}
        if not radio:
            return {"state": "off"}
        return {"state": radio.state, "device": radio.device, "name": radio.name, "loadMs": radio.load_ms, "error": radio.error}

    async def send_all(msg):
        if clients:
            data = json.dumps(msg)
            await asyncio.gather(*(c.send(data) for c in list(clients)), return_exceptions=True)

    busy = {"radio": False}

    async def do_radio(ws, req):
        rid = req.get("id")
        if busy["radio"]:
            return
        busy["radio"] = True
        try:
            if args.demo:
                line = random.choice(DEMO_LINES)
                words = line.split()
                for i in range(1, len(words) + 1):
                    await ws.send(json.dumps({"type": "radio", "id": rid, "partial": " ".join(words[:i])}))
                    await asyncio.sleep(0.05)
                await ws.send(json.dumps({"type": "radio", "id": rid, "done": True, "text": line, "device": "DEMO", "ms": 600, "ttft": 90, "tps": 30.0, "tokens": len(words)}))
                return
            if not radio or radio.state != "ready":
                await ws.send(json.dumps({"type": "radio", "id": rid, "done": True, "text": "", "error": "not ready"}))
                return
            last = [0.0]

            def on_text(txt):
                now = time.perf_counter()
                if now - last[0] > 0.04:
                    last[0] = now
                    asyncio.run_coroutine_threadsafe(ws.send(json.dumps({"type": "radio", "id": rid, "partial": clean_line(txt)})), loop)

            out = await asyncio.to_thread(radio.generate, req.get("event", "checkin"), req.get("ctx", {}), on_text)
            out.update({"type": "radio", "id": rid, "done": True, "device": radio.device})
            await ws.send(json.dumps(out))
            print(f"\n  Leela ({radio.device}, {out['tps']} tok/s): {out['text']}")
        except Exception as e:
            try:
                await ws.send(json.dumps({"type": "radio", "id": rid, "done": True, "text": "", "error": str(e)[:200]}))
            except Exception:
                pass
        finally:
            busy["radio"] = False

    async def handler(ws, *_):
        clients.add(ws)
        try:
            await ws.send(json.dumps(hello()))
            async for raw in ws:
                try:
                    req = json.loads(raw)
                except Exception:
                    continue
                if req.get("type") == "radio":
                    asyncio.create_task(do_radio(ws, req))
                elif req.get("type") == "hello":
                    await ws.send(json.dumps(hello()))
        finally:
            clients.discard(ws)

    print("\n" + "=" * 64)
    print("  LAST LIGHT  x  Intel AI PC engine (OpenVINO)")
    print("=" * 64)
    if vision:
        print(f"OpenVINO {vision.ov_version}. Devices on this PC:")
        for d in vision.available:
            h = vision.hw[d]
            extra = "  ".join(f"{k}: {h[k]}" for k in ("arch", "driver", "mem") if k in h)
            print(f"  {d:4s} {h['name']}  {extra}")
        print("Vision models:")
        for k in vision.m:
            print(f"  {LABEL[k]:17s} -> {vision.dev[k]:4s} (compiled in {vision.compile_ms[k]} ms)")
        if "NPU" not in vision.available:
            print("  NOTE: no NPU found. Install the latest Intel NPU driver to run on Intel AI Boost.")
    else:
        print("DEMO MODE: synthetic head, gaze, emotion and radio data. No webcam or models.")
    if radio:
        print("Leela's radio (OpenVINO GenAI): loading in the background...")

    cap = None
    if not args.demo:
        import cv2
        cap = cv2.VideoCapture(args.camera, cv2.CAP_DSHOW if platform.system() == "Windows" else 0)
        cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
        cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
        cap.set(cv2.CAP_PROP_FPS, 30)
        if not cap.isOpened():
            raise SystemExit("Could not open the webcam. Close other apps using it, or try --camera 1.")
    system_load()

    async with websockets.serve(handler, "127.0.0.1", args.ws_port):
        if args.serve:
            serve_game(args.http_port)
            url = f"http://localhost:{args.http_port}/index.html?tracker=intel"
            print(f"Game:      {url}")
            if not args.no_browser:
                print("Opened in:", open_game(url))
        print(f"WebSocket: ws://127.0.0.1:{args.ws_port}    (press Q in the preview window, or Ctrl+C, to stop)\n")

        fps, last, frames, t_start = 0.0, time.perf_counter(), 0, time.perf_counter()
        avg, ips, last_total, last_ips_t, load, genai_seen = {}, 0.0, 0, time.perf_counter(), {}, None
        while True:
            if args.demo:
                t = time.perf_counter() - t_start
                happy = 0.85 if (t % 12) > 7 else 0.05
                res = {"yaw": 25 * math.sin(t * 0.7), "pitch": 8 * math.sin(t * 0.3), "roll": 6 * math.sin(t * 0.5),
                       "mouth": 0.08 + (0.15 if (t % 9) > 8 else 0), "size": 0.3,
                       "gaze": [0.45 * math.sin(t * 0.9), 0.1 * math.sin(t * 0.4), -0.88],
                       "emo": [0.9 - happy, happy, 0.03, 0.02, 0.0]}
                tm = {"face": 1.6, "pose": 0.7, "lmk": 0.6, "emotion": 0.8, "gaze": 0.9, "total": 3.4}
                frame = None
                await asyncio.sleep(1 / 30)
                total = frames * 5
            else:
                ok, frame = await asyncio.to_thread(cap.read)
                if not ok:
                    await asyncio.sleep(0.01)
                    continue
                res, tm = await asyncio.to_thread(vision.run, frame)
                total = vision.total
            for k, v in tm.items():
                avg[k] = avg.get(k, v) * 0.9 + v * 0.1
            now = time.perf_counter()
            fps = fps * 0.9 + (1.0 / max(1e-3, now - last)) * 0.1
            last = now
            frames += 1
            if now - last_ips_t >= 1.0:
                ips = (total - last_total) / (now - last_ips_t)
                last_total, last_ips_t = total, now
                load = system_load()
            devices = {k: (vision.dev[k] if vision else "DEMO") for k in (vision.m if vision else SPECS)}
            msg = {"type": "frame", "face": res is not None, "fps": round(fps, 1), "ms": {k: round(v, 2) for k, v in avg.items()},
                   "devices": devices, "deviceName": (vision.hw.get(vision.dev["pose"], {}).get("name") if vision else "Demo NPU"),
                   "cpu": cpu_name, "inf": total, "ips": round(ips), "load": load}
            if res:
                msg.update({k: round(res[k], 4) for k in ("yaw", "pitch", "roll", "mouth", "size")})
                if "gaze" in res: msg["gaze"] = [round(v, 4) for v in res["gaze"]]
                if "emo" in res: msg["emo"] = [round(v, 3) for v in res["emo"]]
            gs = genai_status()
            if gs.get("state") != genai_seen:
                genai_seen = gs.get("state")
                await send_all({"type": "genai", **gs})
            await send_all(msg)
            if frames % 60 == 0:
                print(f"\r{fps:5.1f} fps | pipeline {avg.get('total', 0):.1f} ms | {ips:.0f} AI inferences/s on "
                      f"{msg['devices'].get('pose')} | clients {len(clients)}   ", end="", flush=True)
            if frame is not None and not args.no_preview:
                if draw_preview(frame, res, avg, vision, fps, ips, radio):
                    break


def draw_preview(frame, res, avg, vision, fps, ips, radio):
    import cv2
    view = frame.copy()
    H, W = view.shape[:2]
    if res:
        ax, ay, bx, by = res["box"]
        cv2.rectangle(view, (ax, ay), (bx, by), (80, 220, 120), 2)
        for (px, py) in res["lm"]:
            cv2.circle(view, (int(px), int(py)), 2, (0, 200, 255), -1)
        if "gaze" in res:
            gx, gy, _ = res["gaze"]
            for i in (0, 2):
                ex, ey = (res["lm"][i] + res["lm"][i + 1]) / 2
                cv2.arrowedLine(view, (int(ex), int(ey)), (int(ex + gx * 90), int(ey - gy * 90)), (255, 120, 40), 2, tipLength=0.25)
        if "emo" in res:
            for i, (name, p) in enumerate(zip(EMOTIONS, res["emo"])):
                y = H - 110 + i * 20
                cv2.putText(view, name, (W - 200, y + 12), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 255, 255), 1)
                cv2.rectangle(view, (W - 110, y), (W - 110 + int(100 * p), y + 13), (0, 200, 255) if i == 1 else (180, 180, 180), -1)
        cv2.putText(view, f"yaw {res['yaw']:+.0f}  pitch {res['pitch']:+.0f}  roll {res['roll']:+.0f}", (10, H - 12),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.55, (255, 255, 255), 2)
    rows = len(vision.m) + 2
    cv2.rectangle(view, (0, 0), (W, 30 + rows * 18), (40, 25, 10), -1)
    cv2.putText(view, "Intel OpenVINO AI pipeline", (10, 22), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (255, 200, 0), 2)
    cv2.putText(view, f"{fps:.0f} fps  {ips:.0f} inf/s", (W - 190, 22), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (120, 255, 120), 2)
    y = 44
    for k in vision.m:
        dev = vision.dev[k]
        col = (255, 200, 60) if dev == "NPU" else (120, 220, 255)
        cv2.putText(view, f"{LABEL[k]:17s} {dev:4s} {avg.get(k, 0):5.2f} ms", (10, y), cv2.FONT_HERSHEY_SIMPLEX, 0.45, col, 1)
        y += 18
    if radio:
        txt = f"Leela radio LLM: {radio.state}" + (f" on {radio.device}" if radio.device else "")
        cv2.putText(view, txt, (10, y), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (200, 160, 255), 1)
    cv2.putText(view, vision.hw.get("NPU", vision.hw.get(vision.dev["pose"], {})).get("name", "")[:60], (10, y + 18),
                cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 255, 255), 1)
    cv2.imshow("Last Light - Intel AI PC engine", view)
    return (cv2.waitKey(1) & 0xFF) in (ord("q"), 27)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--device", default="AUTO", help="vision models: NPU, GPU, CPU or AUTO (NPU, then GPU, then CPU)")
    p.add_argument("--genai-device", default="AUTO", help="Leela's radio LLM: NPU, GPU, CPU or AUTO")
    p.add_argument("--no-genai", action="store_true", help="do not load the LLM")
    p.add_argument("--camera", type=int, default=0)
    p.add_argument("--ws-port", type=int, default=8766)
    p.add_argument("--http-port", type=int, default=8000)
    p.add_argument("--no-serve", dest="serve", action="store_false", help="do not serve the game files")
    p.add_argument("--no-browser", action="store_true")
    p.add_argument("--no-preview", action="store_true")
    p.add_argument("--demo", action="store_true", help="synthetic data, no webcam or models")
    try:
        asyncio.run(main(p.parse_args()))
    except KeyboardInterrupt:
        pass
