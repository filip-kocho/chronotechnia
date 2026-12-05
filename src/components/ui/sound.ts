/**
 * Designer requests 2026-12-04 ("feel like a real board game"; "adapt sounds on actions"): table sounds,
 * synthesised with WebAudio so no audio files are needed. Every action has its own sound — ratchet ticks pitched
 * per wheel, a wooden clack when a worker lands, card swishes and flips, coins on an exchange — and what an action
 * achieves is heard too: a bell for Temporal Restoration, an arpeggio for a completed Project or an Achievement, a
 * low gong for a Fracture, a fanfare at the end. Off when the player mutes it (remembered per browser), and silent
 * where WebAudio is missing (tests, old browsers). The background music (music.ts) shares this audio context.
 */
import type { Command, GameState } from '../../game/types/game';

const KEY = 'chronotechnia.sound.v1';

let ctx: AudioContext | null = null;
let sfxBus: GainNode | null = null;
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
  // Sounds already scheduled (a bot turn is queued seconds ahead) must stop too: cut their bus off the speakers.
  if (m) silenceScheduled();
  announceAudioChange();
}

function silenceScheduled() {
  if (!sfxBus) return;
  sfxBus.disconnect();
  sfxBus = null;
}

/** Lets every set of audio buttons on the page show the same state. */
export const AUDIO_CHANGE_EVENT = 'chronotechnia:audio';
export function announceAudioChange() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(AUDIO_CHANGE_EVENT));
}

// Development: a code reload must not leave the old audio running out of reach of the buttons.
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    silenceScheduled();
    void ctx?.close();
    ctx = null;
  });
}

/** The shared audio context (created on first use; null where WebAudio is missing). */
export function audioContext(): AudioContext | null {
  const g = globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const AC = g.AudioContext ?? g.webkitAudioContext;
  if (!AC) return null;
  try {
    ctx ??= new AC();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function audio(): AudioContext | null {
  if (muted) return null;
  const c = audioContext();
  if (c) preload(c);
  return c;
}

/**
 * Designer request 2026-12-05: real recordings for the table — Kenney's Casino Audio and RPG Sound Pack (CC0, see
 * public/audio/CREDITS.txt). Each sound picks one of its variants at random with a slight pitch change, so repeats
 * never sound mechanical. Until a file has loaded (or where it cannot be decoded) the synthesised sound plays.
 */
const SFX_BASE = `${import.meta.env.BASE_URL}audio/sfx/`;
const SAMPLES = {
  lay: ['chip-lay-1', 'chip-lay-2', 'chip-lay-3'],
  stack: ['chips-stack-1', 'chips-stack-2'],
  handle: ['chips-handle-1'],
  slide: ['card-slide-1', 'card-slide-2', 'card-slide-3', 'card-slide-4'],
  place: ['card-place-1', 'card-place-2', 'card-place-3'],
  shuffle: ['card-shuffle'],
  coins: ['handleCoins', 'handleCoins2', 'chips-collide-1', 'chips-collide-2'],
  click: ['metalClick'],
  latch: ['metalLatch'],
  knock: ['bookPlace1'],
  page: ['bookFlip2'],
  book: ['bookOpen'],
} as const;
type SampleGroup = keyof typeof SAMPLES;

const buffers = new Map<string, AudioBuffer>();
let preloading = false;
function preload(c: AudioContext) {
  if (preloading || typeof fetch === 'undefined') return;
  preloading = true;
  for (const name of new Set(Object.values(SAMPLES).flat())) {
    fetch(`${SFX_BASE}${name}.ogg`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.statusText))))
      .then((b) => c.decodeAudioData(b))
      .then((buf) => void buffers.set(name, buf))
      .catch(() => {
        /* the synthesised sound stays in use */
      });
  }
}

