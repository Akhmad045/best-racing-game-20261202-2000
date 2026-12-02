[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Akhmad045/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Akhmad045/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

# Ember Isles Grand Prix — Ashfall Circuit

A top-down arcade racer for the [make.fun "Make the best racing game" bounty](https://make.fun/bounty/best-racing-game-20261202-2000).

Three laps round a volcano-island circuit at dusk. Six cars on the grid, you start last. The Ashfall Circuit has a long start straight, a tight hairpin, S-curves across the top and a fast sweeper home — corners reward braking early, and the three cars play differently: the Ember Falcon is fastest flat-out but its tail steps out, the Coral Dart launches hardest out of every corner, and the Basalt Bull grips the racing line where the others slide. Five AI rivals rubber-band so the field stays close for the whole race. Drift through the hairpin and you leave skid marks and tyre smoke; finish, and the results table shows the full standings with times.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static server, e.g. `node serve.ts`). No network, no build step, no libraries — vanilla JavaScript on canvas, with procedural WebAudio sounds.

| Action | How | What it does |
| --- | --- | --- |
| Steer | Arrow keys / WASD | Turn (sharper at low speed, duller flat-out) |
| Accelerate | Up / W | Throttle |
| Brake | Down / S / Space | Brake hard |
| Choose a car | Click a car card | Falcon, Dart or Bull — genuinely different handling |
| Start / restart | Enter or the START RACE button | Countdown lights, then go |
| Pause | P | Pause the race |
| Mute | M | Silence the engine and effects |

## The rules

- **The race:** 3 laps of the Ashfall Circuit, 6 cars. You start 6th on the grid; the climb through the field is the race.
- **Corners:** every corner has a braking zone marked by red chevrons on the asphalt. Brake early and you carry speed through; stay on the power and you slide wide into the ash, where the car bogs down.
- **Drift:** steering hard at speed slides the tail — skid marks, tyre smoke, and a DRIFT! callout. A loose car holds the slide longer.
- **The field:** rivals follow the racing line with their own offsets and brake for the corners ahead; rubber-banding keeps them close, so a mistake costs places and a clean lap gains them.
- **The finish:** cross the line after lap 3 and the results screen shows all six times, your best lap and how far you drifted. Best lap is kept in localStorage.
- **The track:** a closed Catmull-Rom loop with a recognisable shape — start straight, hairpin, S-curves, sweeper — with a volcano in the infield you steer by and a minimap that shows the whole circuit and every car.

## The code

One job per file, named for what it does, under `game/src/`: `config` (tuning, palette, car roster, track points), `random` (seeded RNG + helpers), `track` (Catmull-Rom loop, sampling, progress, corner speeds), `physics` (car step: throttle/brake/steer, grip vs drift, off-track drag, collisions, laps), `ai` (rival driving + rubber-banding), `race` (grid, countdown, positions, timing, results), `render` (canvas: island, track, cars, smoke, HUD, menus, minimap), `audio` (procedural WebAudio: engine, skid, beeps, fanfare), `input` (keyboard + mouse), `shots` (staged screenshot scenes), `main` (boot + loop). The four screenshots are real renders of the game's own code (`?shot=start|play|hairpin|end&seed=1`), taken with Playwright's bundled Chromium.

Referral: `4g7knchf`
