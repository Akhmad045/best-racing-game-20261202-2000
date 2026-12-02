// Ember Isles Grand Prix — boot + game loop.
// Canvas only: the game, the HUD and every menu are drawn on one canvas, so
// a screenshot is always exactly what a player sees.
import { CARS, RACE } from './config.js';
import { createRace, startCountdown, stepRace, SCREENS, fmtTime } from './race.js';
import { createFx, updateFx, draw } from './render.js';
import { createAudio, unlockAudio, setMuted, updateAudio, playCountdownBeep, playLapBeep, playFanfare, playBump } from './audio.js';
import { createInput, attachInput, drivingInput, takeClick } from './input.js';
import { setupShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || (Date.now() % 2147483647));
const shot = params.get('shot');
const storedBest = Number(localStorage.getItem('emberisles.best') || 0) || null;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
resize();
window.addEventListener('resize', resize);

let race = createRace(seed, 'falcon');
if (storedBest) race.bestLap = storedBest;
const fx = createFx(seed);
const audio = createAudio();
const input = createInput();

let lastLight = 0;
let lastLapCount = 0;
let fanfarePlayed = false;

attachInput(input, canvas, (key) => {
  unlockAudio(audio);
  if (key === 'm') { setMuted(audio, !audio.muted); return; }
  if (key === 'p' && race.screen === SCREENS.RACE) { race.paused = !race.paused; return; }
  if (key === 'enter' || key === ' ') {
    if (race.screen === SCREENS.TITLE) startCountdown(race);
    else if (race.screen === SCREENS.RESULTS) restartRace(race.carDef.id);
  }
});

function restartRace(carId) {
  const keepBest = race.bestLap;
  race = createRace(seed + 1, carId);
  if (keepBest) race.bestLap = keepBest;
  startCountdown(race);
  fanfarePlayed = false;
  lastLapCount = 0;
}

function handleClicks() {
  const click = takeClick(input);
  if (!click || !race.ui) return;
  for (const b of race.ui) {
    if (click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) {
      unlockAudio(audio);
      if (b.action === 'start') startCountdown(race);
      else if (b.action === 'again') restartRace(race.carDef.id);
      else if (b.action === 'title') { race = createRace(seed + 2, race.carDef.id); }
      else if (b.action.startsWith('car:')) {
        const id = b.action.slice(4);
        const def = CARS.find((c) => c.id === id);
        if (def) {
          const keepBest = race.bestLap;
          race = createRace(seed + 3, id);
          if (keepBest) race.bestLap = keepBest;
        }
      }
      break;
    }
  }
}

if (shot) {
  setupShot(race, shot, seed);
  // A frozen scene still wants its tyre marks: run the effects forward from
  // the staged state so the hairpin shot carries its skid trail and smoke.
  if (shot === 'hairpin' || shot === 'play') {
    for (let i = 0; i < 50; i++) updateFx(fx, race, 1 / 60);
  }
}

let last = performance.now();
let acc = 0;
const STEP = 1 / 60;

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  handleClicks();
  const hover = input.mouse;
  if (!race.frozen && race.screen !== SCREENS.TITLE && race.screen !== SCREENS.RESULTS && !race.paused) {
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      stepRace(race, drivingInput(input), STEP);
      updateFx(fx, race, STEP);
    }
  } else if (race.screen === SCREENS.TITLE || race.screen === SCREENS.RESULTS) {
    updateFx(fx, race, dt);
  }
  // Sound cues on state changes.
  if (race.screen === SCREENS.COUNTDOWN && race.countdownLight !== lastLight) {
    lastLight = race.countdownLight;
    playCountdownBeep(audio, race.countdownLight);
  }
  if (race.screen === SCREENS.RACE) {
    if (race.lapTimes.length > lastLapCount) { lastLapCount = race.lapTimes.length; playLapBeep(audio); }
    updateAudio(audio, race.player.speed, race.player.drifting, true);
  } else {
    updateAudio(audio, 0, false, false);
  }
  if (race.screen === SCREENS.RESULTS && !fanfarePlayed) {
    fanfarePlayed = true;
    playFanfare(audio);
    if (race.bestLap && (!storedBest || race.bestLap < storedBest)) {
      localStorage.setItem('emberisles.best', String(race.bestLap));
    }
  }
  draw(ctx, race, fx, canvas.width, canvas.height, hover, now);
  if (shot && !window.__shotReady) {
    window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}

// Test + playtest handle: the live race, a way to redraw on demand, and the
// pause flag. The playtest drives the game through this, never by editing
// the DOM.
window.__game = {
  get screen() { return race.screen; },
  get race() { return race; },
  get player() { return race.player; },
  get paused() { return !!race.paused; },
};
window.__refresh = () => draw(ctx, race, fx, canvas.width, canvas.height, input.mouse, performance.now());

requestAnimationFrame(frame);