/** Play one variant of a recorded sound; false when none is loaded (the caller then synthesises). */
function sample(c: AudioContext, group: SampleGroup, at: number, gain = 1, rate = 1): boolean {
  const names = SAMPLES[group];
  const name = names[Math.floor(Math.random() * names.length)]!;
  const buf = buffers.get(name) ?? names.map((n) => buffers.get(n)).find(Boolean);
  if (!buf) return false;
  const src = c.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate * (0.96 + Math.random() * 0.08);
  const g = c.createGain();
  g.gain.value = gain;
  src.connect(g).connect(out(c));
  src.start(at);
  return true;
}

/** Effects go through one bus with a gentle compressor so stacked sounds never clip. */
function out(c: AudioContext): AudioNode {
  if (!sfxBus) {
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    sfxBus = c.createGain();
    sfxBus.gain.value = 0.85;
    sfxBus.connect(comp).connect(c.destination);
  }
  return sfxBus;
}

const noiseCache = new Map<number, AudioBuffer>();
function noise(c: AudioContext, seconds: number): AudioBuffer {
  const len = Math.max(1, Math.floor(c.sampleRate * seconds));
  const hit = noiseCache.get(len);
  if (hit) return hit;
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  noiseCache.set(len, buf);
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
  src.connect(f).connect(g).connect(out(c));
  src.start(at);
  src.stop(at + dur);
}

function tone(c: AudioContext, at: number, freq: number, dur: number, gain: number, type: OscillatorType = 'sine', glideTo?: number) {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, at + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(out(c));
  o.start(at);
  o.stop(at + dur + 0.02);
}

/** A struck bell: a fundamental with inharmonic partials. */
function bell(c: AudioContext, at: number, freq: number, gain: number, dur = 1.6) {
  tone(c, at, freq, dur, gain);
  tone(c, at, freq * 2.76, dur * 0.45, gain * 0.35);
  tone(c, at, freq * 5.4, dur * 0.2, gain * 0.15);
}

/** A noise sweep (a card sliding, a mechanism releasing). */
function sweep(c: AudioContext, at: number, from: number, to: number, dur: number, gain: number, q = 1.2) {
  const src = c.createBufferSource();
  src.buffer = noise(c, dur);
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = q;
  f.frequency.setValueAtTime(from, at);
  f.frequency.exponentialRampToValueAtTime(to, at + dur * 0.85);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + dur * 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(out(c));
  src.start(at);
  src.stop(at + dur);
}

const now = (c: AudioContext, delay: number) => c.currentTime + delay;

/** A wooden token set down on cardboard: a knock and a soft thump. */
export function playClack(delay = 0) {
  const c = audio();
  if (!c) return;
  const t = now(c, delay);
  if (sample(c, 'lay', t, 0.9)) return;
  burst(c, t, { freq: 1900, q: 3, dur: 0.05, gain: 0.45 });
  tone(c, t, 190, 0.09, 0.3, 'triangle', 120);
  burst(c, t + 0.05, { freq: 2300, q: 4, dur: 0.03, gain: 0.1 });
}

/** A token placed on a card in the Laboratory: lighter, on paper. */
export function playPlace(delay = 0) {
  const c = audio();
  if (!c) return;
  const t = now(c, delay);
  if (sample(c, 'stack', t, 0.75)) return;
  burst(c, t, { freq: 1400, q: 2, dur: 0.06, gain: 0.3 });
  tone(c, t, 240, 0.07, 0.18, 'triangle', 170);
}

/** Wheel pitch: the Gate wheel is small and bright, the Future ring large and deep. */
const WHEEL_PITCH: Record<string, number> = { gate: 4200, profession: 3400, future: 2500 };
/** The same, as a playback rate for the recorded click. */
const WHEEL_RATE: Record<string, number> = { gate: 1.25, profession: 1, future: 0.78 };

