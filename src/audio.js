// Sk8 Spl@ retro synth SFX — pure WebAudio, no audio files.
// AudioContext is created/resumed on the first user gesture (browser autoplay policy).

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

function tone({ type = 'square', f0 = 440, f1 = null, dur = 0.1, vol = 0.5, delay = 0, attack = 0.005 }) {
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
function noise({ dur = 0.1, vol = 0.4, delay = 0, hp = 800, lp = 8000, f1 = null }) {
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

const NOTE = { C4: 261.6, D4: 293.7, E4: 329.6, F4: 349.2, G4: 392, A4: 440, B4: 493.9, C5: 523.3, D5: 587.3, E5: 659.3, F5: 698.5, G5: 784, A5: 880, B5: 987.8, C6: 1046.5, E6: 1318.5, G6: 1568 };
function seq(notes, step, type = 'square', vol = 0.4) {
  notes.forEach((n, i) => { if (n) tone({ type, f0: NOTE[n] || n, dur: step * 0.9, vol, delay: i * step }); });
}

let lastGrind = 0;
export const sfx = {
  ollie() { tone({ type: 'square', f0: 220, f1: 660, dur: 0.12, vol: 0.35 }); noise({ dur: 0.04, vol: 0.25, hp: 2000 }); },
  land() { noise({ dur: 0.05, vol: 0.18, hp: 300, lp: 2000 }); },
  throw() { tone({ type: 'triangle', f0: 700, f1: 180, dur: 0.14, vol: 0.5 }); noise({ dur: 0.06, vol: 0.15, hp: 1500 }); },
  splat() { noise({ dur: 0.18, vol: 0.45, hp: 400, lp: 3500, f1: 120 }); tone({ type: 'square', f0: 300, f1: 60, dur: 0.16, vol: 0.3 }); },
  bounce() { tone({ type: 'square', f0: 180, f1: 120, dur: 0.04, vol: 0.12 }); },
  token() { tone({ type: 'square', f0: 988, dur: 0.06, vol: 0.3 }); tone({ type: 'square', f0: 1319, dur: 0.12, vol: 0.3, delay: 0.06 }); },
  powerup() { seq(['C5', 'E5', 'G5', 'C6', 'E6', 'G6'], 0.07, 'square', 0.3); },
  bump() { tone({ type: 'square', f0: 140, f1: 70, dur: 0.08, vol: 0.4 }); },
  brk() { noise({ dur: 0.22, vol: 0.5, hp: 600, lp: 5000 }); tone({ type: 'square', f0: 200, f1: 50, dur: 0.15, vol: 0.25 }); },
  checkpoint() { seq(['G4', 'C5', 'E5', 'G5'], 0.08, 'triangle', 0.5); },
  hurt() { tone({ type: 'sawtooth', f0: 400, f1: 80, dur: 0.35, vol: 0.35 }); },
  die() { seq(['E5', 'D5', 'C5', 'A4', 'F4', 'C4'], 0.1, 'square', 0.3); },
  launch() { tone({ type: 'square', f0: 300, f1: 1200, dur: 0.25, vol: 0.3 }); },
  skid() { noise({ dur: 0.12, vol: 0.15, hp: 2500 }); },
  select() { tone({ type: 'square', f0: 660, dur: 0.05, vol: 0.25 }); },
  start() { seq(['C5', 'G5', 'C6'], 0.07, 'square', 0.3); },
  pause() { tone({ type: 'triangle', f0: 500, f1: 300, dur: 0.1, vol: 0.4 }); },
  grindTick() {
    const now = performance.now();
    if (now - lastGrind < 70) return;
    lastGrind = now;
    noise({ dur: 0.05, vol: 0.12, hp: 3000 + Math.random() * 3000 });
    tone({ type: 'sawtooth', f0: 1800 + Math.random() * 1200, f1: 900, dur: 0.04, vol: 0.06 });
  },
  win() {
    seq(['C5', 'C5', 'C5', 'C5', 'G4', 'A4', 'C5', null, 'A4', 'C5'], 0.11, 'square', 0.3);
    seq(['C4', null, 'C4', null, 'E4', null, 'E4', null, 'F4', 'E4'], 0.11, 'triangle', 0.5);
  },
  gameover() { seq(['C5', 'G4', 'E4', 'C4'], 0.18, 'triangle', 0.5); },
};
export function grindStop() { grindNodes = null; }
