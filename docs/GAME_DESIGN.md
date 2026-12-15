# Last Light: Mira's Rescue - Game Design

## Pitch
Mira lost her hands in a cyclone. Now she steers a rescue boat with nothing but her head, and so does the player.

## Design pillars
1. **Hands-free from start to finish.** After the browser's one camera-permission click, every screen works with head movement alone.
2. **Small movements, big results.** Calibration scales input to each player's comfortable range.
3. **Every rescue matters.** People sit visibly in the boat, wave on the shore, and the relief camp grows.
4. **Mira is capable, not pitied.** She is the hero because of what she does.

## Story
Sagarpur, a fishing village on India's east coast, the morning after a cyclone. Appa (Mira's father) went out to help fishermen and never returned. Mira, injured, convinces her friend Arjun to build a head-controlled steering rig. Captain Leela, a coast-guard volunteer, guides her by radio; Paati runs the relief camp on the shore.

## Core loop
Steer through hazards to reach stranded people before their distress meter runs out, fill your seats, bring them to the dock, go back for more.

| Mechanic | Rule |
| --- | --- |
| Movement | Boat moves forward automatically; head turn steers; boat slows near people and the dock |
| Pickup | Stay inside a person's ring for 1.5 s |
| Seats | 4 (upgradable to 6) |
| Distress | 85-170 s per person (off in Chapter 1 and in Calm mode); if it empties, a helicopter rescues them and you lose that rescue's coins and the 2-star bonus |
| Hull | Logs -10, rocks -20; at 0 Arjun tows you to the dock (+30 s penalty), passengers kept |
| Stars | 1 = finish; 2 = no helicopter rescues; 3 = also hull above 50% and no tows |
| Coins | 10 per person, 5 per supply crate, 25 per star |

## Chapters
1. **First Waters** - tutorial harbour, 3 people, no timers.
2. **The Debris Field** - 8 people, logs and roofs, multiple shore runs.
3. **Fog Bank** - 8 people in fog with 15 m visibility; positional whistles guide the player by sound.

## Garage
| Part | Levels | Cost |
| --- | --- | --- |
| Engine | 10 / 11.5 / 13 m/s | 60, 120 |
| Hull | 100 / 130 / 160 HP | 50, 100 |
| Seats | 4 / 6 | 80 |

## Accessibility
- Head tracking via webcam (MediaPipe, on-device), calibrated per player
- One Euro filter, dead zone, squared response curve, adjustable sensitivity, invert
- Dwell-to-select menus with magnetic snapping
- Auto-pause when the face is lost; hands-free pause menu; 3-second resume countdown
- Calm mode (no timers, no damage); no game over
- Fixed third-person camera (no motion sickness)
- Large high-contrast UI, subtitles for all dialogue, spoken radio hints
- Fog chapter designed to be playable by sound
