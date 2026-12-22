// Tiny Web Audio retro arcade synth for SK8 SPL@ (zero external audio files needed)
let ctx = null;
let muted = false;

function ensure() {
  if (muted) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function unlockAudio() { ensure(); }
export function toggleMute() { muted = !muted; if (muted) grindStop(); return muted; }
export function isMuted() { return muted; }

function tone({ type = 'square', f0 = 440, f1 = null, dur = 0.1, vol = 0.4, delay = 0 }) {
  const c = ensure();
  if (!c) return;
  const now = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, now);
  if (f1 != null) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + dur);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(vol * 0.28, now + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  o.connect(g); g.connect(c.destination);
  o.start(now); o.stop(now + dur + 0.02);
}

function noise({ dur = 0.12, vol = 0.35, hp = 400, lp = 4000, delay = 0 }) {
  const c = ensure();
  if (!c) return;
  const now = c.currentTime + delay;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const fhp = c.createBiquadFilter(); fhp.type = 'highpass'; fhp.frequency.value = hp;
  const flp = c.createBiquadFilter(); flp.type = 'lowpass'; flp.frequency.value = lp;
  const g = c.createGain();
  g.gain.setValueAtTime(vol * 0.28, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  src.connect(fhp); fhp.connect(flp); flp.connect(g); g.connect(c.destination);
  src.start(now);
}

// Continuous subtle rail-grind loop
let grindNode = null;
export function grindStart() {
  if (grindNode || muted) return;
  const c = ensure();
  if (!c) return;
  const len = Math.floor(c.sampleRate * 0.4);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 3;
  const g = c.createGain(); g.gain.value = 0.06;
  src.connect(bp); bp.connect(g); g.connect(c.destination);
  src.start();
  grindNode = { src, g };
}
export function grindStop() {
  if (!grindNode) return;
  try { grindNode.src.stop(); } catch {}
  grindNode = null;
}

let lastBlipAt = 0;

const sfxBank = {
  ollie() { tone({ type: 'square', f0: 190, f1: 520, dur: 0.13, vol: 0.35 }); },
  land() { noise({ dur: 0.06, vol: 0.28, hp: 80, lp: 900 }); },
  token() { tone({ type: 'triangle', f0: 880, f1: 1320, dur: 0.07, vol: 0.35 }); tone({ type: 'triangle', f0: 1320, dur: 0.09, vol: 0.3, delay: 0.05 }); },
  block() { tone({ type: 'square', f0: 260, f1: 540, dur: 0.09, vol: 0.35 }); },
  splat() { noise({ dur: 0.11, vol: 0.35, hp: 500, lp: 3500 }); tone({ type: 'sawtooth', f0: 360, f1: 110, dur: 0.12, vol: 0.3 }); },
  stomp() { tone({ type: 'square', f0: 420, f1: 120, dur: 0.11, vol: 0.42 }); noise({ dur: 0.06, vol: 0.25, hp: 200, lp: 1800 }); },
  trick() { [523, 659, 784, 1046].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.08, vol: 0.32, delay: i * 0.045 })); },
  hurt() { tone({ type: 'sawtooth', f0: 220, f1: 68, dur: 0.26, vol: 0.45 }); },
  ui() { tone({ type: 'square', f0: 660, dur: 0.05, vol: 0.22 }); },
  typeBlip(pitch = 720) {
    const now = performance.now();
    if (now - lastBlipAt < 45) return;
    lastBlipAt = now;
    tone({ type: 'square', f0: pitch + ((Math.random() * 60) | 0), dur: 0.025, vol: 0.14 });
  },
  win() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone({ type: 'square', f0: f, dur: 0.16, vol: 0.32, delay: i * 0.09 })); },
  over() { [392, 349, 311, 261].forEach((f, i) => tone({ type: 'sawtooth', f0: f, dur: 0.18, vol: 0.35, delay: i * 0.15 })); },
  // Level 1 Cutscene SFX
  powerOut() { tone({ type: 'sawtooth', f0: 420, f1: 48, dur: 0.55, vol: 0.42 }); },
  voidRift() { tone({ type: 'sawtooth', f0: 65, f1: 185, dur: 0.7, vol: 0.36 }); noise({ dur: 0.5, vol: 0.25, hp: 180, lp: 1400 }); },
  prismShatter() { noise({ dur: 0.35, vol: 0.5, hp: 1200, lp: 9000 }); [1318, 988, 659, 330, 140].forEach((f, i) => tone({ type: 'square', f0: f, f1: f * 0.5, dur: 0.16, vol: 0.32, delay: i * 0.045 })); },
  colourDrain() { tone({ type: 'triangle', f0: 540, f1: 68, dur: 0.85, vol: 0.38 }); },
  sludgeSpawn() { tone({ type: 'sawtooth', f0: 95, f1: 220, dur: 0.18, vol: 0.3 }); noise({ dur: 0.12, vol: 0.22, hp: 300, lp: 1500 }); },
  spotlight() { tone({ type: 'triangle', f0: 440, f1: 880, dur: 0.22, vol: 0.32 }); },
  // Level 2 SFX (Midnight City & The Grind Reaper)
  metalScrape() { noise({ dur: 0.32, vol: 0.38, hp: 1600, lp: 6400 }); tone({ type: 'sawtooth', f0: 320, f1: 140, dur: 0.3, vol: 0.32 }); },
  railShatter() { noise({ dur: 0.28, vol: 0.48, hp: 500, lp: 4200 }); [260, 190, 120, 75].forEach((f, i) => tone({ type: 'sawtooth', f0: f, f1: f * 0.6, dur: 0.14, vol: 0.38, delay: i * 0.04 })); },
  chasmCrumble() { noise({ dur: 0.4, vol: 0.42, hp: 140, lp: 1200 }); tone({ type: 'sawtooth', f0: 110, f1: 42, dur: 0.38, vol: 0.36 }); },
  worldRestoreChime() { [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.22, vol: 0.34, delay: i * 0.075 })); },
  sludgeMelt() { tone({ type: 'sawtooth', f0: 280, f1: 55, dur: 0.45, vol: 0.34 }); noise({ dur: 0.35, vol: 0.24, hp: 300, lp: 1800 }); },
  reaperRoar() { tone({ type: 'sawtooth', f0: 130, f1: 52, dur: 0.55, vol: 0.44 }); noise({ dur: 0.45, vol: 0.3, hp: 200, lp: 1500 }); },
  // Level 3 SFX (Camp Weird & Timber Terror)
  axeThwock() { noise({ dur: 0.22, vol: 0.48, hp: 180, lp: 2400 }); tone({ type: 'sawtooth', f0: 165, f1: 52, dur: 0.22, vol: 0.46 }); },
  treeCrash() { noise({ dur: 0.48, vol: 0.45, hp: 100, lp: 1600 }); tone({ type: 'sawtooth', f0: 120, f1: 38, dur: 0.45, vol: 0.4 }); },
  logRumble() { noise({ dur: 0.16, vol: 0.28, hp: 60, lp: 420 }); tone({ type: 'triangle', f0: 95, f1: 65, dur: 0.15, vol: 0.25 }); },
  threeKnocks() { tone({ type: 'triangle', f0: 280, f1: 140, dur: 0.09, vol: 0.48 }); noise({ dur: 0.05, vol: 0.32, hp: 250, lp: 1600 }); },
  mushroomBoing() { tone({ type: 'triangle', f0: 180, f1: 640, dur: 0.18, vol: 0.42 }); tone({ type: 'square', f0: 320, f1: 720, dur: 0.12, vol: 0.2, delay: 0.04 }); },
  forestRestoreChime() { [440, 554, 659, 880, 1109, 1318].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.24, vol: 0.35, delay: i * 0.08 })); },
  // Restored gameplay SFX (dropped in the Level 3 audio rewrite; splatThrow crash = QA B-1)
  splatThrow() { tone({ type: 'triangle', f0: 660, f1: 240, dur: 0.09, vol: 0.38 }); noise({ dur: 0.05, vol: 0.18, hp: 1200 }); },
  splatHit() { tone({ type: 'sawtooth', f0: 320, f1: 90, dur: 0.13, vol: 0.4 }); noise({ dur: 0.09, vol: 0.32, hp: 600, lp: 3500 }); },
  mega() { [523, 659, 784, 1046].forEach((f, i) => tone({ type: 'square', f0: f, dur: 0.09, vol: 0.32, delay: i * 0.055 })); },
  brick() { noise({ dur: 0.11, vol: 0.38, hp: 400, lp: 2800 }); tone({ type: 'sawtooth', f0: 140, f1: 55, dur: 0.11, vol: 0.35 }); },
  checkpoint() { [587, 784, 988, 1175].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.11, vol: 0.38, delay: i * 0.065 })); },
  boost() { tone({ type: 'sawtooth', f0: 240, f1: 880, dur: 0.18, vol: 0.38 }); noise({ dur: 0.15, vol: 0.28, hp: 1400 }); },
  // Level 4: Deep Cosmic Orbit & Captain Glitch SFX
  glitchReset() { noise({ dur: 0.16, vol: 0.36, hp: 900, lp: 4200 }); [520, 310, 180, 95].forEach((f, i) => tone({ type: 'sawtooth', f0: f, f1: f * 0.65, dur: 0.06, vol: 0.34, delay: i * 0.04 })); },
  crtBuzz() { tone({ type: 'sawtooth', f0: 118, f1: 112, dur: 0.24, vol: 0.3 }); noise({ dur: 0.18, vol: 0.2, hp: 1600, lp: 4800 }); },
  undoRewind() { [220, 330, 495, 740].forEach((f, i) => tone({ type: 'square', f0: f, f1: f * 1.25, dur: 0.055, vol: 0.3, delay: i * 0.038 })); },
  starZip() { [587, 784, 988, 1175, 1568].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.08, vol: 0.34, delay: i * 0.04 })); },
  clockDing() { tone({ type: 'sine', f0: 880, f1: 876, dur: 0.55, vol: 0.45 }); tone({ type: 'triangle', f0: 1320, dur: 0.38, vol: 0.25, delay: 0.02 }); },
  orbitRestoreChime() { [523, 659, 784, 988, 1046, 1318, 1568].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.16, vol: 0.36, delay: i * 0.07 })); },
  grindStart,
  grindStop,
};

// Safety guard: a missing/unknown sound must never throw (an exception inside the
// requestAnimationFrame loop freezes the canvas). Unknown names become silent no-ops.
const noopSfx = () => {};
const warnedSfx = new Set();
const guardedSfx = new Proxy(sfxBank, {
  get(target, prop, recv) {
    const v = Reflect.get(target, prop, recv);
    if (v !== undefined || typeof prop !== 'string') return v;
    if (!warnedSfx.has(prop)) { warnedSfx.add(prop); try { console.debug('SK8 SPL@ missing sfx:', prop); } catch {} }
    return noopSfx;
  },
});
export const sfx = guardedSfx;
