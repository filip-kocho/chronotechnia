import { useState } from 'react';
import { History, Home, Map as MapIcon, RotateCcw } from 'lucide-react';
import { getAgenda } from '../../game/data/cards';
import { agendaScore } from '../../game/engine/ObjectiveEngine';
import { gameStats } from '../../game/engine/StatsEngine';
import { useGameStore } from '../../game/state/gameStore';
import type { GameState } from '../../game/types/game';
import { CATEGORY_COLOR, TYPE_ICON } from '../cards/cardIcons';
import { agendaText } from '../cards/cardText';
import { IconText, Lp } from './IconText';
import { ResourceIcon } from './icons';

/** Per-player game statistics derived from the command history (Phase 6). */
function GameStatsTable({ game }: { game: GameState }) {
  const stats = gameStats(game).players;
  const rows: [string, (p: (typeof stats)[number]) => string | number][] = [
    ['Turns', (p) => p.turns],
    ['Wheel turns: Gate · Profession · Future', (p) => `${p.rotations.gate} · ${p.rotations.profession} · ${p.rotations.future}`],
    ['Notches turned', (p) => p.notches],
    ['Deploys · advances', (p) => `${p.moves.deploy} · ${p.moves.advance}`],
    ['Returns: track · card spot', (p) => `${p.moves.returnTrack} · ${p.moves.returnCard}`],
    ['Passes', (p) => p.passes],
    ['Cards taken', (p) => p.cardsTaken],
    ['Masteries invoked', (p) => p.masteriesInvoked],
    ['Projects completed', (p) => p.projectsCompleted],
    ['Achievements claimed', (p) => p.achievementsClaimed],
    ['Workers at the end', (p) => p.workers],
  ];
  return (
    <details className="mt-6 rounded-lg border border-white/10 p-3">
      <summary className="cursor-pointer text-xs uppercase tracking-[0.25em] text-brass-200">Game statistics</summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-xs" aria-label="Game statistics">
          <thead>
            <tr className="text-left text-slate-400">
              <th className="py-1 pr-3 font-normal" />
              {game.players.map((p) => (
                <th key={p.index} className="pr-3 text-right font-normal" style={{ color: p.color }}>
                  {p.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, f]) => (
              <tr key={label} className="border-t border-white/5">
                <td className="py-1 pr-3 text-slate-300">{label}</td>
                {stats.map((p) => (
                  <td key={p.player} className="pr-3 text-right font-mono">
                    {f(p)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/** Final standings with full score breakdown and revealed Agendas. */
export function GameOverPanel({ game }: { game: GameState }) {
  const setScreen = useGameStore((s) => s.setScreen);
  const [open, setOpen] = useState(true);
  const standings = game.standings ?? [];
  const winner = standings[0];

  if (!open) {
    return (
      <button className="btn-primary fixed bottom-4 left-1/2 z-30 -translate-x-1/2 shadow-xl" onClick={() => setOpen(true)}>
        Final standings
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-black/75 p-4" role="dialog" aria-modal="true" aria-label="Game over">
      <div className="panel w-full max-w-4xl p-6">
        <p className="text-center text-xs uppercase tracking-[0.4em] text-slate-400">History has been forged</p>
        {winner && (
          <h2 className="mt-2 text-center font-display text-4xl tracking-[0.15em]" style={{ color: game.players[winner.player]!.color }}>
            {standings.filter((s) => s.rank === 1).map((s) => game.players[s.player]!.name).join(' & ')}
          </h2>
        )}
        <p className="mb-5 text-center text-sm text-slate-400">
          Temporal Restoration {game.temporalRestoration}/{game.config.trTarget} · {game.turnNumber - 1} turns
        </p>

        <div className="overflow-x-auto">
          <table className="w-full text-sm" aria-label="Final standings">
            <thead>
              <tr className="border-b border-white/10 text-left text-[11px] uppercase tracking-[0.2em] text-brass-200">
                <th className="py-2 pr-3">#</th>
                <th className="pr-3">Institution</th>
                <th className="pr-3 text-right" title="Completed Projects">Projects</th>
                <th className="pr-3 text-right">Achievements</th>
                <th className="pr-3 text-right" title="Private Research Agendas, revealed">Agendas</th>
                <th className="pr-3 text-right" title="Artifacts, Masteries and other card effects">Other</th>
                <th className="pr-3 text-right">
                  <span className="inline-flex items-center gap-1">
                    <ResourceIcon kind="tf" size={12} /> penalty
                  </span>
                </th>
                <th className="text-right">Total LP</th>
              </tr>
            </thead>
            <tbody>
              {standings.map((s) => {
                const p = game.players[s.player]!;
                return (
                  <tr key={s.player} className="border-b border-white/5">
                    <td className="py-2 pr-3 font-display text-lg text-brass-100">{s.rank}</td>
                    <td className="pr-3">
                      <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: p.color }} />
                      {p.name}
                    </td>
                    <td className="pr-3 text-right font-mono">{s.projects}</td>
                    <td className="pr-3 text-right font-mono">{s.achievements}</td>
                    <td className="pr-3 text-right font-mono">{s.agendas}</td>
                    <td className="pr-3 text-right font-mono">{s.other}</td>
                    <td className="pr-3 text-right font-mono text-red-300">−{s.tfPenalty}</td>
                    <td className="text-right font-mono text-lg font-bold text-white">{s.total}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <h3 className="mb-2 mt-6 text-xs uppercase tracking-[0.25em] text-brass-200">Research Agendas revealed</h3>
        <div className="grid gap-2 sm:grid-cols-2">
          {game.players.map((p) => (
            <div key={p.index} className="rounded-lg bg-black/30 p-2">
              <p className="mb-1 text-xs" style={{ color: p.color }}>
                {p.name}
              </p>
              {p.assets.agendas.length === 0 && <p className="text-xs text-slate-500">none</p>}
              {p.assets.agendas.map((id) => {
                const card = getAgenda(id);
                const Icon = TYPE_ICON[card.type]!;
                return (
                  <p key={id} className="flex items-start gap-1.5 text-xs text-slate-300">
                    <Icon size={13} color={CATEGORY_COLOR.agenda} className="mt-0.5 shrink-0" />
                    <span>
                      <b className="text-white">{card.name}</b> — <IconText text={agendaText(card.scoring)} /> →{' '}
                      <Lp value={agendaScore(game, p.index, card)} className="text-brass-100" />
                    </span>
                  </p>
                );
              })}
            </div>
          ))}
        </div>

        <GameStatsTable game={game} />

        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button className="btn-secondary" onClick={() => setOpen(false)}>
            <MapIcon size={15} /> View final board
          </button>
          <button className="btn-secondary" onClick={() => setScreen('history')} disabled={!game.origin}>
            <History size={15} /> Review turn history
          </button>
          <button className="btn-primary" onClick={() => setScreen('setup')}>
            <RotateCcw size={15} /> New game
          </button>
          <button className="btn-secondary" onClick={() => setScreen('menu')}>
            <Home size={15} /> Menu
          </button>
        </div>
      </div>
    </div>
  );
}
