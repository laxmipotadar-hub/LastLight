// Game settings, chapter data, upgrades and save data.

export const settings = {
  sens: 1.0,       // head sensitivity multiplier
  dead: 0.14,      // dead zone (fraction of calibrated range)
  invert: false,   // invert steering
  calm: false,     // Calm mode: no distress timers, no hull damage
  dwell: 1.2,      // seconds to hold gaze on a button
  board: 1.5,      // seconds the boat must stay in a person's ring
  useHead: false,  // head tracking active (false = keyboard / mouse)
  shake: true,     // camera shake on hits
  volume: 0.9,     // master volume
  voices: true,    // spoken dialogue (browser text-to-speech)
  intelHud: "full",// Intel panel: full / compact / off
  selectBy: "mouth", // menus: "mouth" = open your mouth to select, "hold" = hold still on a button
};
// Settings are remembered on this device.
const SET_KEY = "lastlight-settings-v1", SAVED = ["sens", "dead", "invert", "calm", "dwell", "shake", "volume", "voices", "intelHud", "selectBy"];
export const SETTING_DEFAULTS = Object.fromEntries(SAVED.map((k) => [k, settings[k]]));
try { const s = JSON.parse(localStorage.getItem(SET_KEY) || "{}"); for (const k of SAVED) if (k in s) settings[k] = s[k]; } catch (e) { /* first run */ }
export function storeSettings(extra = {}) {
  try { localStorage.setItem(SET_KEY, JSON.stringify({ ...Object.fromEntries(SAVED.map((k) => [k, settings[k]])), ...extra })); } catch (e) { /* private mode */ }
}
export function loadedExtra(key) { try { return JSON.parse(localStorage.getItem(SET_KEY) || "{}")[key]; } catch (e) { return undefined; } }

// One entry per chapter. Distress is in seconds (null = no timer).
export const LEVELS = [
  {
    name: "First Waters",
    people: 3, hazards: 12, rockEvery: 4, crates: 4, zMin: -230, zMax: 20, gap: 70,
    distress: null,
    atmo: { sunElevation: 1.2, sunAzimuth: 250, turbidity: 8, rayleigh: 3, exposure: 0.44, sunIntensity: 1.9, sunColor: 0xffa66b, hemi: 0.9,
      fogColor: 0x5f5d72, fogDensity: 0.0026, waterColor: 0x12324a, shallowColor: 0x2f8c8a, rain: 0.65, storm: false, thunder: [28, 55], showSky: true, searchlight: 1, bloom: 0.45, waves: 0.8, stars: 0.55 },
    whistles: false,
    story: [
      "Weather alert: ORANGE, be prepared. A cyclone is coming, and it will push the sea inland.",
      "Chapter 1: First Waters. Arjun's rig is ready, and the river is waiting.",
      "Turn or tilt your head to steer. Bend down to go fast. Open your mouth to stop.",
    ],
    intro: "Turn or tilt your head to steer, Mira. Bend down to go fast, open your mouth to stop. Stay in the white ring to bring someone aboard.",
  },
  {
    name: "The Debris Field",
    people: 8, hazards: 70, rockEvery: 4, crates: 10, zMin: -620, zMax: 20, gap: 115,
    distress: [210, 330],
    atmo: { sunElevation: -1.5, sunAzimuth: 240, turbidity: 14, rayleigh: 2.5, exposure: 0.5, sunIntensity: 0.75, sunColor: 0x9fb4dc, hemi: 0.8,
      fogColor: 0x46505f, fogDensity: 0.0032, waterColor: 0x0d2838, shallowColor: 0x22636a, rain: 1, storm: true, thunder: [14, 30], showSky: true, searchlight: 1, bloom: 0.5, waves: 1.5, stars: 0 },
    whistles: false,
    story: [
      "Weather alert: RED, take action. The cyclone is here.",
      "Appa's last radio call came from the flooded village.",
      "The water is full of logs and broken roofs.",
      "Chapter 2: The Debris Field. Eight people are stranded across the valley. Drop them at the shore camp or the floating aid raft.",
    ],
    intro: "Mira, eight people are stranded up the rivers. The aid raft on the central lake also takes survivors. Watch the distress bars.",
  },
  {
    name: "Fog Bank",
    people: 8, hazards: 50, rockEvery: 2, crates: 8, zMin: -620, zMax: 0, gap: 115,
    distress: [230, 360],
    atmo: { sunElevation: 65, sunAzimuth: 150, turbidity: 10, rayleigh: 1, exposure: 0.52, sunIntensity: 0.4, sunColor: 0xb4c2d6, hemi: 0.95,
      fogColor: 0x6a7682, fogDensity: 0.017, waterColor: 0x1a3442, shallowColor: 0x3b7276, rain: 0.45, storm: false, thunder: [35, 65], showSky: false, searchlight: 2, bloom: 0.55, waves: 0.6, stars: 0 },
    whistles: true,
    story: [
      "The storm has passed, but the radio is full of rumours. Trust only official news.",
      "Near the reef, a thick fog rolls in.",
      "You can barely see the bow of your own boat.",
      "Chapter 3: Fog Bank. Listen for whistles. Use headphones: sound tells you which way to turn.",
    ],
    intro: "I can't see anything in this fog. Listen for the whistles, Mira, and follow the dots on your map.",
  },
  {
    name: "The Last Light",
    people: 1, hazards: 45, rockEvery: 3, crates: 6, zMin: -620, zMax: 20, gap: 115,
    distress: null, appa: [-255, -385],
    atmo: { sunElevation: -5, sunAzimuth: 250, turbidity: 6, rayleigh: 1.5, exposure: 0.4, sunIntensity: 0.35, sunColor: 0x8fa6d6, hemi: 0.75,
      fogColor: 0x26304a, fogDensity: 0.0018, waterColor: 0x0b2136, shallowColor: 0x1d5560, rain: 0.08, storm: false, thunder: null, showSky: true, searchlight: 1, bloom: 0.7, waves: 0.5, stars: 1 },
    whistles: false,
    story: [
      "The storm is over. Everyone in Sagarpur is safe, except one.",
      "Appa went out to save the fishermen, and he never came back.",
      "It is night now. Somewhere far up the valley, a tiny light is blinking.",
      "Chapter 4: The Last Light. Find Appa.",
    ],
    intro: "Mira, a fisherman saw a blinking light far up the valley. I've marked it on your map with a yellow A. Go find your father!",
  },
];

