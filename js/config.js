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
    people: 3, hazards: 6, rockEvery: 6, crates: 3,
    distress: null,
    atmo: { sunElevation: 9, sunAzimuth: 200, turbidity: 3.5, rayleigh: 1.4, exposure: 0.36, sunIntensity: 2.8, hemi: 0.8,
      fogColor: 0x9fb3c0, fogDensity: 0.0028, waterColor: 0x0a4560, rain: 0, storm: false, showSky: true, searchlight: false, bloom: 0.3 },
    whistles: false,
    story: [
      "The cyclone hit Sagarpur at night.",
      "Appa took his boat out to help the fishermen caught at sea. He never came back.",
      "Mira lost her hands when the house fell. The rescue teams are overwhelmed.",
      "Arjun: “With what hands?”   Mira: “Build me something that doesn't need them.”",
      "Chapter 1: First Waters. Arjun's rig is ready. Learn to steer in the calm harbour.",
    ],
    intro: "Turn your head to steer, Mira. Drive into the white ring and stay there to bring someone aboard.",
  },
  {
    name: "The Debris Field",
    people: 8, hazards: 24, rockEvery: 5, crates: 6,
    distress: [85, 150],
    atmo: { sunElevation: 3, sunAzimuth: 70, turbidity: 16, rayleigh: 3, exposure: 0.3, sunIntensity: 1.0, hemi: 0.65,
      fogColor: 0x5c6872, fogDensity: 0.005, waterColor: 0x08303f, rain: 1, storm: true, showSky: true, searchlight: false, bloom: 0.35 },
    whistles: false,
    story: [
      "Appa's last radio call came from the flooded village.",
      "The water is full of logs and broken roofs.",
      "Chapter 2: The Debris Field. Eight people are stranded. Your boat holds four seats, so plan your trips.",
    ],
    intro: "Mira, eight people are stranded in the flooded village. Watch their distress bars and avoid the logs.",
  },
  {
    name: "Fog Bank",
    people: 8, hazards: 20, rockEvery: 2, crates: 4,
    distress: [100, 170],
    atmo: { sunElevation: 12, sunAzimuth: 150, turbidity: 10, rayleigh: 1, exposure: 0.5, sunIntensity: 0.6, hemi: 1.0,
      fogColor: 0x8d9aa3, fogDensity: 0.028, waterColor: 0x23424e, rain: 0.25, storm: false, showSky: false, searchlight: true, bloom: 0.6 },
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
  engine: { name: "Engine", values: [10, 11.5, 13], costs: [60, 120], unit: " m/s", note: "Faster cruise speed" },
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
