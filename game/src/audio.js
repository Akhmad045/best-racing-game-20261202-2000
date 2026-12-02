// Procedural WebAudio: an engine hum that rises with speed, a skid hiss,
// countdown beeps and a finish fanfare. No audio files — every sound is
// synthesised, so the game ships no samples and needs no network.
import { AUDIO } from './config.js';
import { clamp, lerp } from './random.js';

export function createAudio() {
  return { ctx: null, engine: null, engineGain: null, skid: null, skidGain: null, muted: false, started: false };
}

function ensure(audio) {
  if (audio.ctx) return true;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    audio.ctx = new AC();
    // Engine: two detuned sawtooths through a low-pass filter.
    audio.engine = audio.ctx.createOscillator();
    audio.engine.type = 'sawtooth';
    const engine2 = audio.ctx.createOscillator();
    engine2.type = 'square';
    const filter = audio.ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    audio.engineGain = audio.ctx.createGain();
    audio.engineGain.gain.value = 0;
    const g2 = audio.ctx.createGain(); g2.gain.value = 0.4;
    audio.engine.connect(filter); engine2.connect(g2); g2.connect(filter);
    filter.connect(audio.engineGain); audio.engineGain.connect(audio.ctx.destination);
    audio.engine.frequency.value = AUDIO.engineBase;
    engine2.frequency.value = AUDIO.engineBase * 0.5;
    audio.engine.start(); engine2.start();
    audio.engine2 = engine2;
    // Skid: looped noise through a band-pass.
    const len = audio.ctx.sampleRate * 0.5;
    const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    audio.skid = audio.ctx.createBufferSource();
    audio.skid.buffer = buf; audio.skid.loop = true;
    const band = audio.ctx.createBiquadFilter();
    band.type = 'bandpass'; band.frequency.value = AUDIO.skidCutoff; band.Q.value = 0.8;
    audio.skidGain = audio.ctx.createGain(); audio.skidGain.gain.value = 0;
    audio.skid.connect(band); band.connect(audio.skidGain); audio.skidGain.connect(audio.ctx.destination);
    audio.skid.start();
    return true;
  } catch {
    return false;
  }
}

export function unlockAudio(audio) {
  if (ensure(audio) && audio.ctx.state === 'suspended') audio.ctx.resume();
  audio.started = true;
}

export function setMuted(audio, muted) {
  audio.muted = muted;
  if (audio.ctx) audio.ctx.suspend();
  if (!muted && audio.ctx) audio.ctx.resume();
}

// Called every frame while racing: engine pitch follows speed, skid gain
// follows the slide.
export function updateAudio(audio, speed, drifting, racing) {
  if (!audio.ctx || audio.muted || !audio.started) return;
  const t = audio.ctx.currentTime;
  const f = clamp(Math.abs(speed) / 525, 0, 1);
  const freq = lerp(AUDIO.engineBase, AUDIO.engineTop, f);
  audio.engine.frequency.setTargetAtTime(freq, t, 0.06);
  audio.engine2.frequency.setTargetAtTime(freq * 0.5, t, 0.06);
  audio.engineGain.gain.setTargetAtTime(racing ? 0.05 + f * 0.05 : 0, t, 0.1);
  audio.skidGain.gain.setTargetAtTime(drifting && racing ? 0.06 : 0, t, 0.05);
}

function beep(audio, freq, dur, when = 0, type = 'sine', vol = 0.18) {
  if (!audio.ctx || audio.muted) return;
  const t = audio.ctx.currentTime + when;
  const o = audio.ctx.createOscillator();
  o.type = type; o.frequency.value = freq;
  const g = audio.ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(audio.ctx.destination);
  o.start(t); o.stop(t + dur + 0.05);
}

export function playCountdownBeep(audio, light) {
  if (!ensure(audio)) return;
  beep(audio, light === 4 ? 880 : 440, light === 4 ? 0.5 : 0.18, 0, 'sine', light === 4 ? 0.22 : 0.15);
}

export function playLapBeep(audio) {
  if (!ensure(audio)) return;
  beep(audio, 660, 0.15); beep(audio, 880, 0.25, 0.12);
}

export function playFanfare(audio) {
  if (!ensure(audio)) return;
  const notes = [523, 659, 784, 1047];
  notes.forEach((n, i) => beep(audio, n, 0.35, i * 0.14, 'triangle', 0.2));
}

export function playBump(audio) {
  if (!ensure(audio)) return;
  beep(audio, 110, 0.12, 0, 'square', 0.1);
}
