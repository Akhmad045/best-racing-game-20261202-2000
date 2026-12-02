// The Ashfall Circuit as a closed Catmull-Rom spline, sampled densely.
// Every sample knows its position, tangent, cumulative distance and
// curvature, so cars can ask "where am I on the track?" and "how sharp is
// the corner ahead?" with one lookup.
import { clamp, wrapAngle } from './random.js';

export function buildTrack(points, samples, halfWidth) {
  const n = points.length;
  // Catmull-Rom through the control points, closed.
  function catmull(p0, p1, p2, p3, t) {
    const t2 = t * t, t3 = t2 * t;
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  }
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n], p1 = points[i];
    const p2 = points[(i + 1) % n], p3 = points[(i + 2) % n];
    const segs = Math.max(8, Math.round(samples / n));
    for (let s = 0; s < segs; s++) {
      const t = s / segs;
      raw.push([catmull(p0[0], p1[0], p2[0], p3[0], t), catmull(p0[1], p1[1], p2[1], p3[1], t)]);
    }
  }
  // Resample to exactly `samples` evenly spaced points (by arc length).
  const pts = [];
  const cum = [0];
  for (let i = 1; i <= raw.length; i++) {
    const a = raw[i - 1], b = raw[i % raw.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[raw.length];
  for (let i = 0; i < samples; i++) {
    const d = (i / samples) * total;
    let lo = 0, hi = raw.length;
    while (lo < hi - 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= d) lo = mid; else hi = mid; }
    const segLen = cum[lo + 1] - cum[lo] || 1;
    const t = (d - cum[lo]) / segLen;
    const a = raw[lo], b = raw[(lo + 1) % raw.length];
    pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  const dist = [];
  const angle = [];
  for (let i = 0; i < samples; i++) {
    const a = pts[(i - 1 + samples) % samples], b = pts[(i + 1) % samples];
    angle.push(Math.atan2(b[1] - a[1], b[0] - a[0]));
    dist.push((i / samples) * total);
  }
  // Curvature: how much the tangent turns per metre, smoothed over a window.
  const curv = [];
  for (let i = 0; i < samples; i++) {
    let turn = 0;
    for (let k = -4; k <= 4; k++) {
      const a = angle[(i + k + samples) % samples];
      const b = angle[(i + k + 1 + samples) % samples];
      turn += wrapAngle(a - b);
    }
    curv.push(Math.abs(turn) / (9 * (total / samples)));
  }
  return { points: pts, angle, dist, curv, length: total, halfWidth, samples };
}

// Nearest sample index to (x, y), searching outward from a hint index so a
// car that moves a little each frame never scans the whole track.
export function nearestIndex(track, x, y, hint) {
  const { points, samples } = track;
  let best = hint, bestD = Infinity;
  const window = 24;
  for (let k = -window; k <= window; k++) {
    const i = (hint + k + samples) % samples;
    const dx = points[i][0] - x, dy = points[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  // If the hint was stale (teleport, scene setup), fall back to a full scan.
  if (bestD > (track.halfWidth * 3) ** 2) {
    for (let i = 0; i < samples; i++) {
      const dx = points[i][0] - x, dy = points[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  return best;
}

// Signed lateral offset from the centreline at sample i (+ = left of travel).
export function lateralOffset(track, i, x, y) {
  const p = track.points[i];
  const a = track.angle[i];
  const dx = x - p[0], dy = y - p[1];
  return -Math.sin(a) * dx + Math.cos(a) * dy;
}

export function isOnTrack(track, i, x, y) {
  return Math.abs(lateralOffset(track, i, x, y)) <= track.halfWidth;
}

// Progress along the track in [0, length): distance of sample i plus the
// projection of (x, y) onto the tangent there.
export function progressAt(track, i, x, y) {
  const p = track.points[i];
  const a = track.angle[i];
  const along = Math.cos(a) * (x - p[0]) + Math.sin(a) * (y - p[1]);
  const d = track.dist[i] + along;
  return ((d % track.length) + track.length) % track.length;
}

// Max speed (px/s) a car with this grip can carry through curvature c
// (radians per px): a hairpin (radius ~120px) asks for ~200 px/s, a fast
// sweeper (radius ~400px) for ~350, a straight for the full 560.
export function cornerSpeed(curv, grip) {
  const base = 560 * Math.sqrt(0.001 / Math.max(curv, 0.0002));
  return clamp(base * (0.8 + 0.2 * grip), 150, 560);
}
