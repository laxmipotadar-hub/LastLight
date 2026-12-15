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
};

// One entry per chapter. Distress is in seconds (null = no timer).
export const LEVELS = [
  {
    name: "First Waters",
    people: 3, hazards: 12, rockEvery: 4, crates: 4, zMin: -230, zMax: 20, gap: 70,
    distress: null,
    atmo: { sunElevation: 1.2, sunAzimuth: 250, turbidity: 8, rayleigh: 3, exposure: 0.34, sunIntensity: 1.7, sunColor: 0xff9a5c, hemi: 0.5,
      fogColor: 0x4d4a5e, fogDensity: 0.0026, waterColor: 0x0a2238, rain: 0, storm: false, showSky: true, searchlight: 1, bloom: 0.45, waves: 0.8, stars: 0.55 },
    whistles: false,
    story: [
      "The cyclone hit Sagarpur at night.",
      "Appa took his boat out to help the fishermen caught at sea. He never came back.",
      "Mira lost her hands when the house fell. The rescue teams are overwhelmed.",
      "Arjun: “With what hands?”   Mira: “Build me something that doesn't need them.”",
      "Chapter 1: First Waters. Evening falls over the flooded valley. Learn to steer up the river.",
    ],
    intro: "Turn your head to steer, Mira. Drive into the white ring and stay there to bring someone aboard.",
  },
  {
    name: "The Debris Field",
    people: 8, hazards: 70, rockEvery: 4, crates: 10, zMin: -620, zMax: 20, gap: 115,
    distress: [210, 330],
    atmo: { sunElevation: -1.5, sunAzimuth: 240, turbidity: 14, rayleigh: 2.5, exposure: 0.4, sunIntensity: 0.45, sunColor: 0x8aa0c8, hemi: 0.4,
      fogColor: 0x262c36, fogDensity: 0.0038, waterColor: 0x071a2a, rain: 1, storm: true, showSky: true, searchlight: 1, bloom: 0.5, waves: 1.5, stars: 0 },
    whistles: false,
    story: [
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
    atmo: { sunElevation: 65, sunAzimuth: 150, turbidity: 10, rayleigh: 1, exposure: 0.45, sunIntensity: 0.15, sunColor: 0x9fb0c8, hemi: 0.65,
      fogColor: 0x3a434c, fogDensity: 0.02, waterColor: 0x0f2230, rain: 0.2, storm: false, showSky: false, searchlight: 2, bloom: 0.55, waves: 0.6, stars: 0 },
    whistles: true,
    story: [
      "Near the reef, a thick fog rolls in.",
      "You can barely see the bow of your own boat.",
      "Chapter 3: Fog Bank. Listen for whistles. Use headphones: sound tells you which way to turn.",
    ],
    intro: "I can't see anything in this fog. Listen for the whistles, Mira, and follow the dots on your map.",
  },
];

export const UPGRADES = {
  engine: { name: "Engine", values: [13, 15, 17.5], costs: [60, 120], unit: " m/s", note: "Faster cruise speed" },
  hull:   { name: "Hull",   values: [100, 130, 160], costs: [50, 100], unit: " HP", note: "Takes more hits" },
  seats:  { name: "Seats",  values: [4, 6],          costs: [80],      unit: " seats", note: "Fewer trips to shore" },
};

const KEY = "lastlight-save-v1";
const fresh = () => ({ coins: 0, up: { engine: 0, hull: 0, seats: 0 }, stars: [0, 0, 0], unlocked: 1, rescued: 0 });

export const save = (() => {
  try { return Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY) || "{}")); }
  catch (e) { return fresh(); }
})();

export function storeSave() {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* storage blocked: keep playing */ }
}

export function upValue(part) { return UPGRADES[part].values[save.up[part]]; }
