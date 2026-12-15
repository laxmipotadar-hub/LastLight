"""Last Light - Intel(R) OpenVINO(TM) head tracker for Intel Core Ultra AI PCs.

Runs three Intel pre-trained models on the laptop's NPU (Intel AI Boost) when
available, falling back to the integrated GPU or the CPU, and streams head
yaw/pitch/roll, mouth opening and face size to the game over a local WebSocket.

    python intel/intel_tracker.py            # track, serve the game, open the browser
    python intel/intel_tracker.py --device NPU --no-browser
    python intel/intel_tracker.py --demo     # no webcam: synthetic head motion (for testing)

Game: http://localhost:8000/?tracker=intel     WebSocket: ws://127.0.0.1:8766
"""
import argparse
import asyncio
import functools
import http.server
import json
import math
import platform
import socketserver
import threading
import time
import webbrowser
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
MODELS = HERE / "models"
FACE, POSE, LMK = "face-detection-retail-0004", "head-pose-estimation-adas-0001", "facial-landmarks-35-adas-0002"


# ---------------------------------------------------------------- OpenVINO models
class Models:
    def __init__(self, prefer: str):
        import openvino as ov
        self.core = ov.Core()
        self.available = self.core.available_devices
        self.names = {d: self._name(d) for d in self.available}
        order = [prefer] if prefer != "AUTO" else ["NPU", "GPU", "CPU"]
        order += [d for d in ("NPU", "GPU", "CPU") if d not in order]
        self.face, self.face_dev = self._compile(FACE, order)
        self.pose, self.pose_dev = self._compile(POSE, order)
        self.lmk, self.lmk_dev = self._compile(LMK, order)
        self.face_req, self.pose_req, self.lmk_req = (m.create_infer_request() for m in (self.face, self.pose, self.lmk))
        self.pose_out = self._pose_outputs()

    def _name(self, dev):
        try:
            return self.core.get_property(dev, "FULL_DEVICE_NAME")
        except Exception:
            return dev

    def _compile(self, name, order):
        xml = MODELS / f"{name}.xml"
        if not xml.exists():
            raise SystemExit(f"Missing model {xml}. Run: python intel/download_models.py")
        model = self.core.read_model(xml)
        errors = []
        for dev in order:
            if dev not in self.available:
                continue
            try:
                cfg = {"PERFORMANCE_HINT": "LATENCY"}
                compiled = self.core.compile_model(model, dev, cfg)
                return compiled, dev
            except Exception as e:  # e.g. an operation the NPU compiler does not support
                errors.append(f"{dev}: {str(e).splitlines()[0][:120]}")
        raise SystemExit(f"Could not compile {name} on any device:\n  " + "\n  ".join(errors))

    def _pose_outputs(self):
        found = {}
        for out in self.pose.outputs:
            n = " ".join(out.get_names()).lower()
            for key, tags in (("yaw", ("fc_y", "angle_y")), ("pitch", ("fc_p", "angle_p")), ("roll", ("fc_r", "angle_r"))):
                if any(t in n for t in tags):
                    found[key] = out
        if len(found) != 3:
            outs = list(self.pose.outputs)
            found = {"yaw": outs[0], "pitch": outs[1], "roll": outs[2]}
        return found

    @staticmethod
    def blob(img, w, h):
        import cv2
        return cv2.resize(img, (w, h)).transpose(2, 0, 1)[None].astype(np.float32)

    def run(self, frame):
        """Returns (result dict or None, timings in ms)."""
        H, W = frame.shape[:2]
        t0 = time.perf_counter()
        inp = self.face.inputs[0]
        _, _, fh, fw = inp.shape
        det = self.face_req.infer({0: self.blob(frame, fw, fh)})[self.face.outputs[0]].reshape(-1, 7)
        t1 = time.perf_counter()
        det = det[det[:, 2] > 0.6]
        if len(det) == 0:
            return None, {"face": (t1 - t0) * 1000, "pose": 0.0, "lmk": 0.0}
        x0, y0, x1, y1 = max(det, key=lambda d: (d[5] - d[3]) * (d[6] - d[4]))[3:7]
        bw, bh = (x1 - x0) * W, (y1 - y0) * H
        cx, cy = (x0 + x1) / 2 * W, (y0 + y1) / 2 * H
        s = max(bw, bh) * 1.15
        ax, ay, bx, by = int(max(0, cx - s / 2)), int(max(0, cy - s / 2)), int(min(W, cx + s / 2)), int(min(H, cy + s / 2))
        crop = frame[ay:by, ax:bx]
        if crop.size == 0:
            return None, {"face": (t1 - t0) * 1000, "pose": 0.0, "lmk": 0.0}
        res = self.pose_req.infer({0: self.blob(crop, 60, 60)})
        yaw, pitch, roll = (float(np.ravel(res[self.pose_out[k]])[0]) for k in ("yaw", "pitch", "roll"))
        t2 = time.perf_counter()
        lm = np.ravel(self.lmk_req.infer({0: self.blob(crop, 60, 60)})[self.lmk.outputs[0]]).reshape(35, 2)
        t3 = time.perf_counter()
        mouth = float(abs(lm[11][1] - lm[10][1]))                        # outer lip centres, normalised to the crop
        result = {"yaw": yaw, "pitch": pitch, "roll": roll, "mouth": mouth, "size": float(bw / W),
                  "box": [ax, ay, bx, by], "lm": (lm * [bx - ax, by - ay] + [ax, ay]).tolist()}
        return result, {"face": (t1 - t0) * 1000, "pose": (t2 - t1) * 1000, "lmk": (t3 - t2) * 1000}


