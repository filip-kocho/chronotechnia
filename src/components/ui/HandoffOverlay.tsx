import { useEffect, useRef } from 'react';
import { Eye } from 'lucide-react';
import { useGameStore } from '../../game/state/gameStore';
import type { GameState } from '../../game/types/game';

/** Hot-seat privacy screen shown between turns so private Agendas are not seen by the next player. */
export function HandoffOverlay({ game }: { game: GameState }) {
  const endHandoff = useGameStore((s) => s.endHandoff);
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => ref.current?.focus(), []);
  const player = game.players[game.currentPlayer]!;
  const prev = game.players[(game.currentPlayer + game.players.length - 1) % game.players.length]!;
  const last = [...game.log].reverse().find((e) => e.player === prev.index && e.kind !== 'achievement' && e.kind !== 'endgame');
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#070a14]/97 p-6 backdrop-blur" role="dialog" aria-modal="true" aria-label="Next player">
      <div className="flex max-w-md flex-col items-center gap-5 text-center">
        <div className="menu-sigil" style={{ borderColor: player.color }} aria-hidden />
        <p className="text-sm text-slate-400">Turn {game.turnNumber}</p>
        <h2 className="font-display text-4xl tracking-[0.2em]" style={{ color: player.color }}>
          {player.name.toUpperCase()}
        </h2>
        {game.status === 'finalRound' && <p className="rounded-full bg-violet-900/60 px-3 py-1 text-xs text-violet-100">Final round</p>}
        {last && (
          <p className="text-xs text-slate-500">
            {prev.name}: {last.text}
          </p>
        )}
        <button ref={ref} className="btn-primary px-6" onClick={endHandoff}>
          <Eye size={16} /> Begin turn
        </button>
      </div>
    </div>
  );
}
