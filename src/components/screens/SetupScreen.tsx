import { useState } from 'react';
import { Bot, Dices, Play, User } from 'lucide-react';
import { DEFAULT_PLAYER_COLORS } from '../../game/engine/GameEngine';
import { DEFAULT_CONFIG, defaultTrTarget, PLAYER_COLOR_NAMES, PLAYER_COLORS, type RuleConfig } from '../../game/rules/config';
import { useGameStore } from '../../game/state/gameStore';
import { randomSeed } from '../../game/utils/random';
import { BalanceEditor } from '../ui/BalanceEditor';

const DEFAULT_NAMES = ['Marco Polo', 'Leonardo da Vinci', 'Antoni Gaudí', 'Albert Einstein'];

export function SetupScreen() {
  const { newGame, setScreen } = useGameStore();
  const [count, setCount] = useState(2);
  const [names, setNames] = useState(DEFAULT_NAMES);
  const [colors, setColors] = useState(DEFAULT_PLAYER_COLORS);
  /** Designer request 2026-12-04: each seat is played by a human or by a bot. */
  const [bots, setBots] = useState([false, true, true, true]);
  const [seed, setSeed] = useState(() => String(randomSeed()));
  /** null = follow the player-count default (RD-39). */
  const [trTarget, setTrTarget] = useState<number | null>(null);
  const [config, setConfig] = useState<Partial<RuleConfig>>({
    roundLimit: DEFAULT_CONFIG.roundLimit,
    originGateDeployment: DEFAULT_CONFIG.originGateDeployment,
    professionRestriction: DEFAULT_CONFIG.professionRestriction,
    returnRequiresOriginSelected: DEFAULT_CONFIG.returnRequiresOriginSelected,
    wheelLayout: DEFAULT_CONFIG.wheelLayout,
  });

  const start = () =>
    newGame({
      seed: /^\d+$/.test(seed) ? Number(seed) : seed,
      players: Array.from({ length: count }, (_, i) => ({ name: names[i] || `Player ${i + 1}`, color: colors[i]!, bot: bots[i] })),
      config: { ...config, trTarget: trTarget ?? defaultTrTarget(count) },
    });

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="gilded mb-2 font-display text-3xl font-bold tracking-[0.3em]">NEW GAME</h1>
      <div className="ornament mb-6 max-w-xs">✦</div>
      <div className="panel flex flex-col gap-6 p-6">
        <fieldset>
          <legend className="label">Institutions — human (hot-seat) or bot</legend>
          <div className="mb-3 flex gap-2" role="radiogroup" aria-label="Number of players">
            {[2, 3, 4].map((n) => (
              <button key={n} role="radio" aria-checked={count === n} className={`btn-sm ${count === n ? 'btn-sm-on' : ''}`} onClick={() => setCount(n)}>
                {n} players
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-2">
            {Array.from({ length: count }, (_, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="flex gap-1" role="radiogroup" aria-label={`Player ${i + 1} colour`}>
                  {PLAYER_COLORS.map((c, ci) => (
                    <button
                      key={c}
                      role="radio"
                      aria-checked={colors[i] === c}
                      aria-label={PLAYER_COLOR_NAMES[ci]}
                      title={PLAYER_COLOR_NAMES[ci]}
                      onClick={() =>
                        // Picking a colour another player holds swaps the two.
                        setColors((cs) => {
                          const next = [...cs];
                          const other = next.indexOf(c);
                          if (other >= 0) next[other] = next[i]!;
                          next[i] = c;
                          return next;
                        })
                      }
                      className={`h-7 w-7 rounded-full border-2 ${colors[i] === c ? 'border-white' : 'border-transparent opacity-60 hover:opacity-100'}`}
                      style={{ background: c }}
                    />
                  ))}
                </span>
                <input
                  value={names[i]}
                  aria-label={`Player ${i + 1} name`}
                  onChange={(e) => setNames((n) => n.map((x, j) => (j === i ? e.target.value : x)))}
                  className="input flex-1"
                />
                <span className="flex gap-1" role="radiogroup" aria-label={`Player ${i + 1} played by`}>
                  {([false, true] as const).map((b) => (
                    <button
                      key={String(b)}
                      role="radio"
                      aria-checked={bots[i] === b}
                      className={`btn-sm ${bots[i] === b ? 'btn-sm-on' : ''}`}
                      onClick={() => setBots((bs) => bs.map((x, j) => (j === i ? b : x)))}
                      title={b ? 'The computer plays this Institution' : 'A person plays this Institution'}
                    >
                      {b ? <Bot size={14} /> : <User size={14} />} {b ? 'Bot' : 'Human'}
                    </button>
                  ))}
                </span>
              </div>
            ))}
          </div>
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="label">Random seed</span>
            <span className="flex gap-2">
              <input value={seed} onChange={(e) => setSeed(e.target.value)} className="input flex-1 font-mono" />
              <button className="btn-icon" onClick={() => setSeed(String(randomSeed()))} aria-label="New random seed">
                <Dices size={16} />
              </button>
            </span>
            <span className="text-[11px] text-slate-500">Same seed ⇒ identical wheel arrangements.</span>
          </label>
          <label className="flex flex-col gap-1">
            <span className="label">Temporal Restoration target</span>
            <input
              type="number"
              min={3}
              max={60}
              value={trTarget ?? defaultTrTarget(count)}
              onChange={(e) => setTrTarget(Number(e.target.value))}
              className="input"
            />
            <span className="text-[11px] text-slate-500">
              Reaching it starts the final round. Default for {count} players: {defaultTrTarget(count)}
              {trTarget !== null && (
                <button className="ml-2 underline" onClick={() => setTrTarget(null)}>
                  reset
                </button>
              )}
            </span>
          </label>
          <label className="flex flex-col gap-1">
            <span className="label">Round limit (0 = none)</span>
            <input
              type="number"
              min={0}
              max={100}
              value={config.roundLimit}
              onChange={(e) => setConfig((c) => ({ ...c, roundLimit: Math.max(0, Number(e.target.value)) }))}
              className="input"
            />
            <span className="text-[11px] text-slate-500">Optional hard stop for short or test games.</span>
          </label>
        </fieldset>

        <details className="rounded-lg border border-white/10 p-3">
          <summary className="cursor-pointer text-xs uppercase tracking-[0.25em] text-brass-200">Balance settings</summary>
          <div className="mt-3">
            <BalanceEditor value={config} onChange={setConfig} players={count} />
          </div>
        </details>

        <fieldset className="flex flex-col gap-3">
          <legend className="label">Prototype rules (development assumptions)</legend>
          <label className="flex items-center justify-between gap-4 text-sm">
            <span>
              Origin ⊙ on the Gate wheel <span className="text-slate-500">(RD-50)</span>
            </span>
            <select
              className="input"
              value={config.originGateDeployment}
              onChange={(e) => setConfig((c) => ({ ...c, originGateDeployment: e.target.value as RuleConfig['originGateDeployment'] }))}
            >
              <option value="portal">Portal — only Future → Lab returns (rule)</option>
              <option value="wild">Wild — any column (old prototype)</option>
              <option value="blocked">Blocked — nothing (old prototype)</option>
            </select>
          </label>
          <label className="flex items-center justify-between gap-4 text-sm">
            <span>
              Selected profession restricts <span className="text-slate-500">(RD-16)</span>
            </span>
            <select
              className="input"
              value={config.professionRestriction}
              onChange={(e) => setConfig((c) => ({ ...c, professionRestriction: e.target.value as RuleConfig['professionRestriction'] }))}
            >
              <option value="deployOnly">Deployment only</option>
              <option value="allMoves">Every move</option>
              <option value="none">Nothing</option>
            </select>
          </label>
          <label className="flex items-center justify-between gap-4 text-sm">
            <span>Player wheel sectors</span>
            <select
              className="input"
              value={config.wheelLayout}
              onChange={(e) => setConfig((c) => ({ ...c, wheelLayout: e.target.value as RuleConfig['wheelLayout'] }))}
            >
              <option value="random">Random (shuffled per player)</option>
              <option value="ordered">Ordered (⊙ α β γ δ · Explorer → Chronomancer)</option>
            </select>
          </label>
          <label className="flex items-center justify-between gap-4 text-sm">
            <span>
              Future → Lab return requires ⊙ selected <span className="text-slate-500">(UR-01)</span>
            </span>
            <input
              type="checkbox"
              checked={config.returnRequiresOriginSelected}
              onChange={(e) => setConfig((c) => ({ ...c, returnRequiresOriginSelected: e.target.checked }))}
            />
          </label>
        </fieldset>

        <div className="flex justify-between">
          <button className="btn-secondary" onClick={() => setScreen('menu')}>
            Back
          </button>
          <button className="btn-primary" onClick={start}>
            <Play size={16} /> Begin reconstruction
          </button>
        </div>
      </div>
    </div>
  );
}
