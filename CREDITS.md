# Credits

| What | Source | License |
| --- | --- | --- |
| 3D engine | [three.js](https://threejs.org) r160, loaded from jsDelivr | MIT |
| Sky and post-processing | three.js addons: Sky, EffectComposer, UnrealBloomPass, OutputPass | MIT |
| Terrain, rivers, waves | Procedurally generated in `js/terrain.js` and `js/world.js` | Original, MIT |
| Fonts | Baloo 2 and Inter from Google Fonts | SIL Open Font License |
| Head tracking | [MediaPipe Tasks Vision](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker) Face Landmarker 0.10.14 | Apache 2.0 |
| 3D models | Built from code primitives in `js/world.js` | Original, MIT |
| Sound effects | Synthesised with the Web Audio API in `js/audio.js` | Original, MIT |
| Voice hints | Browser text-to-speech (Web Speech API) | Built into the browser |
| Intel AI PC mode | [OpenVINO](https://github.com/openvinotoolkit/openvino) runtime and OpenVINO GenAI; Intel Open Model Zoo models face-detection-retail-0004, head-pose-estimation-adas-0001, facial-landmarks-35-adas-0002, gaze-estimation-adas-0002, emotions-recognition-retail-0003 | Apache 2.0 |
| Leela's radio LLM | Qwen2.5-1.5B-Instruct (Alibaba Qwen team), OpenVINO INT4 build from the OpenVINO Hugging Face organization, downloaded on the player's PC | Apache 2.0 |
| Webcam access in Intel mode | OpenCV, websockets (Python) | Apache 2.0 / BSD |
