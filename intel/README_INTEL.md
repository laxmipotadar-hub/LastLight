# Intel AI PC mode: head tracking on the Intel NPU with OpenVINO

Last Light can run its head-tracking AI on the **NPU (Intel AI Boost)** of an Intel Core Ultra laptop, using **Intel OpenVINO** and three **Intel pre-trained models** from the Open Model Zoo. The tracker runs locally and streams head angles to the game over a local WebSocket. No video leaves the laptop.

```
Webcam ──► OpenCV ──► face-detection-retail-0004 ──► face crop ──┬─► head-pose-estimation-adas-0001  (yaw, pitch, roll)  ─┐
                       (NPU / GPU / CPU)                          └─► facial-landmarks-35-adas-0002  (mouth opening)      ├─► WebSocket ─► game
                                                                         (NPU: Intel AI Boost)                             ┘   ws://127.0.0.1:8766
```

| Model | What it does in the game |
| --- | --- |
| face-detection-retail-0004 | Finds the player's face in each webcam frame |
| head-pose-estimation-adas-0001 | Head yaw, pitch and roll in degrees: turn or tilt to steer, bend down for full speed |
| facial-landmarks-35-adas-0002 | 35 face points: lip distance drives the mouth-open brake |

Each model is compiled on the **NPU first**, then the integrated GPU, then the CPU, whichever works. The tracker prints the device used for each model.

## Setup on the Intel AI PC (one time, about 10 minutes)

1. **Install Git** (git-scm.com) and **Python 3.11 or 3.12** (python.org). On the first Python installer screen, tick **"Add python.exe to PATH"**.
2. **Check the NPU driver.** Open Task Manager, go to Performance, and look for **NPU 0**. If it's missing, install the latest **Intel NPU Driver for Windows** from Intel's download center (or through Windows Update), then restart.
3. **Get the project:**
   ```
   git clone https://github.com/laxmipotadar-hub/LastLight.git
   cd LastLight
   ```
4. **Double-click `intel\run_intel.bat`.** The first run creates a Python environment, installs OpenVINO, OpenCV and websockets, and downloads the three Intel models. Later runs start in seconds.
5. A **preview window** opens showing your face, the landmarks and the devices used, and the **game opens in your browser** at `http://localhost:8000/?tracker=intel`.
6. In the game, click **⚡ Intel AI PC mode**. Calibrate, watch the story, play.

If model download fails: run `pip install openvino-dev` inside `intel\.venv` and run `download_models.py` again, or put the FP16 `.xml` and `.bin` files into `intel\models\` yourself.

## How to prove the game uses the Intel NPU

1. **Tracker window and console.** They print the device for each model, for example `head pose -> NPU (Intel(R) AI Boost)`, plus live milliseconds per inference.
2. **In-game badge.** In Intel mode, a blue badge shows *"⚡ Intel® OpenVINO™ head tracking · Pose + landmarks on NPU · Intel(R) AI Boost · x ms"*, updated twice a second from the tracker.
3. **Windows Task Manager.** Open Performance, then NPU 0. The NPU graph rises while you play and drops when you close the tracker. Record this in your demo video.
4. **Benchmark.** Double-click `intel\benchmark.bat`. It runs every model on NPU, GPU and CPU and writes `intel\benchmark_results.md` with latency and throughput per device. Put that table in the README or slides.

### Demo video shot (about 20 seconds)
Split the screen into three: **game** (with the blue badge) · **tracker preview** (face box, landmarks, "on NPU") · **Task Manager NPU graph**. Turn your head and the boat turns, the landmarks move and the NPU graph moves.

### What to say to judges
> "Head tracking runs on the Intel Core Ultra NPU through OpenVINO, using Intel's own pre-trained head-pose and facial-landmark models. Running it on the NPU keeps the CPU and GPU free for the 3D game and uses less power. Any player with an Intel AI PC and a webcam can play hands-free, and no video leaves the laptop."

Only quote numbers you measured on your laptop (from `benchmark_results.md` and the badge).

## Options

```
intel\run_intel.bat --device NPU     force the NPU (fails if a model can't run there)
intel\run_intel.bat --device GPU     run on the integrated Intel Arc GPU instead
intel\run_intel.bat --camera 1       use a second webcam
intel\run_intel.bat --no-browser     don't open the browser (e.g. when using the Windows exe)
intel\run_intel.bat --demo           no webcam or models: synthetic head motion, for testing
```

The **Windows exe** also has the ⚡ Intel AI PC mode button. Start `run_intel.bat --no-browser` first, then open the exe.
