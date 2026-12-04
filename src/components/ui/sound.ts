/**
 * Designer request 2026-12-04 ("feel like a real board game"): table sounds, synthesised with WebAudio so no
 * audio files are needed — a wooden clack when a worker lands, ratchet ticks when a wheel turns, a swish when a
 * card is taken or played, a coin clink on an exchange. Off when the player mutes it (remembered per browser),
 * and silent where WebAudio is missing (tests, old browsers).
 */
const KEY = 'chronotechnia.sound.v1';

let ctx: AudioContext | null = null;
let muted = (() => {
  try {
    return localStorage.getItem(KEY) === 'off';
  } catch {
    return false;
  }
})();

export function isMuted() {
  return muted;
}

export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem(KEY, m ? 'off' : 'on');
  } catch {
    /* preference only */
  }
}

function audio(): AudioContext | null {
  if (muted) return null;
  const AC = (globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
    ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  try {
    ctx ??= new AC();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function noise(c: AudioContext, seconds: number): AudioBuffer {
  const buf = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * seconds)), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

/** A short filtered noise burst with an exponential decay. */
function burst(c: AudioContext, at: number, { freq, q, dur, gain, type = 'bandpass' }: { freq: number; q: number; dur: number; gain: number; type?: BiquadFilterType }) {
  const src = c.createBufferSource();
  src.buffer = noise(c, dur);
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start(at);
  src.stop(at + dur);
}

function tone(c: AudioContext, at: number, freq: number, dur: number, gain: number, type: OscillatorType = 'sine') {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(c.destination);
  o.start(at);
  o.stop(at + dur + 0.02);
}

/** A wooden token set down on cardboard: a knock and a soft thump. */
export function playClack(delay = 0) {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + delay;
  burst(c, t, { freq: 1900, q: 3, dur: 0.05, gain: 0.5 });
  tone(c, t, 180, 0.09, 0.35, 'triangle');
  burst(c, t + 0.045, { freq: 2300, q: 4, dur: 0.03, gain: 0.12 });
}

/** A ratchet: one click per notch. */
export function playTicks(notches = 1, delay = 0) {
  const c = audio();
  if (!c) return;
  for (let i = 0; i < Math.min(notches, 8); i++) {
    const t = c.currentTime + delay + i * 0.085;
    burst(c, t, { freq: 3800, q: 8, dur: 0.025, gain: 0.35 });
    tone(c, t, 900, 0.03, 0.06, 'square');
  }
}

/** A card slid off a deck. */
export function playSwish(delay = 0) {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + delay;
  const src = c.createBufferSource();
  src.buffer = noise(c, 0.22);
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 1.2;
  f.frequency.setValueAtTime(800, t);
  f.frequency.exponentialRampToValueAtTime(4200, t + 0.18);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.22, t + 0.05);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
  src.connect(f).connect(g).connect(c.destination);
  src.start(t);
  src.stop(t + 0.22);
}

/** Two coins touching. */
export function playCoin(delay = 0) {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + delay;
  tone(c, t, 2637, 0.25, 0.12);
  tone(c, t, 3951, 0.18, 0.06);
  tone(c, t + 0.07, 3136, 0.3, 0.1);
}

/** Sounds for a sequence of game commands, played in order like hands on the table. */
export function playCommands(cmds: { type: string; notches?: number }[]) {
  let d = 0;
  for (const c of cmds) {
    if (c.type === 'ROTATE') {
      playTicks(c.notches ?? 1, d);
      d += Math.min(c.notches ?? 1, 8) * 0.085 + 0.08;
    } else if (c.type === 'MOVE_WORKER' || c.type === 'RECALIBRATE') {
      playClack(d + 0.12);
      d += 0.25;
    } else if (c.type === 'DECIDE' || c.type === 'PLAY_FROM_HAND' || c.type === 'REFRESH_MARKET') {
      playSwish(d);
      d += 0.2;
    } else if (c.type === 'EXCHANGE') {
      playCoin(d);
      d += 0.12;
    }
  }
}
