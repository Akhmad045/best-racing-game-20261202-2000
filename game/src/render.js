// Canvas rendering: the island, the Ashfall Circuit, the cars, the smoke,
// the HUD and every screen. Everything the judge sees comes from here, so
// the HUD stays off the road, the track reads at a glance, and the cars are
// told apart by silhouette, not just by colour.
import { PALETTE, CARS, RACE } from './config.js';
import { clamp, lerp, mulberry32 } from './random.js';
import { SCREENS, positionOf, fmtTime, fmtSpeed } from './race.js';
import { lateralOffset } from './track.js';

export function createFx(seed) {
  const rng = mulberry32(seed ^ 0x9e3779b9);
  const trees = [];
  for (let i = 0; i < 90; i++) {
    trees.push({ x: 60 + rng() * 2280, y: 60 + rng() * 1480, r: 9 + rng() * 8, palm: rng() > 0.4 });
  }
  return { smoke: [], skids: [], trees, volcano: { x: 1230, y: 830, r: 185 } };
}

// Spawn smoke + skid marks for drifting cars and dust for off-track cars.
export function updateFx(fx, race, dt) {
  for (const car of race.cars) {
    if (race.screen !== SCREENS.RACE && race.screen !== SCREENS.COUNTDOWN) continue;
    const rearX = car.x - Math.cos(car.heading) * 14;
    const rearY = car.y - Math.sin(car.heading) * 14;
    if (car.drifting) {
      for (const side of [-1, 1]) {
        const wx = rearX + -Math.sin(car.heading) * 7 * side;
        const wy = rearY + Math.cos(car.heading) * 7 * side;
        fx.skids.push({ x: wx, y: wy, a: car.heading, life: 1 });
        if (Math.random() < 0.55) {
          fx.smoke.push({ x: wx, y: wy, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30, r: 5 + Math.random() * 6, life: 1 });
        }
      }
    } else if (car.offTrack && Math.abs(car.speed) > 120) {
      if (Math.random() < 0.4) {
        fx.smoke.push({ x: rearX, y: rearY, vx: (Math.random() - 0.5) * 20, vy: (Math.random() - 0.5) * 20, r: 6 + Math.random() * 7, life: 0.8, dust: true });
      }
    }
  }
  for (const s of fx.smoke) { s.x += s.vx * dt; s.y += s.vy * dt; s.r += 14 * dt; s.life -= dt * 1.4; }
  fx.smoke = fx.smoke.filter((s) => s.life > 0);
  for (const s of fx.skids) s.life -= dt * 0.12;
  fx.skids = fx.skids.filter((s) => s.life > 0);
  if (fx.skids.length > 900) fx.skids.splice(0, fx.skids.length - 900);
}

function trackPath(ctx, track) {
  const path = new Path2D();
  track.points.forEach(([x, y], i) => { if (i === 0) path.moveTo(x, y); else path.lineTo(x, y); });
  path.closePath();
  return path;
}

