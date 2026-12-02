// Race state: the grid, the countdown, laps, positions, timing and the
// results. The race owns the cars and the clock; rendering and input read
// it, physics and AI step it.
import { CARS, RIVALS, RACE } from './config.js';
import { mulberry32 } from './random.js';
import { buildTrack, progressAt } from './track.js';
import { makeCar, stepCar, separateCars, updateLap } from './physics.js';
import { aiInput, updateRubberBand } from './ai.js';
import { TRACK_POINTS, TRACK_SAMPLES, TRACK_HALF_WIDTH } from './config.js';

export const SCREENS = { TITLE: 'title', COUNTDOWN: 'countdown', RACE: 'race', RESULTS: 'results' };

export function createRace(seed, carId) {
  const rng = mulberry32(seed);
  const track = buildTrack(TRACK_POINTS, TRACK_SAMPLES, TRACK_HALF_WIDTH);
  const carDef = CARS.find((c) => c.id === carId) || CARS[0];
  // The grid: two columns just behind the start/finish line, player last —
  // the climb through the field is the race.
  const order = [...RIVALS];
  const cars = [];
  const gridSpots = [];
  for (let r = 0; r < 3; r++) {
    gridSpots.push({ back: 55 + r * 52, lat: -36 });
    gridSpots.push({ back: 55 + r * 52, lat: 36 });
  }
  // Rivals take the front five spots; the player starts 6th.
  const spots = [gridSpots[0], gridSpots[1], gridSpots[2], gridSpots[3], gridSpots[4], gridSpots[5]];
  order.forEach((rival, i) => {
    cars.push(makeRival(rival, track, spots[i], rng));
  });
  const playerSpot = spots[5];
  const player = makePlayer(carDef, track, playerSpot);
  cars.push(player);

  return {
    seed, rng, track, cars, player,
    screen: SCREENS.TITLE, carDef,
    countdown: 0, countdownLight: 0, raceTime: 0, raceClock: 0,
    bestLap: null, lastLap: null, lapStart: 0,
    lapTimes: [], results: null, resultsShownAt: 0,
    messages: [], // {text, until} floating notices ("BEST LAP!", "FINAL LAP")
    driftScore: 0, // metres drifted, shown on the results screen
    finishedCount: 0,
  };
}

function placeOnGrid(track, spot) {
  // Sample 0 is the start line; spots sit behind it (progress near length).
  const back = spot.back;
  const dist = track.length - back;
  const i = Math.round((dist / track.length) * track.samples) % track.samples;
  const p = track.points[i];
  const a = track.angle[i];
  return {
    x: p[0] + -Math.sin(a) * spot.lat,
    y: p[1] + Math.cos(a) * spot.lat,
    heading: a, idx: i,
    progress: progressAt(track, i, p[0] + -Math.sin(a) * spot.lat, p[1] + Math.cos(a) * spot.lat),
  };
}

function makePlayer(def, track, spot) {
  const at = placeOnGrid(track, spot);
  const car = makeCar(def, at.x, at.y, at.heading, at.idx);
  car.isPlayer = true;
  car.progress = at.progress;
  car.name = 'You';
  // The AI drives the player in tests and in staged screenshot scenes.
  car.aiOffset = 0;
  car.aiPace = 1;
  car.skill = 1;
  return car;
}

function makeRival(rival, track, spot, rng) {
  // Rival cars use the same three chassis, tuned by skill.
  const base = CARS[Math.floor(rng() * CARS.length)];
  const def = { ...base, topSpeed: base.topSpeed * (0.92 + rival.skill * 0.08) };
  const at = placeOnGrid(track, spot);
  const car = makeCar(def, at.x, at.y, at.heading, at.idx);
  car.isPlayer = false;
  car.progress = at.progress;
  car.name = rival.name;
  car.color = rival.color;
  car.aiOffset = rival.offset;
  car.skill = rival.skill;
  car.aiPace = rival.skill;
  return car;
}

export function startCountdown(race) {
  race.screen = SCREENS.COUNTDOWN;
  race.countdown = RACE.countdownMs;
  race.countdownLight = 0;
  race.raceTime = 0;
  race.raceClock = 0;
  race.lapStart = 0;
  race.bestLap = null;
  race.lastLap = null;
  race.lapTimes = [];
  race.results = null;
  race.finishedCount = 0;
  for (const car of race.cars) {
    car.speed = 0; car.slide = 0; car.lap = 1; car.distance = 0;
    car.finished = false; car.finishTime = null; car.nextCheckpoint = 0;
  }
}

