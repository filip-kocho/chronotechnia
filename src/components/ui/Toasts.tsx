import { useEffect, useRef, useState } from 'react';
import { Flag, Gem, Trophy, X } from 'lucide-react';
import type { GameState, LogEntry } from '../../game/types/game';

interface Toast {
  id: number;
  entry: LogEntry;
}

const ICON = { achievement: Trophy, complete: Flag, endgame: Flag, card: Gem } as const;

/** Is this log entry worth a pop-up? Achievements, Project completions, endgame, Mastery triggers. */
function notable(e: LogEntry): boolean {
  return e.kind === 'achievement' || e.kind === 'complete' || e.kind === 'endgame' || (e.kind === 'card' && e.text.includes('triggered'));
}

/** Short-lived notifications for important events; announced to screen readers. */
export function Toasts({ game }: { game: GameState }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seen = useRef(game.log.length);
  const nextId = useRef(0);

  useEffect(() => {
    // A loaded or undone game has a shorter / unrelated log: just resync.
    if (game.log.length < seen.current) seen.current = game.log.length;
    const fresh = game.log.slice(seen.current).filter(notable);
    seen.current = game.log.length;
    if (!fresh.length) return;
    const added = fresh.map((entry) => ({ id: nextId.current++, entry }));
    setToasts((t) => [...t, ...added].slice(-5));
    // Independent timer per batch (not cleared by later log changes).
    setTimeout(() => setToasts((t) => t.filter((x) => !added.includes(x))), 6000);
  }, [game.log]);

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-80 flex-col gap-2" aria-live="polite" role="status">
      {toasts.map(({ id, entry }) => {
        const Icon = ICON[entry.kind as keyof typeof ICON] ?? Gem;
        const player = game.players[entry.player];
        return (
          <div key={id} className="toast-in pointer-events-auto flex items-start gap-2 rounded-xl border border-brass-500/50 bg-[#141a2e]/95 p-3 text-xs shadow-2xl">
            <Icon size={16} className="mt-0.5 shrink-0 text-brass-200" />
            <p className="flex-1">
              {player && entry.kind !== 'endgame' && <b style={{ color: player.color }}>{player.name}: </b>}
              {entry.text}
            </p>
            <button className="text-slate-500 hover:text-white" onClick={() => setToasts((t) => t.filter((x) => x.id !== id))} aria-label="Dismiss">
              <X size={13} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
