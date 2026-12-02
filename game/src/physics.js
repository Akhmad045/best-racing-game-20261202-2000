// Car physics: arcade handling with a real difference between grip and
// drift. A car has a heading, a forward speed and a lateral slide; steering
// turns the heading, grip bleeds the slide away, and steering hard at speed
// on a loose car overwhelms the grip and starts a drift — visible smoke and
// skid marks, and faster through the corner if you catch it.
import { clamp, wrapAngle, angleDiff } from './random.js';
import { nearestIndex, lateralOffset, progressAt, cornerSpeed } from './track.js';

export function makeCar(def, x, y, heading, idx) {
  return {
    def, x, y, heading, speed: 0, slide: 0,
    idx, // nearest track sample
    lap: 1, progress: 0, totalProgress: 0, distance: 0, finished: false, finishTime: null,
    offTrack: false, drifting: false, steerVis: 0,
    // Lap bookkeeping: checkpoints at 1/4, 1/2, 3/4 of the lap must be passed
    // in order before the start line counts as a lap.
    nextCheckpoint: 0, crossedStart: false,
  };
}

// One physics step. input: {throttle 0..1, brake 0..1, steer -1..1}.
// Returns events the race layer cares about (drift started, off-track).
export function stepCar(car, input, dt, track, cfg) {
  const def = car.def;
  const events = { drift: false, offTrack: false };
  const idx = nearestIndex(track, car.x, car.y, car.idx);
  car.idx = idx;
  const lat = lateralOffset(track, idx, car.x, car.y);
  const onTrack = Math.abs(lat) <= track.halfWidth;
  car.offTrack = !onTrack;
  if (!onTrack) events.offTrack = true;

  // Longitudinal: throttle up to top speed, brake hard, drag always.
  const top = def.topSpeed * (onTrack ? 1 : cfg.offTrackDrag);
  if (input.throttle > 0) car.speed += def.accel * input.throttle * dt;
  if (input.brake > 0) car.speed -= def.brake * input.brake * dt;
  car.speed -= car.speed * 0.12 * dt; // rolling drag
  if (car.speed > top) car.speed = Math.max(top, car.speed - def.brake * 1.4 * dt);
  if (car.speed < 0) car.speed = Math.min(0, car.speed + def.brake * dt);

  // Steering: turns the heading, sharper at low speed, duller flat-out.
  const speedFactor = clamp(car.speed / 260, 0, 1);
  const steerRate = def.steer * (1.25 - 0.75 * speedFactor);
  const grip = def.grip * (onTrack ? 1 : cfg.offTrackGrip);
  car.heading += input.steer * steerRate * dt * (car.speed >= 0 ? 1 : -1) * (car.speed === 0 ? 0 : 1);
  car.steerVis = input.steer;

  // Drift: hard steering at speed builds lateral slide; grip bleeds it off.
  // A loose car (low grip, high drift stat) slides more and holds the slide.
  const slideTarget = input.steer * car.speed * 0.32 * def.drift;
  const slideRate = grip * 2.6;
  car.slide += (slideTarget - car.slide) * Math.min(1, slideRate * dt);
  const wasDrifting = car.drifting;
  car.drifting = Math.abs(car.slide) > 55 && Math.abs(car.speed) > 170;
  if (car.drifting && !wasDrifting) events.drift = true;

  // Move: forward along the heading, plus the slide sideways.
  const moveAngle = car.heading + Math.atan2(car.slide, Math.max(Math.abs(car.speed), 1)) * (car.speed >= 0 ? 1 : -1);
  const vx = Math.cos(moveAngle) * car.speed;
  const vy = Math.sin(moveAngle) * car.speed;
  car.x += vx * dt;
  car.y += vy * dt;

  // Soft wall: past the asphalt the ash slows you; past the outer verge the
  // island pushes you back in instead of letting you beach the car.
  const idx2 = nearestIndex(track, car.x, car.y, car.idx);
  car.idx = idx2;
  const lat2 = lateralOffset(track, idx2, car.x, car.y);
  const limit = track.halfWidth + 95;
  if (Math.abs(lat2) > limit) {
    const a = track.angle[idx2];
    const nx = -Math.sin(a) * Math.sign(lat2), ny = Math.cos(a) * Math.sign(lat2);
    car.x = track.points[idx2][0] + nx * limit;
    car.y = track.points[idx2][1] + ny * limit;
    car.speed *= 0.55;
    car.slide *= 0.3;
  }
  return events;
}

// Push two cars apart when they overlap (circle collision, radius 17px).
export function separateCars(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d2 = dx * dx + dy * dy;
  const min = 34;
  if (d2 >= min * min || d2 === 0) return false;
  const d = Math.sqrt(d2);
  const push = (min - d) / 2;
  const nx = dx / d, ny = dy / d;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  // A nudge costs a little speed to both.
  a.speed *= 0.985; b.speed *= 0.985;
  return true;
}

// Advance lap bookkeeping from the car's track progress. Call after each
// step with the car's new progress (0..length). Returns 'lap' when a lap
// completes, 'finish' when the race distance is done, else null.
export function updateLap(car, track, laps) {
  const prev = car.progress;
  car.progress = progressAt(track, car.idx, car.x, car.y);
  // Distance actually travelled (wrap-aware): the position order runs on
  // this, so crossing the start line never jumps a car backwards.
  let delta = car.progress - prev;
  if (delta < -track.length * 0.5) delta += track.length;
  else if (delta > track.length * 0.5) delta -= track.length;
  if (Math.abs(delta) < track.length * 0.25) car.distance += delta;
  // Wrapped past the start line?
  const wrapped = prev > track.length * 0.75 && car.progress < track.length * 0.25;
  if (wrapped) {
    // Only counts if the three quarter checkpoints were passed in order.
    if (car.nextCheckpoint === 3) {
      car.lap += 1;
      car.nextCheckpoint = 0;
      if (car.lap > laps) {
        car.finished = true;
        return 'finish';
      }
      return 'lap';
    }
    car.nextCheckpoint = 0;
  }
  // Quarter checkpoints, in order.
  const quarters = [0.25, 0.5, 0.75];
  const q = quarters[car.nextCheckpoint];
  if (q !== undefined) {
    const before = prev / track.length, after = car.progress / track.length;
    if (before < q && after >= q && after - before < 0.5) car.nextCheckpoint += 1;
  }
  car.totalProgress = car.distance;
  return null;
}

// Corner speed ahead of sample i (the AI's braking cue): the slowest corner
// in the next `lookAheadPx` pixels of track.
export function speedAhead(track, i, grip, lookAheadPx) {
  let worst = Infinity;
  const pxPerSample = track.length / track.samples;
  const step = Math.max(1, Math.round((lookAheadPx / 12) / pxPerSample));
  for (let k = 0; k < 12; k++) {
    const j = (i + k * step) % track.samples;
    worst = Math.min(worst, cornerSpeed(track.curv[j], grip));
  }
  return worst;
}

export { angleDiff, wrapAngle };
