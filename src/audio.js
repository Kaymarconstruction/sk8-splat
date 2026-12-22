// Sk8 Spl@ retro synth SFX — pure WebAudio, zero external files.
let ctx = null;
let master = null;
let muted = false;
let grindNodes = null;

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.35;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function unlockAudio() { ensure(); }
export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.35; grindStop(); }
export function isMuted() { return muted; }
export function toggleMute() { setMuted(!muted); return muted; }

function tone({ type = 'square', f0 = 440, f1 = null, dur = 0.1, vol = 0.45, delay = 0, attack = 0.005 }) {
  if (!ensure() || muted) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 != null) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.02);
}

let noiseBuf = null;
function noise({ dur = 0.1, vol = 0.35, delay = 0, hp = 800, lp = 8000, f1 = null }) {
  if (!ensure() || muted) return;
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = ctx.currentTime + delay;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const h = ctx.createBiquadFilter(); h.type = 'highpass'; h.frequency.setValueAtTime(hp, t);
  if (f1) h.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = lp;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(h); h.connect(l); l.connect(g); g.connect(master);
  s.start(t); s.stop(t + dur + 0.02);
}

export function grindStart() {
  if (!ensure() || muted || grindNodes) return;
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 3.2;
  const g = ctx.createGain(); g.gain.value = 0.16;
  s.connect(bp); bp.connect(g); g.connect(master);
  s.start();
  grindNodes = { s, g };
}

export function grindStop() {
  if (!grindNodes) return;
  try { grindNodes.s.stop(); } catch {}
  grindNodes = null;
}

export const sfx = {
  ollie() { tone({ type: 'square', f0: 210, f1: 580, dur: 0.11, vol: 0.35 }); noise({ dur: 0.04, vol: 0.18, hp: 1800 }); },
  land() { noise({ dur: 0.045, vol: 0.16, hp: 200, lp: 1200 }); },
  splatThrow() { tone({ type: 'triangle', f0: 660, f1: 240, dur: 0.09, vol: 0.38 }); noise({ dur: 0.05, vol: 0.18, hp: 1200 }); },
  splatHit() { tone({ type: 'sawtooth', f0: 320, f1: 90, dur: 0.13, vol: 0.4 }); noise({ dur: 0.09, vol: 0.32, hp: 600, lp: 3500 }); },
  stomp() { tone({ type: 'square', f0: 180, f1: 520, dur: 0.1, vol: 0.4 }); },
  token() { tone({ type: 'square', f0: 988, dur: 0.05, vol: 0.28 }); tone({ type: 'square', f0: 1318, dur: 0.09, vol: 0.28, delay: 0.045 }); },
  mega() { [523, 659, 784, 1046].forEach((f, i) => tone({ type: 'square', f0: f, dur: 0.09, vol: 0.32, delay: i * 0.055 })); },
  brick() { noise({ dur: 0.11, vol: 0.38, hp: 400, lp: 2800 }); tone({ type: 'sawtooth', f0: 140, f1: 55, dur: 0.11, vol: 0.35 }); },
  checkpoint() { [587, 784, 988, 1175].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.11, vol: 0.38, delay: i * 0.065 })); },
  hurt() { tone({ type: 'sawtooth', f0: 260, f1: 75, dur: 0.24, vol: 0.45 }); noise({ dur: 0.18, vol: 0.3, hp: 300, lp: 2200 }); },
  trick() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone({ type: 'square', f0: f, dur: 0.07, vol: 0.3, delay: i * 0.04 })); },
  boost() { tone({ type: 'sawtooth', f0: 240, f1: 880, dur: 0.18, vol: 0.38 }); noise({ dur: 0.15, vol: 0.28, hp: 1400 }); },
  ui() { tone({ type: 'square', f0: 660, f1: 880, dur: 0.05, vol: 0.22 }); },
  win() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone({ type: 'square', f0: f, dur: i === 5 ? 0.28 : 0.09, vol: 0.34, delay: i * 0.09 })); },
  over() { [392, 349, 311, 261].forEach((f, i) => tone({ type: 'sawtooth', f0: f, dur: 0.18, vol: 0.35, delay: i * 0.15 })); },
  // Issue 1 Cutscene SFX
  powerOut() { tone({ type: 'sawtooth', f0: 420, f1: 48, dur: 0.55, vol: 0.42 }); },
  voidRift() { tone({ type: 'sawtooth', f0: 65, f1: 185, dur: 0.7, vol: 0.36 }); noise({ dur: 0.5, vol: 0.25, hp: 180, lp: 1400 }); },
  prismShatter() { noise({ dur: 0.35, vol: 0.5, hp: 1200, lp: 9000 }); [1318, 988, 659, 330, 140].forEach((f, i) => tone({ type: 'square', f0: f, f1: f * 0.5, dur: 0.16, vol: 0.32, delay: i * 0.045 })); },
  colourDrain() { tone({ type: 'triangle', f0: 540, f1: 68, dur: 0.85, vol: 0.38 }); },
  sludgeSpawn() { tone({ type: 'sawtooth', f0: 95, f1: 220, dur: 0.18, vol: 0.3 }); noise({ dur: 0.12, vol: 0.22, hp: 300, lp: 1500 }); },
  spotlight() { tone({ type: 'triangle', f0: 440, f1: 880, dur: 0.22, vol: 0.32 }); },
  // Issue 2 SFX (Midnight City & The Grind Reaper)
  metalScrape() { noise({ dur: 0.32, vol: 0.38, hp: 1600, lp: 6400 }); tone({ type: 'sawtooth', f0: 320, f1: 140, dur: 0.3, vol: 0.32 }); },
  railShatter() { noise({ dur: 0.28, vol: 0.48, hp: 500, lp: 4200 }); [260, 190, 120, 75].forEach((f, i) => tone({ type: 'sawtooth', f0: f, f1: f * 0.6, dur: 0.14, vol: 0.38, delay: i * 0.04 })); },
  chasmCrumble() { noise({ dur: 0.4, vol: 0.42, hp: 140, lp: 1200 }); tone({ type: 'sawtooth', f0: 110, f1: 42, dur: 0.38, vol: 0.36 }); },
  worldRestoreChime() { [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.22, vol: 0.34, delay: i * 0.075 })); },
  sludgeMelt() { tone({ type: 'sawtooth', f0: 280, f1: 55, dur: 0.45, vol: 0.34 }); noise({ dur: 0.35, vol: 0.24, hp: 300, lp: 1800 }); },
  reaperRoar() { tone({ type: 'sawtooth', f0: 130, f1: 52, dur: 0.55, vol: 0.44 }); noise({ dur: 0.45, vol: 0.3, hp: 200, lp: 1500 }); },
  grindStart,
  grindStop,
};
