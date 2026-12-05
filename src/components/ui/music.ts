/**
 * Designer request 2026-12-04: calm ambient music that belongs to the game. Generated live with WebAudio (no
 * audio files): slow modal pads in D Dorian drifting through eight chords like a turning orrery, a low drone,
 * sparse music-box bells echoing into a starry reverb, and now and then a quiet clockwork tick-tock. Never the
 * same twice. On by default; the choice is remembered per browser. Browsers only allow sound after the player
 * has touched the page, so the music starts with the first click or key press.
 */
import { audioContext } from './sound';

const KEY = 'chronotechnia.music.v1';
const VOLUME = 0.2;
const CHORD_SECONDS = 11;

/** MIDI notes: four pad voices per chord, D Dorian. */
const CHORDS: number[][] = [
  [50, 57, 64, 65], // Dm9
  [46, 53, 57, 64], // B♭maj7♯11
  [41, 60, 64, 67], // Fmaj9
  [48, 55, 62, 64], // Cadd9
  [50, 57, 60, 65], // Dm7
  [43, 58, 62, 69], // Gm9
  [46, 53, 62, 65], // B♭maj7
  [45, 52, 59, 64], // Asus2 → home
];
/** Bell notes per chord (chord tones and gentle extensions, two octaves up). */
const BELLS: number[][] = [
  [74, 76, 77, 81, 84],
  [70, 74, 76, 77, 81],
  [72, 76, 77, 79, 84],
  [72, 74, 76, 79, 81],
  [72, 74, 77, 81, 86],
  [70, 74, 77, 79, 81],
  [70, 74, 77, 82, 84],
  [69, 71, 76, 79, 81],
];

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

let enabled = (() => {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
})();
let playing = false;
let master: GainNode | null = null;
let wet: AudioNode | null = null;
let echo: AudioNode | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let nextAt = 0;
let chord = 0;
let clockPhrase = false;

export function isMusicOn() {
  return enabled;
}

export function setMusicOn(on: boolean) {
  enabled = on;
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* preference only */
  }
  if (on) startMusic();
  else stopMusic();
}

function impulse(c: AudioContext, seconds: number): AudioBuffer {
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  }
  return buf;
}

/** Master → (dry + starry reverb) → speakers, plus a soft echo for the bells. */
function build(c: AudioContext) {
  master = c.createGain();
  master.gain.value = 0.0001;
  master.connect(c.destination);
  const verb = c.createConvolver();
  verb.buffer = impulse(c, 4.5);
  const verbGain = c.createGain();
  verbGain.gain.value = 0.9;
  verb.connect(verbGain).connect(master);
  wet = verb;
  const delay = c.createDelay(2);
  delay.delayTime.value = 0.62;
  const fb = c.createGain();
  fb.gain.value = 0.38;
  const tone = c.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 2600;
  delay.connect(tone).connect(fb).connect(delay);
  tone.connect(verb);
  tone.connect(master);
  echo = delay;
}

function voice(c: AudioContext, at: number, midi: number, dur: number, gain: number) {
  const f = hz(midi);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(gain, at + 3.8);
  g.gain.setValueAtTime(gain, at + dur - 1);
  g.gain.linearRampToValueAtTime(0.0001, at + dur + 4.5);
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(500, at);
  lp.frequency.linearRampToValueAtTime(1300, at + dur * 0.5);
  lp.frequency.linearRampToValueAtTime(600, at + dur + 4.5);
  lp.connect(g);
  g.connect(master!);
  g.connect(wet!);
  for (const [type, cents] of [['triangle', -5], ['sine', 6], ['sine', 1200]] as const) {
    const o = c.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.detune.value = cents;
    const og = c.createGain();
    og.gain.value = cents === 1200 ? 0.15 : 0.5;
    o.connect(og).connect(lp);
    o.start(at);
    o.stop(at + dur + 4.6);
  }
}

