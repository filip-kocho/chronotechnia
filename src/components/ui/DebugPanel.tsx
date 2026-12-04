import { RING_POSITIONS } from '../../game/types/board';
import { useMemo } from 'react';
import { SPACES } from '../../game/data/board';
import { computeMoves, getLegalMoves } from '../../game/engine/MovementEngine';
import { formatPile, pileIsEmpty } from '../../game/engine/ResourceEngine';
import {
  selectedGate,
  selectedGateSector,
  selectedProfession,
  selectedProfessionSector,
  spaceGate,
} from '../../game/engine/RotationEngine';
import { validateRotation } from '../../game/engine/TurnEngine';
import { GATE_IDS, type Direction, type Mechanism } from '../../game/types/board';
import type { GameState } from '../../game/types/game';
import { mod } from '../../game/utils/math';
import { describeMove, moveKey } from './moveText';

const MECHS: Mechanism[] = ['gate', 'profession', 'future'];
const DIRS: Direction[] = ['cw', 'ccw'];

export function DebugPanel({ game }: { game: GameState }) {
  const rotations = useMemo(() => {
    const rows: { label: string; ok: boolean; info: string }[] = [];
    if (game.turn.phase !== 'rotate') return rows;
    for (const m of MECHS)
      for (const d of DIRS)
        for (let n = 1; n <= game.config.maxNotches[m]; n++) {
          const c = validateRotation(game, m, d, n);
          rows.push({ label: `${m} ${d} ×${n}`, ok: c.ok, info: c.ok ? formatPile(c.plan.cost) : c.error });
        }
    return rows;
  }, [game]);

  const legal = getLegalMoves(game);
  const gateAlignment = GATE_IDS.map((g, gi) => ({
    gate: g,
    past: SPACES.filter((s) => s.timeline === 'past' && spaceGate(game, s) === gi && s.index === 1).map((s) => s.segmentId).join('+'),
    present: SPACES.filter((s) => s.timeline === 'present' && spaceGate(game, s) === gi && s.index === 1).map((s) => s.segmentId).join(''),
    future: SPACES.filter((s) => s.timeline === 'future' && spaceGate(game, s) === gi).map((s) => `${s.id} ${s.discipline}`).join(''),
  }));

  return (
    <section className="panel overflow-x-auto p-4 font-mono text-[11px] leading-relaxed text-slate-300" aria-label="Debug panel">
      <h3 className="mb-2 font-sans text-xs uppercase tracking-[0.25em] text-violet-300">Development / debug</h3>
      <div className="grid gap-4 lg:grid-cols-3">
        <div>
          <h4 className="text-violet-300">Rings</h4>
          <p>
            pastSteps {game.board.pastSteps} (mod {mod(game.board.pastSteps, RING_POSITIONS)}) · presentSteps {game.board.presentSteps} (mod{' '}
            {mod(game.board.presentSteps, RING_POSITIONS)}) · futureSteps {game.board.futureSteps} (mod {mod(game.board.futureSteps, RING_POSITIONS)})
          </p>
          <p>professionRotation (shared) {game.board.professionRotation} → sector {selectedProfessionSector(game)}</p>
          <table className="mt-1">
            <thead>
              <tr className="text-slate-500">
                <th className="pr-3 text-left">Gate</th>
                <th className="pr-3 text-left">Past</th>
                <th className="pr-3 text-left">Present</th>
                <th className="text-left">Future</th>
              </tr>
            </thead>
            <tbody>
              {gateAlignment.map((r) => (
                <tr key={r.gate}>
                  <td className="pr-3">{r.gate}</td>
                  <td className="pr-3">{r.past}</td>
                  <td className="pr-3">{r.present}</td>
                  <td>{r.future}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h4 className="mt-2 text-violet-300">Future Portal</h4>
          <p>
            settled {formatPile(game.board.portal.settled)} · fresh {formatPile(game.board.portal.fresh)}
          </p>
          <h4 className="mt-2 text-violet-300">Turn</h4>
          <p>
            phase {game.turn.phase} · mustQualify {String(game.turn.mustQualify)} · last rotation{' '}
            {game.turn.rotation ? `${game.turn.rotation.mechanism} ${game.turn.rotation.direction}×${game.turn.rotation.notches} paid ${formatPile(game.turn.rotation.cost)}` : '—'}
          </p>
        </div>

        <div>
          {game.players.map((p) => (
            <div key={p.index} className="mb-2">
              <h4 style={{ color: p.color }}>
                P{p.index} {p.name}
              </h4>
              <p>
                inv {formatPile(p.inventory)} · gate rot {p.gateWheel.rotation} → sector {selectedGateSector(p)} ({selectedGate(p)}) · prof sector{' '}
                {selectedProfessionSector(game)} ({selectedProfession(game, p.index)})
              </p>
              <p>gate tiles [{p.gateWheel.tiles.join(', ')}]</p>
              <p>prof tiles [{p.professionWheel.tiles.join(', ')}]</p>
              {p.gateWheel.sectors.map((s, i) =>
                pileIsEmpty(s.settled) && pileIsEmpty(s.fresh) ? null : (
                  <p key={`g${i}`}>
                    gate[{i}] settled {formatPile(s.settled)} fresh {formatPile(s.fresh)}
                  </p>
                ),
              )}
              {p.professionWheel.sectors.map((s, i) =>
                pileIsEmpty(s.settled) && pileIsEmpty(s.fresh) ? null : (
                  <p key={`p${i}`}>
                    prof[{i}] settled {formatPile(s.settled)} fresh {formatPile(s.fresh)}
                  </p>
                ),
              )}
              <p className="text-slate-500">
                workers:{' '}
                {game.workers
                  .filter((w) => w.owner === p.index)
                  .map((w) => `${w.profession.slice(0, 4)}@${w.location.zone === 'board' ? w.location.spaceId : w.location.zone === 'lab-return' ? `ret${w.location.spot + 1}` : w.location.zone === 'lab-card' ? `card:${w.location.cardId}` : 'start'}`)
                  .join(' ')}
              </p>
              <p className="text-slate-500">potential moves now: {computeMoves(game, p.index).length}</p>
            </div>
          ))}
        </div>

        <div>
          {game.turn.phase === 'rotate' ? (
            <>
              <h4 className="text-violet-300">Rotation legality</h4>
              <ul className="columns-2 gap-4">
                {rotations.map((r) => (
                  <li key={r.label} className={r.ok ? 'text-emerald-300' : 'text-red-300/80'} title={r.info}>
                    {r.ok ? '✓' : '✗'} {r.label} <span className="text-slate-500">{r.ok ? r.info : ''}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <h4 className="text-violet-300">Legal moves ({legal.length})</h4>
              <ul>
                {legal.map((m) => (
                  <li key={`${m.workerId}-${moveKey(m)}`} className="text-emerald-300">
                    ✓ {m.kind}: {describeMove(game, m)}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
