import type { RuleConfig } from '../../game/rules/config';
import { DEFAULT_CONFIG, makeConfig } from '../../game/rules/config';
import { RESOURCE_TYPES } from '../../game/types/resources';
import { ResourceIcon } from './icons';

/** Balance configuration (Phase 6): the numeric knobs and rule switches most worth tuning. */
export function BalanceEditor({ value, onChange, players = DEFAULT_CONFIG.playerCount }: { value: Partial<RuleConfig>; onChange: (v: Partial<RuleConfig>) => void; players?: number }) {
  // Defaults that scale with the player count (RD-55) are shown for the chosen count.
  const defaults = makeConfig({ playerCount: players });
  const get = <K extends keyof RuleConfig>(k: K): RuleConfig[K] => (value[k] ?? defaults[k]) as RuleConfig[K];
  const set = <K extends keyof RuleConfig>(k: K, v: RuleConfig[K]) => onChange({ ...value, [k]: v });
  const start = get('startingResources');
  const num = (label: string, v: number, on: (n: number) => void, min = 0, max = 20, hint?: string) => (
    <label className="flex items-center justify-between gap-3 text-sm" title={hint}>
      <span>{label}</span>
      <input type="number" min={min} max={max} value={v} onChange={(e) => on(Math.max(min, Number(e.target.value)))} className="input w-20 text-right" />
    </label>
  );
  const flag = (label: string, checked: boolean, on: (v: boolean) => void, hint: string) => (
    <label className="flex items-center justify-between gap-3 text-sm" title={hint}>
      <span>{label}</span>
      <input type="checkbox" checked={checked} onChange={(e) => on(e.target.checked)} />
    </label>
  );

  return (
    <div className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
      <div className="flex flex-col gap-2">
        <p className="text-[11px] uppercase tracking-[0.2em] text-slate-400">Starting resources</p>
        {RESOURCE_TYPES.map((k) => (
          <label key={k} className="flex items-center justify-between gap-3 text-sm">
            <ResourceIcon kind={k} size={15} />
            <input
              type="number"
              min={0}
              max={20}
              value={start[k]}
              onChange={(e) => set('startingResources', { ...start, [k]: Math.max(0, Number(e.target.value)) })}
              className="input w-20 text-right"
              aria-label={`Starting ${k}`}
            />
          </label>
        ))}
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-[11px] uppercase tracking-[0.2em] text-slate-400">Scoring &amp; markets</p>
        {num('LP lost per Fracture', get('tfPenaltyPerFracture'), (n) => set('tfPenaltyPerFracture', n), 0, 10)}
        {num('First-claimant Achievement bonus', get('achievementFirstBonus'), (n) => set('achievementFirstBonus', n), 0, 10)}
        {num('Max Research Agendas', get('maxActiveAgendas'), (n) => set('maxActiveAgendas', n), 1, 6, 'Default: players + 1')}
        {num('Market size (Technologies, Facilities)', get('marketSize'), (n) => set('marketSize', n), 1, 8, 'Default: players + 1')}
        {num('Wheel Enhancements shown', get('enhancementMarketSize'), (n) => set('enhancementMarketSize', n), 1, 8, 'Default: players + 1')}
        {num('Achievements shown', get('achievementDisplaySize'), (n) => set('achievementDisplaySize', n), 1, 8, 'RD-56 — default: players + 1')}
        {flag('Refill markets only at round start', get('marketRefill') === 'roundStart', (v) => set('marketRefill', v ? 'roundStart' : 'immediate'), 'RD-55: a taken card leaves an empty place; markets are refilled up to their size at the start of each round')}
        {num('Credits per card to replace a market', get('marketRefreshCostPerCard'), (n) => set('marketRefreshCostPerCard', n), 0, 5, 'RD-55: on your turn, pay this per open card to replace the whole market (0 = off)')}
      </div>
    </div>
  );
}
