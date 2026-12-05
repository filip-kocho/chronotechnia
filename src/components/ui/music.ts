/**
 * Designer requests 2026-12-04/05: music that belongs to the game's clockwork / time theme — "We Have Time"
 * by KiluaBoy (OpenGameArt, CC0; see public/audio/CREDITS.txt), a clock-tower loop played quietly under the table
 * sounds. On by default; the choice is remembered per browser. Browsers only allow sound after the player has
 * touched the page, so the music starts with the first click or key press, and it fades in and out.
 */
import { announceAudioChange } from './sound';

const KEY = 'chronotechnia.music.v1';
const VOLUME = 0.35;
const SRC = `${import.meta.env.BASE_URL}audio/music/we-have-time.ogg`;

let enabled = (() => {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
})();
let el: HTMLAudioElement | null = null;
let playing = false;
let starting = false;
let fadeTimer: ReturnType<typeof setInterval> | null = null;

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
  announceAudioChange();
}

// Development: a code reload must not leave the old track playing out of reach of the button.
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    if (fadeTimer) clearInterval(fadeTimer);
    el?.pause();
    el = null;
  });
}

function element(): HTMLAudioElement | null {
  if (typeof Audio === 'undefined') return null;
  if (!el) {
    el = new Audio(SRC);
    el.loop = true;
    el.preload = 'auto';
    el.volume = 0;
  }
  return el;
}

/** Fade the volume to `target` over `ms`, then run `done`. */
function fade(a: HTMLAudioElement, target: number, ms: number, done?: () => void) {
  if (fadeTimer) clearInterval(fadeTimer);
  const from = a.volume;
  const steps = Math.max(1, Math.round(ms / 100));
  let i = 0;
  fadeTimer = setInterval(() => {
    i++;
    a.volume = Math.min(1, Math.max(0, from + ((target - from) * i) / steps));
    if (i >= steps) {
      if (fadeTimer) clearInterval(fadeTimer);
      fadeTimer = null;
      done?.();
    }
  }, 100);
}

export function startMusic() {
  if (!enabled || playing || starting) return;
  const a = element();
  if (!a) return;
  starting = true;
  a.play()
    .then(() => {
      starting = false;
      if (!enabled) {
        a.pause();
        return;
      }
      playing = true;
      fade(a, VOLUME, 4000);
    })
    .catch(() => {
      // Not allowed yet (no click so far), or the file could not load: try again on the next interaction.
      starting = false;
      armOnInteraction();
    });
}

export function stopMusic() {
  const a = el;
  playing = false;
  if (!a) return;
  fade(a, 0, 1200, () => {
    // Turned back on during the fade-out: keep playing.
    if (!enabled) a.pause();
  });
}

let armed = false;
function armOnInteraction() {
  if (armed || typeof window === 'undefined') return;
  armed = true;
  const go = () => {
    armed = false;
    window.removeEventListener('pointerdown', go);
    window.removeEventListener('keydown', go);
    startMusic();
  };
  window.addEventListener('pointerdown', go);
  window.addEventListener('keydown', go);
}

/** Call once at start-up: plays now if allowed, otherwise on the first click or key press. */
export function initMusic() {
  if (enabled) armOnInteraction();
}
