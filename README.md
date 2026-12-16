# Last Light: Mira's Rescue

**After the cyclone, Mira steers her rescue boat with nothing but her head. So do you.**

A 3D rescue game that you can play **without hands**: a webcam tracks your head movement, and that is the only controller you need. Built for **Game for Good 2026, Track 1 (PS02: AccessQuest, Gaming Without Barriers)**.

▶ **Play in your browser:** https://laxmipotadar-hub.github.io/LastLight/

## The story

A cyclone hits the fishing village of Sagarpur. Mira's father, Appa, takes his boat out to help stranded fishermen and doesn't come back. Mira loses her hands when her house collapses, and the rescue teams are overwhelmed. Her friend Arjun builds her a head-controlled steering rig, and Mira sets out to bring her neighbours home.

## Features

- **Opening cinematic** (about 2 minutes, skippable, played in the game engine): the village at dusk, Mira's goodbye to her father on the pier, the cyclone, Appa leaving to rescue fishermen, the flood, Mira's house collapsing, her plea at the relief camp, Arjun building the head-controlled boat, Captain Leela on the radio, and the launch. 3D characters with faces, blinking eyes and talking mouths, illustrated portraits beside every line, subtitles, and voiced dialogue (browser text-to-speech). Replay it any time from the main menu.

- **A big river valley**: about 1 km of terraced mountains, pine forests and villages with lit windows, cut by winding rivers and lakes you navigate by boat
- **3 chapters at dusk and night**: First Waters (tutorial), The Debris Field (storm, rain, lightning), and Fog Bank (navigate by sound)
- **Real waves** that the boat, survivors and debris ride, with foam on the crests
- **Two drop-off points**: the shore camp and a floating aid raft on the central lake
- **Steering assist** that gently keeps the boat off the river banks, so imprecise head movement never gets you stuck
- **Rescue loop**: pick up stranded people, manage 4 seats, ferry them to the dock before their distress bars run out
- **Hazards**: floating logs and rocks damage your hull; if it breaks, Arjun tows you home
- **Arjun's Garage**: spend rescue coins on Engine, Hull and Seats upgrades that change how the boat plays and how it looks
- **Stars, coins and progress** saved in the browser; the relief camp on the shore grows as you rescue more people
- **Story** told through chapter intros, radio hints from Captain Leela and lines from rescued villagers

## 🎓 What players learn, by playing

Each chapter turns one real cyclone-safety rule into gameplay. After the chapter, a short screen says what just happened to the player and names the real rule and its source.

- **Chapter 1, storm surge:** floodwater climbs the walls of the houses, and the homes nearest the coast go under first. Players who rescue those first save everyone.
- **Chapter 2, the eye of the storm:** the storm suddenly goes calm and two villagers climb down off their roofs. Then the wind returns from the opposite side, pushes the boat, and those villagers are suddenly in danger.
- **Chapter 3, rumours:** two calls arrive, an official report (!) and an unknown caller (?). The rumour leads to nobody and costs time; the official report leads to a real survivor.
- **Chapter 4, The Last Light:** Mira crosses the dark valley to Appa, marked on the map because someone saw his flashing torch. He stayed with his boat and signalled, and that is how he was found.
- **Ending:** Odisha 1999 vs Cyclone Phailin 2013: early warning and evacuation cut deaths from over 10,000 to fewer than 100.

Sources: Government of Odisha, WHO, IMD, NDMA, Northern Territory Emergency Service, World Bank.

## ⚡ Intel AI PC mode (OpenVINO on the NPU, Arc GPU, Core Ultra CPU)

On an Intel Core Ultra laptop, Last Light uses all three engines of the chip:
- **NPU (Intel AI Boost)** runs five Intel vision models on every webcam frame:
  - head pose to steer
  - landmarks for the mouth brake
  - **eye gaze to aim the searchlight and spot survivors**
  - **emotion so a smile calms a frightened survivor**
- The NPU also runs a small LLM through **OpenVINO GenAI** that writes Leela's radio lines live.
- **Intel Arc GPU** renders the 3D storm.
- **CPU** runs the game.

An "AI PC check" screen, a live silicon HUD, the results screen and `intel\benchmark.bat` show the real devices and numbers.

Double-click `intel\run_intel.bat`, then choose **⚡ Intel AI PC mode**. Setup, proof checklist and demo script: [intel/README_INTEL.md](intel/README_INTEL.md)

## How to play

1. Open the game link in Chrome or Edge on a laptop with a webcam.
2. Click **Play with head tracking** and allow the camera. This is the only click; browsers require it.
3. **Calibrate** (about 20 seconds): look at the dot, turn or tilt left, then right, then open your mouth (brake) and bend your head down (full speed). The last two steps skip themselves if a player can't do them.
4. **Steer by turning or tilting your head** left or right. **Bend your head down to go fast, open your mouth to stop.** Otherwise the boat cruises forward on its own.
5. Drive into the white ring around a stranded person and stay there while the green circle fills to bring them aboard.
6. The boat holds **4 people**. Bring them to the **green dock** on the shore.
7. Rescue everyone before their distress bars run out. Avoid logs and rocks, which damage your hull.