function musicBell(c: AudioContext, at: number, midi: number, gain: number) {
  const f = hz(midi);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 3.5);
  g.connect(master!);
  g.connect(wet!);
  g.connect(echo!);
  for (const [ratio, amp] of [[1, 1], [2.76, 0.25], [5.4, 0.08]] as const) {
    const o = c.createOscillator();
    o.frequency.value = f * ratio;
    const og = c.createGain();
    og.gain.value = amp;
    o.connect(og).connect(g);
    o.start(at);
    o.stop(at + 3.6);
  }
}

/** A quiet escapement: tick… tock… */
function tick(c: AudioContext, at: number, high: boolean, gain: number) {
  const o = c.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(high ? 1900 : 1500, at);
  o.frequency.exponentialRampToValueAtTime(high ? 900 : 700, at + 0.03);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
  o.connect(g);
  g.connect(master!);
  g.connect(wet!);
  o.start(at);
  o.stop(at + 0.06);
}

function scheduleChord(c: AudioContext) {
  const at = Math.max(nextAt, c.currentTime + 0.1);
  const notes = CHORDS[chord]!;
  // Drone an octave below the root, then the pad.
  voice(c, at, notes[0]! - 12, CHORD_SECONDS, 0.05);
  notes.forEach((n, i) => voice(c, at + i * 0.35, n, CHORD_SECONDS, i === 0 ? 0.045 : 0.032));
  // Sparse bells — sometimes none, never many.
  const pool = BELLS[chord]!;
  const count = Math.floor(Math.random() * 4);
  for (let i = 0; i < count; i++) {
    const t = at + 1.5 + Math.random() * (CHORD_SECONDS - 2.5);
    musicBell(c, t, pool[Math.floor(Math.random() * pool.length)]!, 0.03 + Math.random() * 0.02);
  }
  // Clockwork: every few phrases, a pendulum for a while.
  if (chord % 2 === 0) clockPhrase = Math.random() < 0.45;
  if (clockPhrase) {
    for (let s = 0; s < CHORD_SECONDS; s++) {
      const swell = Math.sin((Math.PI * (s + 0.5)) / CHORD_SECONDS);
      tick(c, at + s + 0.25, s % 2 === 0, 0.012 * swell + 0.002);
    }
  }
  nextAt = at + CHORD_SECONDS;
  chord = (chord + 1) % CHORDS.length;
}

function loop() {
  const c = audioContext();
  if (!c || !playing) return;
  // Keep about one chord scheduled ahead of time.
  while (nextAt < c.currentTime + CHORD_SECONDS) scheduleChord(c);
  timer = setTimeout(loop, 2000);
}

export function startMusic() {
  if (!enabled || playing) return;
  const c = audioContext();
  if (!c) return;
  if (c.state !== 'running') {
    // Not allowed yet (no click so far): try again on the first interaction.
    armOnInteraction();
    return;
  }
  build(c);
  playing = true;
  nextAt = c.currentTime + 0.2;
  master!.gain.setValueAtTime(0.0001, c.currentTime);
  master!.gain.linearRampToValueAtTime(VOLUME, c.currentTime + 5);
  loop();
}

export function stopMusic() {
  if (!playing) return;
  playing = false;
  if (timer) clearTimeout(timer);
  timer = null;
  const c = audioContext();
  const m = master;
  if (c && m) {
    m.gain.cancelScheduledValues(c.currentTime);
    m.gain.setValueAtTime(m.gain.value, c.currentTime);
    m.gain.linearRampToValueAtTime(0.0001, c.currentTime + 1.5);
    setTimeout(() => m.disconnect(), 1700);
  }
  master = wet = echo = null;
}

let armed = false;
function armOnInteraction() {
  if (armed || typeof window === 'undefined') return;
  armed = true;
  const go = () => {
    armed = false;
    window.removeEventListener('pointerdown', go);
    window.removeEventListener('keydown', go);
    const c = audioContext();
    if (!c) return;
    void c.resume().then(() => startMusic());
  };
  window.addEventListener('pointerdown', go);
  window.addEventListener('keydown', go);
}

/** Call once at start-up: plays now if allowed, otherwise on the first click or key press. */
export function initMusic() {
  if (enabled) armOnInteraction();
}