/** A ratchet: one click per notch, then the gear settles into its detent. */
export function playTicks(notches = 1, delay = 0, mechanism = 'gate') {
  const c = audio();
  if (!c) return;
  const p = WHEEL_PITCH[mechanism] ?? 3400;
  const n = Math.min(notches, 8);
  const rate = WHEEL_RATE[mechanism] ?? 1;
  if (buffers.has('metalClick')) {
    for (let i = 0; i < n; i++) sample(c, 'click', now(c, delay + i * 0.11), 0.7, rate);
    sample(c, 'latch', now(c, delay + n * 0.11), 0.35, rate);
    return;
  }
  for (let i = 0; i < n; i++) {
    const t = now(c, delay + i * 0.085);
    burst(c, t, { freq: p, q: 8, dur: 0.025, gain: 0.32 });
    tone(c, t, p / 4, 0.03, 0.05, 'square');
  }
  const end = now(c, delay + n * 0.085);
  tone(c, end, p / 22, 0.12, 0.2, 'triangle', p / 30);
}

/** A card slid off a deck. */
export function playSwish(delay = 0) {
  const c = audio();
  if (!c) return;
  if (sample(c, 'slide', now(c, delay), 0.9)) return;
  sweep(c, now(c, delay), 800, 4200, 0.22, 0.22);
}

/** A card turned face up and laid down. */
export function playFlip(delay = 0) {
  const c = audio();
  if (!c) return;
  const t = now(c, delay);
  if (sample(c, 'place', t, 0.9)) return;
  sweep(c, t, 2600, 900, 0.12, 0.16, 2);
  burst(c, t + 0.11, { freq: 900, q: 1, dur: 0.05, gain: 0.28, type: 'lowpass' });
}

/** A market cleared and dealt again: a riffle. */
export function playRiffle(delay = 0) {
  const c = audio();
  if (!c) return;
  if (sample(c, 'shuffle', now(c, delay), 0.8)) return;
  for (let i = 0; i < 6; i++) burst(c, now(c, delay + i * 0.04), { freq: 2600 + i * 200, q: 3, dur: 0.035, gain: 0.18 });
  sweep(c, now(c, delay + 0.26), 900, 3800, 0.2, 0.16);
}

/** Two coins touching. */
export function playCoin(delay = 0) {
  const c = audio();
  if (!c) return;
  const t = now(c, delay);
  if (sample(c, 'coins', t, 0.8)) return;
  tone(c, t, 2637, 0.25, 0.1);
  tone(c, t, 3951, 0.18, 0.05);
  tone(c, t + 0.07, 3136, 0.3, 0.09);
}

/** Passing: a knuckle knock on the table. */
export function playKnock(delay = 0) {
  const c = audio();
  if (!c) return;
  if (sample(c, 'knock', now(c, delay), 0.8)) return;
  for (const d of [0, 0.14]) {
    const t = now(c, delay + d);
    tone(c, t, 140, 0.1, 0.3, 'sine', 90);
    burst(c, t, { freq: 600, q: 1, dur: 0.04, gain: 0.2, type: 'lowpass' });
  }
}

/** A worker called home: a spring releasing, then the clack. */
export function playRecall(delay = 0) {
  const c = audio();
  if (!c) return;
  if (!sample(c, 'handle', now(c, delay), 0.7)) sweep(c, now(c, delay), 3800, 700, 0.25, 0.14, 4);
  playClack(delay + 0.3);
}

/** A Mastery: a shimmering glissando. */
export function playShimmer(delay = 0) {
  const c = audio();
  if (!c) return;
  sample(c, 'book', now(c, delay), 0.6);
  [1318.5, 1568, 1975.5, 2349.3, 2637].forEach((f, i) => tone(c, now(c, delay + i * 0.05), f, 0.6, 0.05));
}

/** Temporal Restoration: a warm bell. */
export function playRestore(delay = 0) {
  const c = audio();
  if (!c) return;
  bell(c, now(c, delay), 587.3, 0.14);
  bell(c, now(c, delay + 0.12), 880, 0.1);
}