**Menus are hands-free:** a head-controlled cursor snaps to the nearest button; hold your gaze on a button to select it.

**Keyboard mode:** ← → or A / D to steer, ↑ for full speed, ↓ or Space to stop, P to pause, Enter to select.

## Accessibility features

- **Fully playable with head movement only** after the one camera-permission click
- **Calibration to each player's own comfortable range**: small movements are enough
- **One Euro smoothing filter and dead zone** for steady control, including for players with tremors
- **Dwell-to-select menus** with snapping, so no precise aiming is needed
- **Auto-pause when your face leaves the camera**, then a hands-free pause menu and a 3-second resume countdown
- **Calm mode**: no distress timers and no hull damage
- **Adjustable sensitivity** and **invert steering** in the pause menu
- **No game over**: if the hull breaks, Arjun tows you back and you keep your passengers
- **Large, high-contrast UI**, subtitles for every line, and spoken radio hints (text to speech)
- **Fixed third-person camera** that does not turn with your head, which avoids motion sickness
- **Privacy**: head tracking runs entirely on your device; no video is recorded or uploaded

## Tech

- **Three.js** for the 3D world, with high-end real-time graphics:
  - **procedural terrain**: a heightmap built from layered noise, carved by a river network, terraced like voxel mountains and coloured by height and slope
  - **GPU-displaced water waves** (custom shader on a physically based material): depth-based colour (turquoise shallows, deep blue channels) read from a terrain depth texture, animated foam lines along every shore, foamy wave crests, and two scrolling ripple layers
  - a **physically based sky** with a sun position per chapter, used as an environment map for reflections
  - **post-processing**: bloom for beacons, lanterns and fires, ACES filmic tone mapping, a vignette and a red damage flash
  - **weather**: rain in every chapter, rare lightning strikes with a visible bolt and thunder that arrives after a delay based on distance, and dense fog with a boat searchlight in Fog Bank
  - **storm damage** along the riverbanks: snapped and uprooted trees, wrecked and leaning houses, collapsed roofs and rubble (about 150 wrecks merged into a single mesh for speed)
  - **particles**: foam wake, bow spray and rescue splashes
  - a detailed boat (curved hull, glass windshield, railings, outboard motor), a flooded village, a lighthouse with a sweeping beam, and a relief camp with campfires
  - **soft shadows** and an **automatic quality fallback** to a lighter renderer on slow laptops (or add `?quality=low` to the URL)
- **MediaPipe Face Landmarker** (in the browser, via WebAssembly) for real-time head tracking from face landmarks
- **Web Audio API** for all sound, synthesised in code with no audio files: engine that revs with speed, river ambience and swell, rain and wind, thunder, waves slapping the hull, splashes, crashes, bank scrapes, spatial calls for help from survivors (panned left/right so players can find them by ear), boost and brake cues, menu dwell ticks, and soft generative background music (toggle in the pause menu)
- Plain ES modules with no build step and no install, hosted free on **GitHub Pages**

## Project structure

```
LastLight/
├── index.html          # screens, HUD and menu markup
├── css/style.css       # large, high-contrast UI styles
├── js/
│   ├── main.js         # game flow, gameplay loop, HUD, hands-free menus, calibration
│   ├── world.js        # Three.js scene: water, sky, effects, shore camp, Mira's boat, level builder
│   ├── characters.js   # 3D characters with faces, poses and talking, plus SVG portraits
│   ├── cinematic.js    # the opening story: shots, cameras, captions, dialogue, voices
│   ├── terrain.js      # river-valley heightmap, rivers and lakes, forest, villages, minimap image
│   ├── head.js         # webcam head tracking (MediaPipe) + One Euro filter + calibration maths
│   ├── audio.js        # synthesised sound effects and positional fog whistles
│   └── config.js       # settings, chapter data, garage upgrades, save data
├── intel/              # Intel AI PC mode: OpenVINO NPU head tracker, model downloader, benchmark
├── docs/GAME_DESIGN.md # story, mechanics and accessibility design
├── CREDITS.md
└── LICENSE
```

## Run locally

Browsers only allow the camera on `https://` or `localhost`, so use a local server:

```
python -m http.server 8000
```

Then open http://localhost:8000.

## Roadmap

- Chapters 4 to 6 (Appa's map trail, the lighthouse reunion, the night finale)
- Character customisation and more boats
- A native Unity version with an Intel OpenVINO head-pose backend
- Single-switch input, one-side steering mode, and a gentle neck warm-up mode reviewed by a physiotherapist

## Team

- Laxmi Potadar ([@laxmipotadar-hub](https://github.com/laxmipotadar-hub))
- Shristishri Sharma
- G Tharun

## Credits

- 3D engine: [three.js](https://threejs.org) (MIT)
- Head tracking: [MediaPipe Tasks Vision](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker) (Apache 2.0)
- OpenVINO 
- All 3D models are built from code primitives; all sounds are synthesised in code.
