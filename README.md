# 🌊 Last Light: Mira's Rescue

### A 3D cyclone-rescue game you play with only your head.

After a cyclone, Mira has lost both hands. She steers a rescue boat through her flooded valley with head movements alone, and so do you. All you need is a webcam.

**Game for Good 2026 · Track 1 · PS02: AccessQuest, Gaming Without Barriers**
Built for Intel AI PCs with **OpenVINO**, and playable in any modern browser.

<p>
  <a href="https://laxmipotadar-hub.github.io/LastLight/"><b>▶ Play in your browser</b></a> ·
  <a href="#-intel-ai-pc-mode">⚡ Intel AI PC mode</a> ·
  <a href="#-what-players-learn">🎓 What players learn</a> ·
  <a href="#-how-to-play">🎮 How to play</a>
</p>

![Three.js](https://img.shields.io/badge/Three.js-r160-black)
![MediaPipe](https://img.shields.io/badge/MediaPipe-Face%20Landmarker-0F9D58)
![OpenVINO](https://img.shields.io/badge/Intel-OpenVINO-0071C5)
![No build step](https://img.shields.io/badge/build-none-lightgrey)
![License](https://img.shields.io/badge/license-MIT-green)

---

## 💡 Why we built it

**1.3 billion people**, about 1 in 6 of us, live with a significant disability (WHO). Most games still assume you have two working hands.

Last Light asks a simple question: **what if your head was the whole controller?** Every part of the game, menus included, works without hands after one click to allow the camera. Along the way, players learn real cyclone-safety lessons by living through them.

---

## 📖 The story

A cyclone hits the fishing village of Sagarpur. Mira's father, **Appa**, takes his boat out to save stranded fishermen and doesn't come back. Mira loses her hands when her house collapses. The rescue teams are overwhelmed.

Her friend **Arjun** builds her a head-controlled steering rig, and Captain **Leela** guides her over the radio. Mira sets out to bring her neighbours home, and, in the last chapter, to find her father by the light of his torch.

| Chapter | Setting | What happens |
|---|---|---|
| **1. First Waters** | Dusk, rising flood | Learn the controls while floodwater climbs the walls of the houses |
| **2. The Debris Field** | Night storm, rain and lightning | Dodge wreckage, survive the eye of the storm |
| **3. Fog Bank** | Thick fog | Steer by sound, and choose between an official report and a rumour |
| **4. The Last Light** | Clear night | Cross the dark valley to rescue Appa (always unlocked) |

---

## 🎓 What players learn

Each chapter turns one real cyclone-safety rule into **gameplay**, so players learn it by living through it, not by reading a pop-up. After each chapter, a short screen says what just happened to the player and names the real rule and its source.

| Chapter | What happens in the game | The real-world lesson |
|---|---|---|
| **1** | Floodwater climbs the walls, and the houses nearest the coast go under first. Reach them in time, or a helicopter has to take that family. | **Storm surge**, the sea pushed inland, is the deadliest part of a cyclone. Evacuate low ground near the coast first. |
| **2** | The storm suddenly goes calm. A villager shouts "It's over!" and two people climb down off their roofs. Then the wind returns from the opposite side, pushes the boat, and those villagers are in danger. | The calm **eye of the storm** is a trap: the wind comes back from the other direction. Never leave shelter during the calm. |
| **3** | Two calls arrive: an official report (**!**) and an unknown caller (**?**). The rumour leads to nobody and costs 15 seconds. The official report leads to a real survivor. | In a disaster, **trust official sources** (IMD, NDMA, radio, TV), not rumours. |
| **4** | Appa is found because he stayed with his boat and kept flashing his torch, and someone saw it. | If you are stranded, **stay put and signal**. Never wade or swim through floodwater. |

The ending compares two real cyclones on the same coast. In **Odisha, 1999**, a super cyclone killed more than 10,000 people. In **2013, Cyclone Phailin**, almost as strong, early warnings and the evacuation of close to 1 million people kept deaths below 100.

There is also a second lesson: players finish the whole game **without using their hands**, just like Mira. That is a small taste of why games, apps and buildings should be designed for everyone.

*Sources: Government of Odisha, WHO, India Meteorological Department (IMD), National Disaster Management Authority (NDMA), Northern Territory Emergency Service, World Bank.*

---

## 🎮 How to play

1. Open the game in **Chrome or Edge** on a laptop with a webcam.
2. Click **Play with head tracking** and allow the camera. This is the only click you need.
3. **Calibrate** (about 20 seconds): look at the dot, turn left, turn right, open your mouth, then bend your head down. The game learns *your* range of movement and *your* left and right, so small movements are enough.

| Action | Head control | Keyboard |
|---|---|---|
| Steer | Turn or tilt your head left or right | ← → or A / D |
| Go fast | Bend your head down | ↑ |
| Stop | Open your mouth | ↓ or Space |
| Menus | Tilt to jump between buttons, open your mouth to select | Arrow keys + Enter |
| Pause | Look away from the camera | P or Esc |

**The rescue:** drive into the white ring around a stranded person and stay there while the green circle fills. The boat holds 4 people. Bring them to the **green dock** before their distress bars run out, and avoid logs and rocks.

---

## ♿ Accessibility

- **Playable with head movement only**, including every menu and the Settings screen
- **Calibration** to each player's comfortable range, and their own left and right, so a small movement is enough
- **Button-to-button menu cursor**: a head tilt jumps to the next button, so the cursor never drifts onto something by accident
- **Mouth-open to select**, with a lock that needs the mouth to close between choices, so one long open mouth can't click through several screens. A hold-still option is available.
- **One Euro smoothing filter and dead zone** for steady control, including for players with tremors
- **No game over**: if the hull breaks, Arjun tows Mira home and patches the boat
- **Calm mode**: no distress timers and no hull damage
- **Settings** for sensitivity, invert direction, keyboard mode, quality, volume, voices and screen shake, all saved
- **Auto-pause** when your face leaves the camera, and a countdown before resuming
- **Subtitles for every line**, spoken radio messages, large high-contrast UI, and a fixed camera that doesn't turn with your head (less motion sickness)
- **3D sound**: survivors' whistles are panned left and right, so you can find them by ear in the fog
- **Private**: webcam video is processed on your device and never uploaded

---

## ⚡ Intel AI PC mode

On an Intel Core Ultra laptop, Last Light gives a job to each engine in the chip:

| Engine | What it runs |
|---|---|
| **NPU** (Intel AI Boost) | 5 OpenVINO vision models on every webcam frame. Low power, so the graphics stay smooth. |
| **GPU** (Intel Arc) | The 3D storm, water and lighting, plus a small language model that writes Leela's radio lines live and offline |
| **CPU** (Core Ultra) | The game itself: boat physics, survivors and scoring |

**The five vision models** (from the Intel Open Model Zoo):

| Model | What it does in the game |
|---|---|
| `face-detection-retail-0004` | Finds the player's face |
| `head-pose-estimation-adas-0001` | Turning and tilting steer the boat and move between menu buttons |
| `facial-landmarks-35-adas-0002` | Sees the mouth: open means stop or select |
| `gaze-estimation-adas-0002` | **The boat's searchlight follows your eyes** and spots survivors |
| `emotions-recognition-retail-0003` | **A smile calms a frightened survivor** |

Leela's radio uses **OpenVINO GenAI** with **Qwen2.5-1.5B-Instruct (INT4)**. Each model tries the NPU first, then the GPU, then the CPU, so it still works on laptops without an NPU.

**Proof on screen:** an "AI PC check" boot screen that names your real CPU, GPU and NPU; a live HUD with per-device inference rates and latency; the results screen ("14,342 AI inferences on the NPU" in one of our runs); and a benchmark tool.

**To run it:** double-click `intel\run_intel.bat` (it installs everything on the first run), then choose **⚡ Intel AI PC mode** in the game. To compare NPU, GPU and CPU, run `intel\benchmark.bat`.

Full setup, troubleshooting and the demo checklist are in [intel/README_INTEL.md](intel/README_INTEL.md).

---

## 🛠 Tech stack

| Layer | Tools |
|---|---|
| **Game** | JavaScript (ES modules, no build step), **Three.js r160**, HTML and CSS |
| **Graphics** | Procedural terrain carved by rivers, GPU-displaced water with depth colour and shore foam, physical sky, bloom and ACES tone mapping, rain, lightning and fog, soft shadows, automatic quality fallback |
| **Head tracking (any laptop)** | **MediaPipe Face Landmarker** (WebAssembly), One Euro filter, per-player calibration |
| **Head tracking (Intel mode)** | **Python**, **OpenVINO**, OpenCV, 5 Open Model Zoo models, sent to the game over **WebSockets** |
| **Generative AI** | **OpenVINO GenAI** + Qwen2.5-1.5B-Instruct (INT4), on the device, offline |
| **Sound** | **Web Audio API**: every sound and the music is synthesised in code, with no audio files |
| **Voices** | Web Speech API (browser text to speech) |
| **Save data** | localStorage |
| **Delivery** | **GitHub Pages** and Vercel (web), **Electron** (Windows .exe) |

All 3D models are built from code, and all sounds are generated in code.

---

## 🚀 Run it yourself

**In the browser:** open the [live game](https://laxmipotadar-hub.github.io/LastLight/).

**Locally:** browsers only allow the camera on `https://` or `localhost`, so serve the folder:

```bash
git clone https://github.com/laxmipotadar-hub/LastLight.git
cd LastLight
python -m http.server 8000
# open http://localhost:8000
```

**Deploy your own copy:** it is a static site. On Vercel, import the repo with the root folder and the **Other** preset. The included `vercel.json` and `.vercelignore` keep the Python tracker out of the web build.

**Low-end laptop?** Add `?quality=low` to the URL.

---

## 📁 Project structure

```
LastLight/
├── index.html            # screens, HUD and menus
├── css/style.css         # large, high-contrast UI
├── js/
│   ├── main.js           # game flow, gameplay, lessons, hands-free menus, settings
│   ├── world.js          # Three.js scene: water, sky, weather, boat, level builder
│   ├── terrain.js        # river valley, lakes, forests, villages, minimap
│   ├── characters.js     # 3D characters and portraits
│   ├── cinematic.js      # the opening story
│   ├── head.js           # MediaPipe and Intel tracking, filters, calibration
│   ├── intel.js          # AI PC check screen, live silicon HUD, Leela's radio
│   ├── audio.js          # synthesised sound and 3D whistles
│   └── config.js         # chapters, lessons, settings, upgrades, save data
├── intel/                # OpenVINO tracker, model downloader, benchmark, setup scripts
├── desktop/              # Electron wrapper for the Windows app
├── docs/GAME_DESIGN.md   # story, mechanics and accessibility design
├── vercel.json           # static-site settings for Vercel
├── CREDITS.md
└── LICENSE
```

---

## 🗺 What's next

- **Playtests with players** who have limb differences, paralysis or tremors, and changes based on what they tell us
- **More ways to control**: blink and eyebrow modes for players who can't move their head, and single-switch input
- More chapters, more languages, and a real-life safety tip after each chapter, reviewed against official guidance

---

## 👥 Team

- **Laxmi Potadar** ([@laxmipotadar-hub](https://github.com/laxmipotadar-hub))
- **Shristishri Sharma**
- **G Tharun**

## 🙏 Credits

- [three.js](https://threejs.org) (MIT)
- [MediaPipe Tasks Vision](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker) (Apache 2.0)
- [OpenVINO](https://github.com/openvinotoolkit/openvino) and OpenVINO GenAI (Apache 2.0)
- Intel Open Model Zoo models (Apache 2.0)
- [Qwen2.5-1.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct) by the Alibaba Qwen team (Apache 2.0)

Full list in [CREDITS.md](CREDITS.md). Released under the [MIT License](LICENSE).

---

<p align="center"><i>You don't need hands to be a hero.</i></p>
