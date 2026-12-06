import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { replayGame, turnBoundaries } from '../../game/engine/GameEngine';
import { useGameStore } from '../../game/state/gameStore';
import type { GameState } from '../../game/types/game';
import { PILE_KEYS } from '../../game/types/resources';
import { MainBoard, type BoardInteraction } from '../board/MainBoard';
import { Lp } from '../ui/IconText';
import { ResourceIcon, RestorationIcon } from '../ui/icons';

const READ_ONLY: BoardInteraction = {
  legalSpaces: new Set(),
  movableWorkers: new Set(),
  selectedWorkerId: null,
  canReturn: false,
  showIds: false,
  onSpace: () => {},
  onWorker: () => {},
  onOrigin: () => {},
};

/**
 * Turn-by-turn review. Every state is rebuilt by replaying the recorded commands from the game's
 * origin (seed + setup), so what you see is exactly what happened.
 */
export function HistoryScreen() {
  const { game, setScreen } = useGameStore();
  const turns = useMemo(() => (game ? turnBoundaries(game) : []), [game]);
  const [index, setIndex] = useState(turns.length - 1);
  const [playing, setPlaying] = useState(false);

  const state: GameState | null = useMemo(() => {
    if (!game?.origin) return null;
    try {
      return replayGame(game, index < 0 ? 0 : turns[index]!.end);
    } catch {
      return null;
    }
  }, [game, index, turns]);

  useEffect(() => {
    if (!playing) return;
    if (index >= turns.length - 1) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => setIndex((i) => i + 1), 1400);
    return () => clearTimeout(t);
  }, [playing, index, turns.length]);

  if (!game) return null;
  if (!game.origin || !state) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="mb-4 text-slate-300">This game was started before turn history existed, so it cannot be replayed.</p>
        <button className="btn-secondary" onClick={() => setScreen('game')}>
          Back to game
        </button>
      </div>
    );
  }

  const current = index >= 0 ? turns[index]! : null;
  const entries = current ? state.log.filter((e) => e.turn === current.turn) : state.log.slice(0, 1);

  return (
    <div className="mx-auto flex max-w-[1600px] flex-col gap-3 px-4 py-3">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="gilded font-display text-2xl font-bold tracking-[0.3em]">TURN HISTORY</h1>
        <button className="btn-secondary ml-auto" onClick={() => setScreen('game')}>
          Back to game
        </button>
      </header>

      <div className="panel flex flex-wrap items-center gap-2 p-3">
        <button className="btn-icon" onClick={() => setIndex(-1)} aria-label="Start of game" title="Start of game">
          <SkipBack size={15} />
        </button>
        <button className="btn-icon" onClick={() => setIndex((i) => Math.max(-1, i - 1))} aria-label="Previous turn" title="Previous turn">
          <ChevronLeft size={15} />
        </button>
        <button className="btn-icon" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause' : 'Play'} title={playing ? 'Pause' : 'Play'}>
          {playing ? <Pause size={15} /> : <Play size={15} />}
        </button>
        <button className="btn-icon" onClick={() => setIndex((i) => Math.min(turns.length - 1, i + 1))} aria-label="Next turn" title="Next turn">
          <ChevronRight size={15} />
        </button>
        <button className="btn-icon" onClick={() => setIndex(turns.length - 1)} aria-label="Latest turn" title="Latest turn">
          <SkipForward size={15} />
        </button>
        <input
          type="range"
          min={-1}
          max={turns.length - 1}
          value={index}
          onChange={(e) => setIndex(Number(e.target.value))}
          className="mx-2 flex-1 accent-amber-400"
          aria-label="Turn"
        />
        <span className="font-mono text-sm">
          {current ? (
            <>
              Turn {current.turn} · <span style={{ color: game.players[current.player]!.color }}>{game.players[current.player]!.name}</span>
            </>
          ) : (
            'Setup'
          )}
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="board-stage mx-auto aspect-square w-full max-w-[820px]">
          <MainBoard game={state} ui={READ_ONLY} />
        </div>
        <aside className="flex flex-col gap-3">
          <section className="panel p-3" aria-label="What happened this turn">
            <h3 className="mb-2 text-xs uppercase tracking-[0.25em] text-brass-200">This turn</h3>
            <ol className="flex flex-col gap-1 text-xs">
              {entries.map((e, i) => (
                <li key={i} className={e.kind === 'endgame' || e.kind === 'achievement' || e.kind === 'complete' ? 'text-brass-100' : 'text-slate-300'}>
                  {e.text}
                </li>
              ))}
            </ol>
          </section>
          <section className="panel p-3" aria-label="Institutions at this point">
            <h3 className="mb-2 flex justify-between text-xs uppercase tracking-[0.25em] text-brass-200">
              <span>Institutions</span>
              <span className="normal-case tracking-normal text-slate-400">
                <RestorationIcon size={13} className="mr-1 inline-block align-[-2px]" />
                {state.temporalRestoration}/{state.config.trTarget}
              </span>
            </h3>
            <ul className="flex flex-col gap-2">
              {state.players.map((p) => (
                <li key={p.index} className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="w-20 truncate" style={{ color: p.color }}>
                    {p.name}
                  </span>
                  {PILE_KEYS.map((k) => (
                    <span key={k} className="inline-flex items-center gap-0.5 font-mono">
                      <ResourceIcon kind={k} size={11} />
                      {p.inventory[k]}
                    </span>
                  ))}
                  <Lp value={p.legacyPoints} className="ml-auto" />
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