/** A completed Project or an Achievement: a rising arpeggio. */
export function playTriumph(delay = 0) {
  const c = audio();
  if (!c) return;
  [587.3, 740, 880, 1174.7].forEach((f, i) => bell(c, now(c, delay + i * 0.11), f, 0.09, 1.2));
}

/** A Temporal Fracture: a low, dull gong. */
export function playFracture(delay = 0) {
  const c = audio();
  if (!c) return;
  const t = now(c, delay);
  tone(c, t, 98, 1.2, 0.22, 'sine', 92);
  tone(c, t, 103.8, 1.1, 0.12, 'sine');
  burst(c, t, { freq: 300, q: 1, dur: 0.2, gain: 0.15, type: 'lowpass' });
}

/** The end of the game: a full chord. */
export function playFanfare(delay = 0) {
  const c = audio();
  if (!c) return;
  [293.7, 440, 587.3, 740, 880].forEach((f, i) => bell(c, now(c, delay + i * 0.09), f, 0.09, 2.6));
}

/** A move that is not allowed: a soft muted thud. */
export function playDenied(delay = 0) {
  const c = audio();
  if (!c) return;
  tone(c, now(c, delay), 160, 0.14, 0.18, 'triangle', 110);
}

/** Your turn again (after the bots): a small chime. */
export function playYourTurn(delay = 0) {
  const c = audio();
  if (!c) return;
  bell(c, now(c, delay), 1174.7, 0.07, 1);
  bell(c, now(c, delay + 0.16), 1568, 0.06, 1.2);
}

/** Sounds for a sequence of game commands, played in order like hands on the table. Returns their length (s). */
export function playCommands(cmds: Command[], start = 0): number {
  let d = start;
  for (const c of cmds) {
    switch (c.type) {
      case 'ROTATE':
        playTicks(c.notches, d, c.mechanism);
        d += Math.min(c.notches, 8) * 0.11 + 0.15;
        break;
      case 'MOVE_WORKER':
        if (c.to.zone === 'board') playClack(d + 0.12);
        else playPlace(d + 0.12);
        d += 0.25;
        break;
      case 'RECALIBRATE':
        playRecall(d);
        d += 0.4;
        break;
      case 'PASS_MOVEMENT':
        playKnock(d);
        d += 0.3;
        break;
      case 'DECIDE':
        playSwish(d);
        d += 0.22;
        break;
      case 'PLAY_FROM_HAND':
        playFlip(d);
        d += 0.2;
        break;
      case 'REFRESH_MARKET':
        playRiffle(d);
        d += 0.45;
        break;
      case 'EXCHANGE':
        playCoin(d);
        d += 0.14;
        break;
      case 'USE_MASTERY':
        playShimmer(d);
        d += 0.3;
        break;
    }
  }
  return d;
}

/** What the actions achieved, heard after them: Restoration, completions, Fractures, the end. */
export function playOutcome(before: GameState, after: GameState, delay = 0) {
  if (after.status === 'finished' && before.status !== 'finished') {
    playFanfare(delay);
    return;
  }
  const fresh = after.log.length > before.log.length ? after.log.slice(before.log.length) : [];
  let d = delay;
  if (fresh.some((e) => e.kind === 'complete' || e.kind === 'achievement')) {
    playTriumph(d);
    d += 0.5;
  }
  if (after.temporalRestoration > before.temporalRestoration) {
    playRestore(d);
    d += 0.3;
  }
  if (fresh.some((e) => e.kind === 'tf' && /\+\d+ TF/.test(e.text))) playFracture(d);
}

/** One call for the store: the commands, then their outcome. Returns roughly how long it all takes (s). */
export function playTurnSounds(before: GameState, after: GameState, cmds: Command[]): number {
  const d = playCommands(cmds);
  playOutcome(before, after, d + 0.1);
  return d + 0.6;
}

/** Start loading the recorded sounds early (call on the first click), so even the first action uses them. */
export function primeSounds() {
  if (muted) return;
  const c = audioContext();
  if (c) preload(c);
}
