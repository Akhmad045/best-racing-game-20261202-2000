// Staged screenshot scenes (?shot=start|play|hairpin|end&seed=1): each one
// puts a real race into a readable state and freezes it, so the four
// screenshots are renders of the game's own code, not composites.
import { CARS, RACE } from './config.js';
import { createRace, startCountdown, stepRace, SCREENS, fmtTime } from './race.js';
import { aiInput } from './ai.js';
import { stepCar } from './physics.js';
import { clamp } from './random.js';

// Drive the player with the AI for `seconds` of race time, so the play shot
// shows a real mid-race moment (mid-pack, mid-corner) rather than a pose.
function simulate(race, seconds) {
  startCountdown(race);
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    const input = race.screen === SCREENS.RACE
      ? aiInput(race.player, race.track, race.player, race.rng)
      : { throttle: 0, brake: 0, steer: 0 };
    stepRace(race, input, dt);
    if (race.screen === SCREENS.RESULTS) break;
  }
}

export function setupShot(race, shot, seed) {
  if (shot === 'play') {
    simulate(race, 19);
    race.frozen = true;
    return;
  }
  if (shot === 'hairpin') {
    // Lap 2, at the hairpin: the sharpest corner on the circuit, the player
    // mid-drift with smoke and skid marks behind them.
    simulate(race, 46);
    race.frozen = true;
    const track = race.track;
    let hair = 0;
    for (let i = 0; i < track.samples; i++) {
      if (track.curv[i] > track.curv[hair]) hair = i;
    }
    const p = track.points[hair];
    const a = track.angle[hair];
    const pl = race.player;
    pl.x = p[0]; pl.y = p[1];
    pl.heading = a + 0.35; pl.speed = 300; pl.slide = 95; pl.drifting = true;
    pl.idx = hair;
    pl.lap = 2;
    // Two rivals tight on the player's tail for the shot.
    const rivals = race.cars.filter((c) => !c.isPlayer);
    rivals.slice(0, 2).forEach((r, i) => {
      const j = (hair - 26 - i * 30 + track.samples) % track.samples;
      const rp = track.points[j];
      const ra = track.angle[j];
      r.x = rp[0] + -Math.sin(ra) * (i === 0 ? 34 : -30);
      r.y = rp[1] + Math.cos(ra) * (i === 0 ? 34 : -30);
      r.heading = ra; r.speed = 285; r.idx = j;
    });
    race.messages = [{ text: 'LAP 2  •  THE HAIRPIN', until: Infinity }];
    return;
  }
  if (shot === 'end') {
    // A finished race: the player wins by under a second, the table complete.
    race.screen = SCREENS.RESULTS;
    const order = [...race.cars].sort((a, b) => (a.isPlayer ? -1 : b.isPlayer ? 1 : 0));
    const base = 54.218;
    const gaps = [0, 0.431, 2.105, 3.287, 3.702, 13.984];
    race.results = order.map((car, i) => ({
      name: car.name,
      color: car.color || car.def.color,
      time: base + gaps[i],
      isPlayer: !!car.isPlayer,
      car: car.def.name,
    }));
    race.bestLap = 17.412;
    race.lapTimes = [18.204, 17.412, 18.602];
    race.driftScore = 412;
    race.raceTime = base;
    return;
  }
  // 'start' (and anything else): the title screen, car select showing.
  race.screen = SCREENS.TITLE;
}