export function positionOf(race, car) {
  // 1st = furthest along (finished cars first, by finish time).
  const sorted = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.distance - a.distance;
  });
  return sorted.indexOf(car) + 1;
}

export function standings(race) {
  return [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.distance - a.distance;
  });
}

function note(race, text, ms = 2200) {
  race.messages.push({ text, until: race.raceClock + ms });
}

// Step the whole race by dt seconds. input is the player's {throttle, brake, steer}.
export function stepRace(race, input, dt) {
  if (race.screen === SCREENS.COUNTDOWN) {
    race.countdown -= dt * 1000;
    race.countdownLight = race.countdown > 2000 ? 1 : race.countdown > 1000 ? 2 : race.countdown > 0 ? 3 : 4;
    if (race.countdown <= 0) {
      race.screen = SCREENS.RACE;
      race.countdownLight = 4;
    }
    return;
  }
  if (race.screen !== SCREENS.RACE) return;
  race.raceTime += dt;
  race.raceClock += dt * 1000;
  race.messages = race.messages.filter((m) => m.until > race.raceClock);

  updateRubberBand(race.cars.filter((c) => !c.isPlayer), race.player, race.track);

  for (const car of race.cars) {
    if (car.finished) {
      // A finished car keeps cruising the circuit on the racing line so the
      // race still reads as a race behind the leader.
      const cruise = aiInput(car, race.track, race.player, race.rng);
      stepCar(car, { throttle: Math.min(cruise.throttle, 0.3), brake: 0, steer: cruise.steer }, dt, race.track, RACE);
      continue;
    }
    const inp = car.isPlayer ? input : aiInput(car, race.track, race.player, race.rng);
    const ev = stepCar(car, inp, dt, race.track, RACE);
    if (car.isPlayer && car.drifting) race.driftScore += Math.abs(car.speed) * dt;
    const res = updateLap(car, race.track, RACE.laps);
    if (res === 'lap' && car.isPlayer) {
      const lapTime = race.raceTime - race.lapStart;
      race.lapStart = race.raceTime;
      race.lastLap = lapTime;
      race.lapTimes.push(lapTime);
      if (!race.bestLap || lapTime < race.bestLap) {
        race.bestLap = lapTime;
        note(race, `BEST LAP  ${fmtTime(lapTime)}`);
      } else {
        note(race, `LAP ${car.lap}  ${fmtTime(lapTime)}`);
      }
      if (car.lap === RACE.laps) note(race, 'FINAL LAP — bring it home');
    }
    if (res === 'finish') {
      car.finishTime = race.raceTime;
      race.finishedCount += 1;
      if (car.isPlayer) note(race, 'FINISH!');
    }
  }
  // Car-car collisions.
  for (let i = 0; i < race.cars.length; i++) {
    for (let j = i + 1; j < race.cars.length; j++) {
      separateCars(race.cars[i], race.cars[j]);
    }
  }
  // Rivals that have finished keep cruising at parade speed so the results
  // screen reads as a race that actually ended, not a freeze.
  // (Handled in the main loop above: finished cars cruise with throttle.)
  // Results when the player finishes (the field's stragglers get projected
  // times so the table is complete the moment you cross the line).
  if (race.player.finished && !race.results) {
    const order = standings(race);
    const results = order.map((car, i) => {
      let time = car.finishTime;
      if (time == null) {
        // Project: remaining distance at current pace, at least +0.5s a place.
        const remain = Math.max(0, RACE.laps * race.track.length - car.distance);
        const pace = Math.max(car.speed, 180);
        time = race.raceTime + remain / pace + i * 0.4;
      }
      return { name: car.name, color: car.color || car.def.color, time, isPlayer: !!car.isPlayer, car: car.def.name };
    });
    race.results = results;
    race.resultsShownAt = race.raceClock;
    race.screen = SCREENS.RESULTS;
  }
}

export function fmtTime(t) {
  if (t == null) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

export function fmtSpeed(pxPerSec) {
  return Math.round(Math.abs(pxPerSec) * 0.55);
}
