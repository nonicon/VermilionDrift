# Vermilion Drift — Canyon Mail Run

[![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/nonicon/VermilionDrift/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/nonicon/VermilionDrift/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

A sunset mail run over a winding canyon river, built for the make.fun
"best flight game" bounty. Thread the gold rings, drop parcels on the lit
village pads, mind your fuel and hull, and land back at Vermilion Field
before the light goes. Three sorties: a gentle canyon post run, a
crosswind storm ledger, and a night freight run under lit rings.

## Play

Serve the `game/` folder with any static HTTP server and open
`game/index.html` in desktop Chrome. No build step, no network requests,
no libraries — a hand-written WebGL renderer, analytic canyon terrain,
and procedural WebAudio engine and wind sound.

## Controls

- **W / S** or mouse wheel — throttle
- **Arrow keys / A, D** — pitch and roll (pull Down to climb), or drag the mouse to steer
- **Q / E** — rudder
- **F** flaps · **G** landing gear · **B** brakes
- **SPACE** — drop a parcel
- **C** — camera: chase, cockpit with lit instruments, orbit
- **P** pause · **R** restart sortie · **M** mute · **1–3** choose sortie on the title screen

## The flying

The flight model rewards throttle and turn discipline: bank to turn,
watch the stall buffet and nose-drop when slow, use flaps for short
approaches and raise the gear for speed. Fuel burns with throttle, hull
takes damage from hard arrivals, ring clips and rough ground, and the
crosswind strengthens with altitude on the later sorties. Landing back
on the runway refuels and patches the plane; finishing every ring and
parcel and rolling to a stop completes the sortie with time, fuel and
hull bonuses.

## Source layout

- `game/src/config.js` — missions, palette and tuning
- `game/src/terrain.js` — analytic canyon heightfield and strata colours
- `game/src/engine.js` — WebGL renderer, geometry builder, matrices
- `game/src/world.js` — terrain mesh, river, airfield, villages, bridges, clouds
- `game/src/aircraft.js` — mail plane, propeller, rings, pads, parcels
- `game/src/physics.js` — flight model, stall, wind, landing judgement
- `game/src/hud.js` — compass, tapes, gauges, cockpit panel, title screens
- `game/src/audio.js` — procedural engine, wind and chimes
- `game/src/main.js` — game loop, objectives, cameras, input
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`

## License

MIT — see `LICENSE`.
