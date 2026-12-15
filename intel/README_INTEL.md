# Last Light on an Intel® AI PC

On an Intel® Core™ Ultra laptop, Last Light uses **all three engines of the chip**, and the game shows live which part of the chip does what:

| Engine | What it does in Last Light |
| --- | --- |
| **NPU** (Intel® AI Boost) | Five Intel vision AI models on every webcam frame (about 150 inferences a second), plus Leela's generative-AI radio voice |
| **GPU** (Intel® Arc™ Graphics) | Renders the 3D storm: terrain, waves, rain, lightning, bloom |
| **CPU** (Intel® Core™ Ultra) | Game logic, synthesized audio, webcam capture |

Everything runs locally with **Intel® OpenVINO™**. No video or voice leaves the laptop, and nothing is paid.

## What the AI does in the game

| Intel model (OpenVINO) | Gameplay |
| --- | --- |
| face-detection-retail-0004 | Finds the player's face |
| head-pose-estimation-adas-0001 | Turn or tilt to **steer**, bend down for **full speed** |
| facial-landmarks-35-adas-0002 | Open your mouth to **brake**; gives the eye positions for the gaze model |
| gaze-estimation-adas-0002 | **The boat's searchlight follows your eyes.** Look at a stranded person for half a second to *spot* them: +3 coins and 25% more time before they give up |
| emotions-recognition-retail-0003 | Rescued survivors are terrified. **Smile at them** to calm them: +8 coins |
| Qwen2.5-1.5B-Instruct INT4 through **OpenVINO GenAI** | **Leela's radio**: a language model on the laptop writes each of her lines live from what is happening (rescues, crashes, spotting, weather), streamed word by word, then spoken |

The pipeline is tuned for the NPU:
- Head pose, landmarks and emotion run **in parallel** as async infer requests, and gaze runs after them.
- **NPU turbo** is turned on when the driver offers it.
- **Compiled models are cached** in `intel/.ovcache`, so the second start is fast.
- Each model falls back to the GPU and then the CPU on its own if the NPU can't run it. The game always shows the real device.

## Setup (one time)

1. Install **Git** (git-scm.com) and **Python 3.11 or 3.12** (python.org). On the first Python installer screen, tick **"Add python.exe to PATH"**.
2. Open Task Manager → Performance and check that **NPU 0: Intel(R) AI Boost** is there. If it isn't, install the latest Intel NPU driver and restart.
3. `git clone https://github.com/laxmipotadar-hub/LastLight.git`. If you cloned it before, run `git pull` inside the folder instead.
4. Double-click **`intel\run_intel.bat`**. The first run installs OpenVINO, OpenVINO GenAI and OpenCV, downloads the five Intel models (about 10 MB) and the radio LLM (about 1 GB), so allow 5 to 15 minutes. Later runs start in seconds.
5. The game opens in an **Edge app window**, and a preview window opens beside it. Click **⚡ Intel AI PC mode**.

**Low on RAM?** Close Chrome tabs and other apps first: the LLM needs about 1.5 GB free. You can also run **`intel\run_intel_lite.bat`**, which uses the vision models only and skips the LLM.

## Proving it to judges (all live, nothing faked)

1. **AI PC check screen.** After you click Intel mode, the game shows your real CPU, GPU and NPU names, the OpenVINO version, every model with the device it was compiled on, and the radio LLM's device.
2. **Silicon HUD** (top left, press **I** to shrink it):
   - The NPU row shows models, milliseconds per frame and AI inferences per second.
   - The GPU row shows the game's fps on Intel Arc.
   - The CPU row shows load and RAM use.
   - A latency graph runs underneath.
3. **Preview window.** Shows your face box, 35 landmarks, gaze arrows from both eyes, emotion bars, and the device and latency of each model.
4. **Leela's radio.** Each line is tagged *"✨ written live by generative AI on the NPU · 0.9 s · 18 tokens/s"*. The tracker console prints every generated line too.
5. **Results screen.** For example: *"⚡ Intel® AI PC: 48,210 AI inferences on the NPU · 3.1 ms per frame · 4 survivors spotted with your eyes · 3 calmed with a smile · 5 radio lines written live by generative AI"*.
6. **Task Manager.** Performance → NPU 0 shows the graph rising while you play. Keep it on screen in the video.
7. **Benchmark.** Double-click **`intel\benchmark.bat`**. It times every vision model and the LLM on the NPU, GPU and CPU and writes `intel\benchmark_results.md`. Put that table in your slides.

### A 40-second demo shot
Screen layout: game on the left (about two-thirds), with the tracker preview and Task Manager's NPU graph stacked on the right.
1. **Look** at a stranded villager: the searchlight swings to them and they're *spotted*.
2. **Steer** with your head and pick them up.
3. **Smile**: they calm down.
4. Leela's radio line **types itself out live** on the NPU.
5. Point to the NPU graph moving.

### What to say
> "Last Light uses all three engines of the Intel Core Ultra. The NPU runs five Intel vision models every frame: head pose to steer, mouth to brake, eye gaze to aim the searchlight, and emotion so a smile can calm a survivor. It also runs a small language model that writes the radio operator's lines live. The Arc GPU renders the storm, and the CPU runs the game. All of it is on-device with OpenVINO: private, offline and free. For a player who can't use their hands, the AI PC turns their face into a complete controller."

Only quote numbers you measured on your laptop: the HUD, the results screen and `benchmark_results.md`.

## Options

```
intel\run_intel.bat --no-genai          vision only (no LLM)
intel\run_intel.bat --device GPU        vision models on the Intel Arc GPU instead
intel\run_intel.bat --genai-device GPU  run the radio LLM on the GPU (if the NPU can't compile it)
intel\run_intel.bat --camera 1          use a second webcam
intel\run_intel.bat --no-browser        don't open the game (e.g. you'll use the Windows exe)
intel\run_intel.bat --demo              no webcam or models: synthetic data, for testing
python intel\download_models.py --genai --repo OpenVINO/<other-model>-ov    try another OpenVINO LLM
```

The **Windows exe** detects the running tracker by itself and opens straight into Intel mode. Start `run_intel.bat --no-browser`, then open the exe.

## Troubleshooting

- **"Intel tracker not found" in the game:** `run_intel.bat` isn't running yet. Wait for the line `WebSocket: ws://127.0.0.1:8766`.
- **A model shows GPU or CPU instead of NPU:** that model hit an operation the NPU compiler doesn't support on your driver. Update the NPU driver; the game still works.
- **Radio says "warming up" for a long time:** the first NPU compile of an LLM can take a few minutes. It's cached afterwards. You can also try `--genai-device GPU`.
- **Steering feels reversed:** redo calibration from the pause menu. Turn left at the LEFT step; the game learns the direction from that.
