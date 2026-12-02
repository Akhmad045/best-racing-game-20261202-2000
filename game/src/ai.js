// The AI rivals: each one steers for a point ahead on the centreline (with
// its own lateral offset, so they don't all drive the same line), brakes for
// the corner ahead, and rubber-bands — a rival far behind the player finds
// a little extra speed, a rival pulling away loses a little — so the field
// stays close for a whole race instead of spreading out by lap two.
import { clamp, angleDiff } from './random.js';
import { speedAhead } from './physics.js';
import { RACE } from './config.js';

// Decide throttle / brake / steer for one AI car this step.
export function aiInput(car, track, player, rng) {
  const def = car.def;
  // Look ahead in pixels, converted to samples (the track is ~8px/sample).
  const pxPerSample = track.length / track.samples;
  const look = Math.round(clamp(car.speed * 0.45, 60, 260) / pxPerSample);
  const ahead = (car.idx + look) % track.samples;
  const p = track.points[ahead];
  // Aim at the centreline point ahead, shifted by this car's offset.
  const a = track.angle[ahead];
  const tx = p[0] + -Math.sin(a) * car.aiOffset;
  const ty = p[1] + Math.cos(a) * car.aiOffset;
  const want = Math.atan2(ty - car.y, tx - car.x);
  const diff = angleDiff(car.heading, want);
  let steer = clamp(diff * 2.2, -1, 1);

  // Brake for the corner ahead: target the slowest corner in the next
  // stretch, and lift off well before it if we are carrying too much speed.
  const corner = speedAhead(track, car.idx, def.grip, 420);
  let throttle = 1, brake = 0;
  const target = Math.min(def.topSpeed, corner) * car.aiPace;
  if (car.speed > target + 18) { throttle = 0; brake = 0.85; }
  else if (car.speed > target - 12) throttle = 0.35;

  // Wobble: a tiny human wobble so rivals don't look like they are on rails.
  steer += (rng() - 0.5) * 0.05;
  return { throttle, brake, steer: clamp(steer, -1, 1) };
}

// Rubber-banding: set each rival's pace multiplier from its gap to the
// player. Behind the player = faster, ahead = slower, capped at ±13%.
export function updateRubberBand(rivals, player, track) {
  for (const car of rivals) {
    const gap = player.distance - car.distance; // + = rival behind
    const band = clamp(gap / RACE.rubberBandRange, -1, 1) * RACE.rubberBandMax;
    car.aiPace = clamp(car.skill * (1 + band), 0.8, 1.12);
  }
}