export const UPGRADES = {
  engine: { name: "Engine", values: [13, 15, 17.5], costs: [60, 120], unit: " m/s", note: "Faster cruise speed" },
  hull:   { name: "Hull",   values: [100, 130, 160], costs: [50, 100], unit: " HP", note: "Takes more hits" },
  seats:  { name: "Seats",  values: [4, 6],          costs: [80],      unit: " seats", note: "Fewer trips to shore" },
};

const KEY = "lastlight-save-v1";
const fresh = () => ({ coins: 0, up: { engine: 0, hull: 0, seats: 0 }, stars: [0, 0, 0, 0], unlocked: 1, rescued: 0 });

export const save = (() => {
  try { const s = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY) || "{}")); while (s.stars.length < 4) s.stars.push(0); return s; }
  catch (e) { return fresh(); }
})();

export function storeSave() {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* storage blocked: keep playing */ }
}

export function upValue(part) { return UPGRADES[part].values[save.up[part]]; }

// What each chapter teaches about cyclones and floods. Every fact names its source.

// What each chapter's gameplay just showed, and the real rule behind it. Every rule names its source.
export const LESSONS = [
  { title: "Storm surge: the coast floods first",
    rule: "In a cyclone the sea is pushed inland, called a storm surge. Low ground near the coast floods first, so it must be evacuated first. Before warning systems, drowning in storm surges caused about 90% of cyclone deaths.",
    src: "Odisha Review, Government of Odisha" },
  { title: "The eye of the storm is a trap",
    rule: "The calm in the middle of a cyclone is called the eye. The wind comes back from the opposite direction, so never leave shelter during the calm. Wait until officials say it is safe.",
    src: "Northern Territory Emergency Service; India Meteorological Department" },
  { title: "Trust official information, not rumours",
    rule: "In a disaster, rumours spread fast and send help to the wrong place. Follow official sources: radio, TV, the India Meteorological Department (IMD) and the National Disaster Management Authority (NDMA).",
    src: "NDMA" },
  { title: "Stranded? Stay put and signal",
    rule: "If you are stranded in a flood, stay where you are, on a roof, high ground or your boat, and signal for help. Don't try to swim or wade through floodwater: even shallow, moving water can knock you over.",
    src: "WHO; National Geographic" },
];
export const FINALE = "This really happened. Odisha, 1999: a super cyclone killed more than 10,000 people; warnings came about 2 days ahead. Odisha, 2013: Cyclone Phailin was almost as strong, but warnings came 4 days ahead, close to 1 million people were moved to safety, and fewer than 100 died. Warnings, shelters and leaving early save lives. (World Bank; Middle East Institute)";
