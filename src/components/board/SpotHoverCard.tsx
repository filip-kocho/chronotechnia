import { useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';

/**
 * Designer request 2026-12-05: a styled card that appears at once when the pointer rests on a worker spot,
 * instead of the browser's slow plain tooltip. One card for the whole page, kept in a tiny store so that
 * hovering a spot does not re-render the board.
 */
export interface SpotInfo {
  /** e.g. "Research Institute · M1.2" */
  title: string;
  /** What the action does on this spot, e.g. "+2 Knowledge". */
  effect: string;
  /** Who may stand here. */
  who: string;
  /** Extra effects of the spot: TF, bonuses, quick return, basin. */
  extras: string[];
  /** Shown when the spot is a legal destination right now. */
  legal: boolean;
}

interface HoverState {
  info: SpotInfo;
  x: number;
  y: number;
}

let current: HoverState | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function showSpotCard(info: SpotInfo, x: number, y: number) {
  current = { info, x, y };
  emit();
}

export function hideSpotCard() {
  if (!current) return;
  current = null;
  emit();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

const CARD_W = 260;

/** Mount once (in the game screen); it draws the card for whichever spot is hovered. */
export function SpotHoverCard() {
  const h = useSyncExternalStore(subscribe, () => current, () => null);
  if (!h || typeof document === 'undefined') return null;
  const { info } = h;
  // Keep the card on screen: to the right of the pointer, or to the left near the right edge.
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const left = h.x + 18 + CARD_W > vw ? h.x - 18 - CARD_W : h.x + 18;
  const top = Math.min(Math.max(8, h.y - 20), vh - 180);
  return createPortal(
    <div
      role="tooltip"
      data-testid="spot-card"
      className="pointer-events-none fixed z-[10000] rounded-lg border border-[#b08d3c]/70 bg-[#0b0f1c]/95 px-3 py-2 text-[13px] leading-snug text-[#e8e2d0] shadow-[0_6px_24px_rgba(0,0,0,0.6)]"
      style={{ left, top, width: CARD_W }}
    >
      <div className="font-display text-[12px] uppercase tracking-wider text-[#e7c486]">{info.title}</div>
      <div className="mt-1 font-semibold text-white">{info.effect}</div>
      <div className="mt-0.5 text-[12px] text-[#a9b2c6]">{info.who}</div>
      {info.extras.length > 0 && (
        <ul className="mt-1.5 space-y-0.5 border-t border-white/10 pt-1.5 text-[12px]">
          {info.extras.map((e) => (
            <li key={e}>• {e}</li>
          ))}
        </ul>
      )}
      {info.legal && <div className="mt-1.5 text-[12px] font-semibold text-[#6ff2e0]">Legal move — click to place the worker here</div>}
    </div>,
    document.body,
  );
}