# ---------------------------------------------------------------- local web server for the game
def serve_game(port):
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
    handler.log_message = lambda *a: None
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", port), handler)
    httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


# ---------------------------------------------------------------- main loop
async def main(args):
    import websockets

    clients = set()

    async def handler(ws, *_):
        clients.add(ws)
        try:
            async for _ in ws:
                pass
        finally:
            clients.discard(ws)

    cpu_name = platform.processor() or "CPU"
    models = None
    if not args.demo:
        models = Models(args.device)
        cpu_name = models.names.get("CPU", cpu_name)
    print("\n=== Last Light - Intel OpenVINO head tracker ===")
    if models:
        print("OpenVINO devices found:", ", ".join(f"{d} ({models.names[d]})" for d in models.available))
        print(f"  face detection   -> {models.face_dev}  ({models.names[models.face_dev]})")
        print(f"  head pose        -> {models.pose_dev}  ({models.names[models.pose_dev]})")
        print(f"  facial landmarks -> {models.lmk_dev}  ({models.names[models.lmk_dev]})")
        if "NPU" not in models.available:
            print("  NOTE: no NPU found. Install the Intel NPU driver to run on Intel AI Boost.")
    else:
        print("DEMO MODE: synthetic head motion, no webcam or models.")

    cap = None
    if not args.demo:
        import cv2
        cap = cv2.VideoCapture(args.camera, cv2.CAP_DSHOW if platform.system() == "Windows" else 0)
        cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
        cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
        if not cap.isOpened():
            raise SystemExit("Could not open the webcam. Close other apps using it, or try --camera 1.")

    async with websockets.serve(handler, "127.0.0.1", args.ws_port):
        if args.serve:
            serve_game(args.http_port)
            url = f"http://localhost:{args.http_port}/index.html?tracker=intel"
            print(f"Game:      {url}")
            if not args.no_browser:
                webbrowser.open(url)
        print(f"WebSocket: ws://127.0.0.1:{args.ws_port}    (press Q in the preview window, or Ctrl+C, to stop)\n")

        fps, last, frames, t_start = 0.0, time.perf_counter(), 0, time.perf_counter()
        avg = {"face": 0.0, "pose": 0.0, "lmk": 0.0}
        while True:
            if args.demo:
                t = time.perf_counter() - t_start
                res = {"yaw": 25 * math.sin(t * 0.7), "pitch": 8 * math.sin(t * 0.3), "roll": 6 * math.sin(t * 0.5),
                       "mouth": 0.08 + (0.15 if (t % 9) > 8 else 0), "size": 0.3}
                tm = {"face": 2.1, "pose": 0.9, "lmk": 0.8}
                frame = None
                await asyncio.sleep(1 / 30)
            else:
                ok, frame = await asyncio.to_thread(cap.read)
                if not ok:
                    await asyncio.sleep(0.01)
                    continue
                res, tm = await asyncio.to_thread(models.run, frame)
            for k in avg:
                avg[k] = avg[k] * 0.9 + tm[k] * 0.1
            now = time.perf_counter()
            fps = fps * 0.9 + (1.0 / max(1e-3, now - last)) * 0.1
            last = now
            frames += 1
            msg = {
                "face": res is not None, "fps": round(fps, 1), "ms": {k: round(v, 2) for k, v in avg.items()},
                "devices": {"face": models.face_dev if models else "DEMO", "pose": models.pose_dev if models else "DEMO",
                            "lmk": models.lmk_dev if models else "DEMO"},
                "deviceName": (models.names.get(models.pose_dev) if models else "Demo mode"), "cpu": cpu_name,
            }
            if res:
                msg.update({k: round(res[k], 4) for k in ("yaw", "pitch", "roll", "mouth", "size")})
            if clients:
                data = json.dumps(msg)
                await asyncio.gather(*(c.send(data) for c in list(clients)), return_exceptions=True)
            if frames % 60 == 0:
                print(f"\r{fps:5.1f} fps | face {avg['face']:.2f} ms | pose {avg['pose']:.2f} ms on {msg['devices']['pose']} "
                      f"| landmarks {avg['lmk']:.2f} ms | game clients: {len(clients)}   ", end="", flush=True)
            if frame is not None and not args.no_preview:
                import cv2
                view = frame.copy()
                if res:
                    ax, ay, bx, by = res["box"]
                    cv2.rectangle(view, (ax, ay), (bx, by), (80, 220, 120), 2)
                    for (px, py) in res["lm"]:
                        cv2.circle(view, (int(px), int(py)), 2, (0, 200, 255), -1)
                    cx, cy = (ax + bx) // 2, (ay + by) // 2
                    yaw, pitch = math.radians(res["yaw"]), math.radians(res["pitch"])
                    cv2.arrowedLine(view, (cx, cy), (int(cx - 80 * math.sin(yaw)), int(cy - 80 * math.sin(pitch))), (0, 140, 255), 3)
                    cv2.putText(view, f"yaw {res['yaw']:+.0f}  pitch {res['pitch']:+.0f}  roll {res['roll']:+.0f}", (10, 455), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2)
                cv2.rectangle(view, (0, 0), (640, 74), (30, 30, 30), -1)
                cv2.putText(view, "Intel OpenVINO head tracking", (10, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 200, 0), 2)
                cv2.putText(view, f"pose+landmarks on {models.pose_dev} ({models.names[models.pose_dev][:28]})  face on {models.face_dev}", (10, 46), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 255, 255), 1)
                cv2.putText(view, f"{fps:.0f} fps   pose {avg['pose']:.1f} ms   landmarks {avg['lmk']:.1f} ms   face {avg['face']:.1f} ms", (10, 66), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (120, 255, 120), 1)
                cv2.imshow("Last Light - Intel OpenVINO tracker", view)
                if (cv2.waitKey(1) & 0xFF) in (ord("q"), 27):
                    break


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--device", default="AUTO", help="NPU, GPU, CPU or AUTO (tries NPU, then GPU, then CPU)")
    p.add_argument("--camera", type=int, default=0)
    p.add_argument("--ws-port", type=int, default=8766)
    p.add_argument("--http-port", type=int, default=8000)
    p.add_argument("--no-serve", dest="serve", action="store_false", help="do not serve the game files")
    p.add_argument("--no-browser", action="store_true")
    p.add_argument("--no-preview", action="store_true")
    p.add_argument("--demo", action="store_true", help="synthetic head motion, no webcam or models")
    try:
        asyncio.run(main(p.parse_args()))
    except KeyboardInterrupt:
        pass
