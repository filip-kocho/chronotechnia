import { useEffect, useRef, useState } from 'react';
import { FlaskConical, Square } from 'lucide-react';
import type { SimSummary } from '../../game/ai/Simulation';
import type { SimRequest } from '../../game/ai/simWorker';
import type { RuleConfig } from '../../game/rules/config';
import { useGameStore } from '../../game/state/gameStore';
import { ACTIONS } from '../../game/data/board';
import type { ActionId } from '../../game/types/board';
import { BalanceEditor } from '../ui/BalanceEditor';

/**
 * Playtesting & balancing (Phase 6): run bot-vs-bot games with an editable balance config and read
 * aggregate statistics. Runs in a Web Worker so the page stays responsive.
 */
export function SimulationLabScreen() {
  const setScreen = useGameStore((s) => s.setScreen);
  const [games, setGames] = useState(4);
  const [players, setPlayers] = useState(2);
  const [seed, setSeed] = useState('lab');
  const [maxTurns, setMaxTurns] = useState(300);
  const [config, setConfig] = useState<Partial<RuleConfig>>({});
  const [progress, setProgress] = useState<{ done: number; games: number; lines: string[] } | null>(null);
  const [summary, setSummary] = useState<SimSummary | null>(null);
  const worker = useRef<Worker | null>(null);

  useEffect(() => () => worker.current?.terminate(), []);

  const run = () => {
    worker.current?.terminate();
    const w = new Worker(new URL('../../game/ai/simWorker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    setSummary(null);
    setProgress({ done: 0, games, lines: [] });
    w.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'progress') {
        setProgress((p) => ({
          done: m.done,
          games: m.games,
          lines: [...(p?.lines ?? []), `Game ${m.done}: ${m.last.turns} turns · ${m.last.endReason} · ${(m.last.ms / 1000).toFixed(1)} s`],
        }));
      } else if (m.type === 'done') {
        setSummary(m.summary);
        worker.current = null;
      }
    };
    const req: SimRequest = { games, players, seed, config: { ...config }, maxTurns };
    w.postMessage(req);
  };
  const stop = () => {
    worker.current?.terminate();
    worker.current = null;
    setProgress((p) => (p ? { ...p, lines: [...p.lines, 'Stopped.'] } : p));
  };
  const running = !!worker.current && !summary;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="gilded font-display text-3xl font-bold tracking-[0.3em]">SIMULATION LAB</h1>
        <button className="btn-secondary" onClick={() => setScreen('menu')}>
          Back
        </button>
      </div>
      <p className="mb-4 max-w-3xl text-sm text-slate-400">
        Heuristic bots play complete games with the settings below. Bot play is not expert play — use the numbers to spot stalls, unused actions and runaway
        scoring sources, then confirm at the table. The same runs are available headless: <code className="font-mono">npm run simulate</code>.
      </p>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <section className="panel flex flex-col gap-4 p-5" aria-label="Simulation settings">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <label className="flex flex-col gap-1">
              <span className="label mb-0">Games</span>
              <input type="number" min={1} max={50} value={games} onChange={(e) => setGames(Math.max(1, Number(e.target.value)))} className="input" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="label mb-0">Players</span>
              <select className="input" value={players} onChange={(e) => setPlayers(Number(e.target.value))}>
                {[2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="label mb-0">Seed</span>
              <input value={seed} onChange={(e) => setSeed(e.target.value)} className="input font-mono" />
            </label>
            <label className="flex flex-col gap-1" title="Games still running after this many turns count as timeouts">
              <span className="label mb-0">Turn cap</span>
              <input type="number" min={20} max={600} value={maxTurns} onChange={(e) => setMaxTurns(Number(e.target.value))} className="input" />
            </label>
          </div>
          <BalanceEditor value={config} onChange={setConfig} players={players} />
          <div className="flex gap-2">
            <button className="btn-primary flex-1" onClick={run} disabled={running}>
              <FlaskConical size={16} /> Run simulation
            </button>
            <button className="btn-secondary" onClick={stop} disabled={!running}>
              <Square size={14} /> Stop
            </button>
          </div>
          {progress && (
            <div>
              <div className="mb-1 h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuemin={0} aria-valuemax={progress.games} aria-valuenow={progress.done}>
                <div className="h-full bg-brass-200 transition-all" style={{ width: `${(100 * progress.done) / progress.games}%` }} />
              </div>
              <ol className="max-h-32 overflow-y-auto font-mono text-[11px] text-slate-400">
                {progress.lines.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ol>
            </div>
          )}
        </section>

        <section className="panel p-5" aria-label="Simulation results">
          {!summary ? (
            <p className="text-sm text-slate-500">{running ? 'Running… (a 2-player game takes roughly 10–40 seconds)' : 'Results appear here.'}</p>
          ) : (
            <Results s={summary} />
          )}
        </section>
      </div>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-lg bg-black/25 px-3 py-2" title={hint}>
      <p className="text-[11px] text-slate-400">{label}</p>
      <p className="font-mono text-lg text-white">{value}</p>
    </div>
  );
}

/** Single-series horizontal bars: one hue, value labels in text ink, tooltip per bar. */
function Bars({ title, rows, unit = '' }: { title: string; rows: { label: string; value: number; hint?: string }[]; unit?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <figure className="flex flex-col gap-1">
      <figcaption className="mb-1 text-xs uppercase tracking-[0.2em] text-brass-200">{title}</figcaption>
      <table className="sr-only">
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <th>{r.label}</th>
              <td>
                {r.value}
                {unit}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.map((r) => (
        <div key={r.label} className="group grid grid-cols-[minmax(0,9rem)_1fr_3.5rem] items-center gap-2 text-xs" aria-hidden title={`${r.hint ?? r.label}: ${r.value}${unit}`}>
          <span className="truncate text-slate-300">{r.label}</span>
          <span className="h-2.5 rounded-r bg-white/5">
            <span className="block h-full rounded-r bg-[#d9b866] group-hover:bg-[#f3e2b0]" style={{ width: `${(100 * r.value) / max}%` }} />
          </span>
          <span className="text-right font-mono text-slate-200">
            {r.value}
            {unit}
          </span>
        </div>
      ))}
    </figure>
  );
}

function Results({ s }: { s: SimSummary }) {
  const timeoutShare = Math.round((100 * s.endReasons.timeout) / s.games);
  return (
    <div className="flex flex-col gap-5">
      {timeoutShare > 0 && (
        <p className="rounded-md border border-amber-400/40 bg-amber-950/40 px-3 py-2 text-xs text-amber-100">
          ⚠ {timeoutShare}% of games hit the turn cap without reaching the Temporal Restoration target — look for stalls (passing, blocked Future, stagnant markets).
        </p>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Games" value={s.games} />
        <Stat label="Avg turns / rounds" value={`${s.avgTurns} / ${s.avgRounds}`} />
        <Stat label="End: TR · limit · cap" value={`${s.endReasons.tr} · ${s.endReasons.roundLimit} · ${s.endReasons.timeout}`} />
        <Stat label="Avg LP (winner)" value={`${s.avgScore.total} (${s.winnerAvgTotal})`} />
        <Stat label="Completed Projects / player" value={s.avgCompletedProjects} />
        <Stat label="Final TF / player" value={s.avgFinalTf} />
        <Stat label="Passes / player" value={s.avgPassesPerPlayer} />
        <Stat label="Workers at end" value={s.avgWorkers} />
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <Bars title="Win rate by seat" unit="%" rows={s.seatWinRate.map((v, i) => ({ label: `Seat ${i + 1}`, value: v }))} />
        <Bars
          title="Average LP by source"
          rows={[
            { label: 'Projects', value: s.avgScore.projects },
            { label: 'Achievements', value: s.avgScore.achievements },
            { label: 'Agendas', value: s.avgScore.agendas },
            { label: 'Other cards', value: s.avgScore.other },
            { label: 'Fracture penalty (−)', value: s.avgScore.tfPenalty },
          ]}
        />
      </div>
      <Bars
        title="Board action usage"
        unit="%"
        rows={Object.entries(s.actionShare)
          .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
          .map(([a, v]) => ({ label: `${a} ${ACTIONS[a as ActionId].summary.split(' (')[0]}`, value: v ?? 0 }))}
      />
      <div className="grid gap-5 md:grid-cols-2">
        <Bars title="Achievement claim rate" unit="%" rows={s.achievements.map((a) => ({ label: a.name, value: a.claimRate, hint: `${a.name} (revealed ${a.revealed}×)` }))} />
        <Bars title="Agenda LP when held" rows={s.agendas.slice(0, 12).map((a) => ({ label: a.name, value: a.avgLp, hint: `${a.name} (held ${a.held}×)` }))} />
      </div>
      <Bars title="Most-taken cards (per game)" rows={s.cardsTaken.slice(0, 12).map((c) => ({ label: c.name, value: c.perGame, hint: `${c.name} · ${c.category}` }))} />
    </div>
  );
}