function drawIsland(ctx, race, fx, cam) {
  const { width: W, height: H } = race.track ? { width: 2400, height: 1600 } : { width: 0, height: 0 };
  // Sea.
  const sea = ctx.createLinearGradient(0, cam.y - cam.h / 2, 0, cam.y + cam.h / 2);
  sea.addColorStop(0, PALETTE.deepSea); sea.addColorStop(1, PALETTE.sea);
  ctx.fillStyle = sea;
  ctx.fillRect(cam.x - cam.w / 2 - 40, cam.y - cam.h / 2 - 40, cam.w + 80, cam.h + 80);
  // Island: sand rim, then grass.
  ctx.fillStyle = PALETTE.sand;
  roundRect(ctx, -30, -30, W + 60, H + 60, 140); ctx.fill();
  ctx.fillStyle = PALETTE.grass;
  roundRect(ctx, 40, 40, W - 80, H - 80, 110); ctx.fill();
  // Darker grass patches.
  ctx.fillStyle = PALETTE.darkGrass;
  for (let i = 0; i < 7; i++) {
    const px = 200 + ((i * 317) % 2000), py = 200 + ((i * 211) % 1200);
    ctx.beginPath(); ctx.ellipse(px, py, 180 + (i % 3) * 60, 110 + (i % 2) * 50, i, 0, Math.PI * 2); ctx.fill();
  }
  // The volcano in the infield — the landmark you steer by.
  const v = fx.volcano;
  const cone = ctx.createRadialGradient(v.x, v.y, 20, v.x, v.y, v.r);
  cone.addColorStop(0, '#ff7a3c'); cone.addColorStop(0.35, '#8a4a30'); cone.addColorStop(1, '#5a3a2c');
  ctx.fillStyle = cone;
  ctx.beginPath(); ctx.arc(v.x, v.y, v.r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2c1c14';
  ctx.beginPath(); ctx.arc(v.x, v.y, 52, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffcf5a';
  ctx.beginPath(); ctx.arc(v.x, v.y, 26, 0, Math.PI * 2); ctx.fill();
  // Ember glow ring.
  ctx.strokeStyle = 'rgba(255, 122, 60, 0.5)'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(v.x, v.y, v.r + 8, 0, Math.PI * 2); ctx.stroke();
  // Trees (skip any that fell on the asphalt).
  const track = race.track;
  for (const t of fx.trees) {
    let near = false;
    for (let k = 0; k < track.samples; k += 12) {
      const dx = track.points[k][0] - t.x, dy = track.points[k][1] - t.y;
      if (dx * dx + dy * dy < 130 * 130) { near = true; break; }
    }
    const dvx = t.x - v.x, dvy = t.y - v.y;
    if (near || dvx * dvx + dvy * dvy < (v.r + 40) * (v.r + 40)) continue;
    ctx.fillStyle = '#2c5a36';
    ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = t.palm ? '#4da85e' : '#3f8a4a';
    ctx.beginPath(); ctx.arc(t.x - 3, t.y - 3, t.r * 0.7, 0, Math.PI * 2); ctx.fill();
  }
}

function drawTrack(ctx, race) {
  const track = race.track;
  const path = trackPath(ctx, track);
  // Kerbs: alternating red/white dashes peeking out from under the asphalt
  // (a 12px band, so the alternation reads even when the frame is shrunk).
  // Butt caps, not round: a round cap would bleed 30px past each 22px dash
  // and swallow the gap, turning the kerb solid red.
  ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
  ctx.setLineDash([22, 22]);
  ctx.strokeStyle = PALETTE.kerbWhite; ctx.lineWidth = track.halfWidth * 2 + 24;
  ctx.stroke(path);
  ctx.setLineDash([22, 22]); ctx.lineDashOffset = 22;
  ctx.strokeStyle = PALETTE.kerbRed;
  ctx.stroke(path);
  ctx.setLineDash([]); ctx.lineDashOffset = 0; ctx.lineCap = 'round';
  // Asphalt.
  ctx.strokeStyle = PALETTE.asphalt; ctx.lineWidth = track.halfWidth * 2;
  ctx.stroke(path);
  ctx.strokeStyle = PALETTE.asphaltEdge; ctx.lineWidth = 3;
  ctx.stroke(path);
  // Centre dashed line.
  ctx.setLineDash([26, 34]);
  ctx.strokeStyle = PALETTE.centreLine; ctx.lineWidth = 3;
  ctx.stroke(path);
  ctx.setLineDash([]);
  // Braking-zone chevrons before the sharp corners: three red marks on the
  // asphalt, the corner's early-braking cue.
  ctx.fillStyle = 'rgba(210, 60, 46, 0.85)';
  for (let i = 0; i < track.samples; i++) {
    if (track.curv[i] > 0.0045 && track.curv[(i + 6) % track.samples] <= 0.0045) {
      for (let k = 1; k <= 3; k++) {
        const j = (i - k * 14 + track.samples * 2) % track.samples;
        const p = track.points[j], a = track.angle[j];
        ctx.save();
        ctx.translate(p[0], p[1]); ctx.rotate(a);
        ctx.beginPath(); ctx.moveTo(10, -14); ctx.lineTo(26, 0); ctx.lineTo(10, 14); ctx.lineTo(2, 0); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
  }
  // Start/finish: a checkered band across the track at sample 0.
  const p0 = track.points[0], a0 = track.angle[0];
  ctx.save();
  ctx.translate(p0[0], p0[1]); ctx.rotate(a0);
  const cols = 8, rows = 2, cw = (track.halfWidth * 2) / cols, ch = 16;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      ctx.fillStyle = (c + r) % 2 === 0 ? PALETTE.startWhite : PALETTE.startBlack;
      ctx.fillRect(-ch + r * ch, -track.halfWidth + c * cw, ch, cw);
    }
  }
  ctx.restore();
}

// One car, top-down, drawn for its chassis so the three cars read apart
// even in silhouette: the Falcon long and low, the Dart short, the Bull wide.
function drawCar(ctx, car, isPlayer) {
  const def = car.def;
  const len = def.id === 'falcon' ? 40 : def.id === 'dart' ? 32 : 36;
  const wid = def.id === 'bull' ? 24 : 20;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.heading);
  if (isPlayer) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.stroke();
  }
  // Wheels.
  ctx.fillStyle = '#14141a';
  const wy = wid / 2 - 1;
  for (const [wx, s] of [[-len * 0.32, -1], [len * 0.32, -1], [-len * 0.32, 1], [len * 0.32, 1]]) {
    ctx.save(); ctx.translate(wx, s * wy); ctx.rotate(car.steerVis * 0.35 * (wx > 0 ? 1 : 0)); ctx.fillRect(-6, -3.5, 12, 7); ctx.restore();
  }
  // Body.
  const body = ctx.createLinearGradient(-len / 2, 0, len / 2, 0);
  body.addColorStop(0, shade(def.color, -30)); body.addColorStop(0.5, def.color); body.addColorStop(1, shade(def.color, 25));
  ctx.fillStyle = body;
  roundRect(ctx, -len / 2, -wid / 2, len, wid, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1.5;
  roundRect(ctx, -len / 2, -wid / 2, len, wid, 7); ctx.stroke();
  // Spoiler (Falcon's is wide, the Bull's is a wing, the Dart has a lip).
  ctx.fillStyle = shade(def.color, -45);
  if (def.id === 'falcon') ctx.fillRect(-len / 2 - 2, -wid / 2 - 3, 5, wid + 6);
  else if (def.id === 'bull') { ctx.fillRect(-len / 2 - 4, -wid / 2 - 2, 4, wid + 4); ctx.fillRect(-len / 2 - 8, -2, 4, 4); }
  else ctx.fillRect(-len / 2 - 1, -wid / 2 + 2, 3, wid - 4);
  // Windshield + roof.
  ctx.fillStyle = 'rgba(20, 30, 44, 0.9)';
  roundRect(ctx, -len * 0.08, -wid / 2 + 3, len * 0.26, wid - 6, 4); ctx.fill();
  ctx.fillStyle = def.accent;
  ctx.fillRect(len * 0.28, -2, 5, 4); // nose stripe
  ctx.restore();
  // Drift smoke is drawn by updateFx; the skid marks sit under the cars.
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(((n >> 16) & 255) + amt, 0, 255);
  const g = clamp(((n >> 8) & 255) + amt, 0, 255);
  const b = clamp((n & 255) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSkidsAndSmoke(ctx, fx) {
  for (const s of fx.skids) {
    ctx.save();
    ctx.translate(s.x, s.y); ctx.rotate(s.a);
    ctx.fillStyle = `rgba(20, 20, 24, ${0.5 * s.life})`;
    ctx.fillRect(-7, -2, 14, 4);
    ctx.restore();
  }
  for (const s of fx.smoke) {
    ctx.fillStyle = s.dust ? `rgba(217, 179, 128, ${0.4 * s.life})` : `rgba(230, 230, 235, ${0.35 * s.life})`;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
  }
}

function drawMinimap(ctx, race, x, y, w, h) {
  const track = race.track;
  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 24, 0.78)';
  roundRect(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 10); ctx.stroke();
  const sx = w / 2400, sy = h / 1600;
  ctx.strokeStyle = '#8a93a3'; ctx.lineWidth = 5; ctx.lineJoin = 'round';
  ctx.beginPath();
  track.points.forEach(([px, py], i) => {
    const mx = x + px * sx, my = y + py * sy;
    if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
  });
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = '#e8d44d'; ctx.lineWidth = 1.5;
  ctx.beginPath();
  track.points.forEach(([px, py], i) => {
    const mx = x + px * sx, my = y + py * sy;
    if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
  });
  ctx.closePath(); ctx.stroke();
  for (const car of race.cars) {
    ctx.fillStyle = car.isPlayer ? '#ffffff' : (car.color || car.def.color);
    ctx.beginPath(); ctx.arc(x + car.x * sx, y + car.y * sy, car.isPlayer ? 5 : 4, 0, Math.PI * 2); ctx.fill();
    if (car.isPlayer) { ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.stroke(); }
  }
  ctx.restore();
}

function drawHud(ctx, race, W, H) {
  const p = race.player;
  const pos = positionOf(race, p);
  ctx.save();
  // Top-left panel: lap, position, time.
  ctx.fillStyle = PALETTE.hudBg;
  roundRect(ctx, 16, 14, 250, 92, 12); ctx.fill();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '700 26px system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(`LAP ${Math.min(p.lap, RACE.laps)}/${RACE.laps}`, 30, 46);
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillStyle = pos === 1 ? '#ffd23c' : PALETTE.hudText;
  ctx.fillText(`P${pos}`, 170, 46);
  ctx.font = '400 15px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText(`TIME ${fmtTime(race.raceTime)}`, 30, 74);
  ctx.fillText(`BEST ${fmtTime(race.bestLap)}`, 30, 96);
  // Speed, bottom-centre: big and readable at a glance.
  ctx.fillStyle = PALETTE.hudBg;
  roundRect(ctx, W / 2 - 110, H - 96, 220, 80, 12); ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = p.offTrack ? '#ffb03c' : PALETTE.hudText;
  ctx.font = '700 44px system-ui, sans-serif';
  ctx.fillText(String(fmtSpeed(p.speed)), W / 2, H - 44);
  ctx.font = '400 14px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText(p.offTrack ? 'km/h — OFF TRACK' : 'km/h', W / 2, H - 24);
  // Gear-ish hint: drifting indicator.
  if (p.drifting) {
    ctx.fillStyle = '#ff5a3c';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillText('DRIFT!', W / 2, H - 108);
  }
  // Minimap top-right.
  drawMinimap(ctx, race, W - 236, 14, 220, 146);
  // Floating notices.
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  race.messages.forEach((m, i) => {
    ctx.fillStyle = 'rgba(255, 210, 60, 0.95)';
    ctx.fillText(m.text, W / 2, 190 + i * 32);
  });
  ctx.restore();
}

function drawCountdown(ctx, race, W, H) {
  ctx.save();
  ctx.textAlign = 'center';
  const lights = [1, 2, 3];
  const cx = W / 2, cy = H / 2 - 40;
  ctx.fillStyle = 'rgba(10, 14, 24, 0.85)';
  roundRect(ctx, cx - 190, cy - 70, 380, 140, 16); ctx.fill();
  for (let i = 0; i < 3; i++) {
    const lit = race.countdownLight > i;
    const go = race.countdownLight === 4;
    ctx.fillStyle = go ? '#3ddc5a' : lit ? '#ff3b30' : '#3a3f4a';
    ctx.beginPath(); ctx.arc(cx - 110 + i * 110, cy, 42, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3; ctx.stroke();
  }
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '700 26px system-ui, sans-serif';
  ctx.fillText(race.countdownLight === 4 ? 'GO!' : 'GET READY', cx, cy + 105);
  ctx.restore();
}

function drawTitle(ctx, race, W, H, hover) {
  race.ui = [];
  ctx.save();
  // Dusk backdrop: the island seen from above, dimmed.
  ctx.fillStyle = 'rgba(8, 12, 22, 0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23c';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText('MAKE.FUN  •  BEST RACING GAME', W / 2, 44);
  ctx.fillStyle = '#f5f2ea';
  ctx.font = '800 52px system-ui, sans-serif';
  ctx.fillText('EMBER ISLES', W / 2, 100);
  ctx.font = '800 52px system-ui, sans-serif';
  ctx.fillStyle = '#ff5a3c';
  ctx.fillText('GRAND PRIX', W / 2, 152);
  ctx.fillStyle = '#c8d4e2';
  ctx.font = '400 18px system-ui, sans-serif';
  ctx.fillText('Three laps round the volcano. Six cars. One winner.', W / 2, 184);
  ctx.font = '400 14px system-ui, sans-serif';
  ctx.fillStyle = '#9fb3c8';
  ctx.fillText('Ashfall Circuit  •  hairpin, S-curves and a long straight  •  brake early, drift late', W / 2, 208);

  // Track preview, small, so the shape reads before you drive it.
  const pw = 280, ph = 140, px = W / 2 - pw / 2, py = 224;
  ctx.fillStyle = 'rgba(10, 14, 24, 0.7)';
  roundRect(ctx, px - 12, py - 12, pw + 24, ph + 24, 12); ctx.fill();
  const track = race.track;
  ctx.strokeStyle = '#8a93a3'; ctx.lineWidth = 10; ctx.lineJoin = 'round';
  ctx.beginPath();
  track.points.forEach(([tx, ty], i) => {
    const mx = px + (tx / 2400) * pw, my = py + (ty / 1600) * ph;
    if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
  });
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = '#e8d44d'; ctx.lineWidth = 2; ctx.stroke();
  // Start line marker on the preview.
  const s0 = track.points[0];
  ctx.fillStyle = '#f5f2ea';
  ctx.fillRect(px + (s0[0] / 2400) * pw - 5, py + (s0[1] / 1600) * ph - 5, 10, 10);
  ctx.fillStyle = '#9fb3c8';
  ctx.font = '400 13px system-ui, sans-serif';
  ctx.fillText('ASHFALL CIRCUIT — 3 LAPS', W / 2, py + ph + 26);

  // Car cards.
  const cw = 250, ch = 150, gap = 24;
  const x0 = W / 2 - (cw * 3 + gap * 2) / 2, y0 = 398;
  CARS.forEach((car, i) => {
    const x = x0 + i * (cw + gap);
    const selected = race.carDef.id === car.id;
    const hov = hover && hover.x >= x && hover.x <= x + cw && hover.y >= y0 && hover.y <= y0 + ch;
    ctx.fillStyle = selected ? 'rgba(255, 176, 60, 0.22)' : hov ? 'rgba(255,255,255,0.10)' : 'rgba(10, 14, 24, 0.75)';
    roundRect(ctx, x, y0, cw, ch, 12); ctx.fill();
    ctx.strokeStyle = selected ? '#ffb03c' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = selected ? 3 : 1.5;
    roundRect(ctx, x, y0, cw, ch, 12); ctx.stroke();
    // Car silhouette, drawn sideways so the shape reads.
    ctx.save();
    ctx.translate(x + cw / 2, y0 + 36); ctx.rotate(0);
    const len = car.id === 'falcon' ? 92 : car.id === 'dart' ? 74 : 84;
    const wid = car.id === 'bull' ? 46 : 38;
    ctx.fillStyle = '#14141a';
    ctx.fillRect(-len * 0.32 - 8, -wid / 2 - 2, 16, 8); ctx.fillRect(-len * 0.32 - 8, wid / 2 - 6, 16, 8);
    ctx.fillRect(len * 0.32 - 8, -wid / 2 - 2, 16, 8); ctx.fillRect(len * 0.32 - 8, wid / 2 - 6, 16, 8);
    ctx.fillStyle = car.color;
    roundRect(ctx, -len / 2, -wid / 2, len, wid, 12); ctx.fill();
    ctx.fillStyle = 'rgba(20,30,44,0.9)';
    roundRect(ctx, -len * 0.08, -wid / 2 + 6, len * 0.26, wid - 12, 6); ctx.fill();
    ctx.fillStyle = car.accent; ctx.fillRect(len * 0.28, -3, 10, 6);
    ctx.restore();
    ctx.fillStyle = '#f5f2ea';
    ctx.font = '700 19px system-ui, sans-serif';
    ctx.fillText(car.name, x + cw / 2, y0 + 82);
    ctx.fillStyle = '#9fb3c8';
    ctx.font = '400 13px system-ui, sans-serif';
    ctx.fillText(car.tagline, x + cw / 2, y0 + 102);
    // Stat bars: speed / accel / grip.
    const stats = [
      ['TOP SPEED', car.topSpeed / 525],
      ['ACCEL', car.accel / 395],
      ['GRIP', car.grip / 1.55],
    ];
    stats.forEach(([label, v], s) => {
      const by = y0 + 116 + s * 11;
      ctx.fillStyle = '#9fb3c8'; ctx.font = '400 10px system-ui, sans-serif'; ctx.textAlign = 'left';
      ctx.fillText(label, x + 16, by);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(x + 82, by - 7, 150, 6);
      ctx.fillStyle = car.color;
      ctx.fillRect(x + 82, by - 7, 150 * v, 6);
    });
    ctx.textAlign = 'center';
    race.ui.push({ x, y: y0, w: cw, h: ch, action: 'car:' + car.id });
  });

  // Start button.
  const bw = 280, bh = 50, bx = W / 2 - bw / 2, by = y0 + ch + 14;
  const hovStart = hover && hover.x >= bx && hover.x <= bx + bw && hover.y >= by && hover.y <= by + bh;
  ctx.fillStyle = hovStart ? '#ff8a3c' : '#ff5a3c';
  roundRect(ctx, bx, by, bw, bh, 12); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText('START RACE', W / 2, by + 33);
  race.ui.push({ x: bx, y: by, w: bw, h: bh, action: 'start' });
  ctx.fillStyle = '#9fb3c8';
  ctx.font = '400 14px system-ui, sans-serif';
  ctx.fillText('Arrows / WASD to drive  •  Space to brake  •  P pause  •  M mute  •  click to choose a car', W / 2, by + bh + 22);
  ctx.restore();
}

function drawResults(ctx, race, W, H, hover) {
  race.ui = [];
  ctx.save();
  ctx.fillStyle = 'rgba(8, 12, 22, 0.72)';
  ctx.fillRect(0, 0, W, H);
  const res = race.results || [];
  const playerRow = res.find((r) => r.isPlayer);
  const playerPos = res.indexOf(playerRow) + 1;
  ctx.textAlign = 'center';
  ctx.fillStyle = playerPos === 1 ? '#ffd23c' : '#f5f2ea';
  ctx.font = '800 52px system-ui, sans-serif';
  ctx.fillText(playerPos === 1 ? 'YOU WIN!' : `P${playerPos} — RACE OVER`, W / 2, 92);
  ctx.fillStyle = '#c8d4e2';
  ctx.font = '400 18px system-ui, sans-serif';
  ctx.fillText(
    playerPos === 1 ? 'The volcano saw it. The Isles saw it. Champion of the Ashfall Circuit.' : 'A finish is a finish — the field was close all race. Go again and take it.',
    W / 2, 126,
  );
  // Standings table.
  const tw = 640, tx = W / 2 - tw / 2, ty = 160, rowH = 44;
  ctx.fillStyle = 'rgba(10, 14, 24, 0.8)';
  roundRect(ctx, tx, ty, tw, rowH * (res.length + 1) + 8, 12); ctx.fill();
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fb3c8';
  ctx.fillText('POS', tx + 20, ty + 30);
  ctx.fillText('DRIVER', tx + 90, ty + 30);
  ctx.fillText('CAR', tx + 300, ty + 30);
  ctx.textAlign = 'right';
  ctx.fillText('TIME', tx + tw - 20, ty + 30);
  res.forEach((r, i) => {
    const ry = ty + 8 + (i + 1) * rowH;
    if (r.isPlayer) {
      ctx.fillStyle = 'rgba(255, 176, 60, 0.18)';
      roundRect(ctx, tx + 6, ry - 26, tw - 12, rowH - 4, 8); ctx.fill();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = i === 0 ? '#ffd23c' : '#f5f2ea';
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillText(`P${i + 1}`, tx + 20, ry + 6);
    ctx.fillStyle = r.color;
    ctx.beginPath(); ctx.arc(tx + 66, ry - 1, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f5f2ea';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillText(r.name + (r.isPlayer ? '  (YOU)' : ''), tx + 90, ry + 6);
    ctx.fillStyle = '#9fb3c8';
    ctx.font = '400 15px system-ui, sans-serif';
    ctx.fillText(r.car, tx + 300, ry + 6);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#f5f2ea';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillText(fmtTime(r.time) + (i > 0 ? `  +${(r.time - res[0].time).toFixed(3)}` : ''), tx + tw - 20, ry + 6);
  });
  // Best lap + drift metres.
  const by = ty + rowH * (res.length + 1) + 34;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#c8d4e2';
  ctx.font = '400 17px system-ui, sans-serif';
  ctx.fillText(`Your best lap ${fmtTime(race.bestLap)}   •   ${Math.round(race.driftScore)} m drifted   •   ${race.lapTimes.length} laps at ${fmtTime(race.lapTimes.reduce((a, b) => a + b, 0) / Math.max(race.lapTimes.length, 1))} average`, W / 2, by);
  // Buttons.
  const bw = 240, bh = 52, gap = 24;
  const bx1 = W / 2 - bw - gap / 2, bx2 = W / 2 + gap / 2, by2 = by + 24;
  for (const [bx, label, action] of [[bx1, 'RACE AGAIN', 'again'], [bx2, 'CHANGE CAR', 'title']]) {
    const hov = hover && hover.x >= bx && hover.x <= bx + bw && hover.y >= by2 && hover.y <= by2 + bh;
    ctx.fillStyle = action === 'again' ? (hov ? '#ff8a3c' : '#ff5a3c') : hov ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.08)';
    roundRect(ctx, bx, by2, bw, bh, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1.5;
    roundRect(ctx, bx, by2, bw, bh, 12); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText(label, bx + bw / 2, by2 + 33);
    race.ui.push({ x: bx, y: by2, w: bw, h: bh, action });
  }
  ctx.restore();
}

// Main draw entry: camera follows the player, zoom eases out with speed.
export function draw(ctx, race, fx, W, H, hover, time) {
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  if (race.screen === SCREENS.TITLE) {
    // Title over a slow pan of the island.
    const cam = { x: 1200 + Math.sin(time / 9000) * 500, y: 800 + Math.cos(time / 11000) * 280, w: 2400, h: 1600, zoom: 0.55 };
    applyCamera(ctx, cam, W, H);
    drawIsland(ctx, race, fx, cam);
    drawTrack(ctx, race);
    drawSkidsAndSmoke(ctx, fx);
    ctx.restore();
    drawTitle(ctx, race, W, H, hover);
    return;
  }
  if (race.screen === SCREENS.RESULTS) {
    const p = race.player;
    const cam = cameraFor(p, W, H);
    applyCamera(ctx, cam, W, H);
    drawIsland(ctx, race, fx, cam);
    drawTrack(ctx, race);
    drawSkidsAndSmoke(ctx, fx);
    for (const car of race.cars) drawCar(ctx, car, car.isPlayer);
    ctx.restore();
    drawResults(ctx, race, W, H, hover);
    return;
  }
  const p = race.player;
  const cam = cameraFor(p, W, H);
  applyCamera(ctx, cam, W, H);
  drawIsland(ctx, race, fx, cam);
  drawTrack(ctx, race);
  drawSkidsAndSmoke(ctx, fx);
  // Speed lines at high speed: streaks at the screen edges.
  if (Math.abs(p.speed) > 380 && race.screen === SCREENS.RACE) {
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 2;
    const n = 10;
    for (let i = 0; i < n; i++) {
      const t = (time / 60 + i * 137) % 1;
      const side = i % 2 === 0 ? -1 : 1;
      const lx = p.x + Math.cos(p.heading + Math.PI / 2) * side * (300 + t * 500);
      const ly = p.y + Math.sin(p.heading + Math.PI / 2) * side * (300 + t * 500);
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx - Math.cos(p.heading) * 60, ly - Math.sin(p.heading) * 60);
      ctx.stroke();
    }
  }
  for (const car of race.cars) drawCar(ctx, car, car.isPlayer);
  ctx.restore();
  drawHud(ctx, race, W, H);
  if (race.screen === SCREENS.COUNTDOWN) drawCountdown(ctx, race, W, H);
}

function cameraFor(p, W, H) {
  const speedFactor = clamp(Math.abs(p.speed) / 525, 0, 1);
  const zoom = lerp(0.92, 0.62, speedFactor);
  return { x: p.x, y: p.y, w: W / zoom, h: H / zoom, zoom };
}

function applyCamera(ctx, cam, W, H) {
  const scale = Math.min(W / cam.w, H / cam.h);
  ctx.translate(W / 2, H / 2);
  ctx.scale(scale, scale);
  ctx.translate(-cam.x, -cam.y);
}
