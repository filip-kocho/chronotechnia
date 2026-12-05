import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { ALL_CARDS } from '../../game/data/cards';
import { useGameStore } from '../../game/state/gameStore';
import type { AnyCategory, Card, Effect } from '../../game/types/cards';
import { PROFESSIONS, type Profession } from '../../game/types/board';
import { PROFESSION_COLOR, PROFESSION_LABEL, ProfessionIcon } from '../ui/icons';
import { CardView } from '../cards/CardView';
import { CardInspector } from '../cards/CardInspector';
import { TYPE_ICON, typeLabel } from '../cards/cardIcons';

const CATEGORIES: AnyCategory[] = ['artifact', 'technology', 'facility', 'project', 'mastery', 'achievement', 'agenda', 'enhancement'];

const TYPES_BY_CATEGORY: Record<AnyCategory, string[]> = {
  artifact: ['records', 'tools', 'samples', 'anomalies', 'relics'],
  technology: ['energy', 'computation', 'fabrication', 'medicine', 'chronometry'],
  facility: ['production', 'research', 'power', 'engineering', 'institutional'],
  project: ['mechanical', 'quantum', 'temporal', 'biological', 'structural'],
  mastery: ['permanent', 'instant', 'triggered'],
  achievement: ['accessible', 'intermediate', 'ambitious'],
  agenda: ['specialization', 'diversification', 'reconstruction', 'industry', 'workforce', 'fractures'],
  enhancement: ['gate', 'profession'],
};

const PLURAL: Record<AnyCategory, string> = {
  artifact: 'Artifacts',
  technology: 'Technologies',
  facility: 'Facilities',
  project: 'Projects',
  mastery: 'Masteries',
  achievement: 'Achievements',
  agenda: 'Agendas',
  enhancement: 'Enhancements',
};

/** Which profession works the card's Lab spot. */
const SPOT: Partial<Record<AnyCategory, Profession>> = {
  technology: 'engineer',
  facility: 'architect',
  project: 'scientist',
  mastery: 'chronomancer',
  enhancement: 'explorer',
};

const SCIENTIFIC = new Set<AnyCategory>(['technology', 'facility', 'project']);

/** Every effect list on a card, for the Temporal Fracture filter. */
function allEffects(c: Card): Effect[] {
  switch (c.category) {
    case 'artifact':
      return c.discovery;
    case 'technology':
      return c.activation.effects;
    case 'facility':
      return [...c.level1.effects, ...c.level2.effects];
    case 'project':
      return [...c.initiation, ...c.stages.research.effects, ...c.stages.implementation.effects, ...c.stages.completion.effects];
    case 'mastery': {
      const hookFx = c.hook && 'effects' in c.hook ? c.hook.effects : [];
      return [...(c.effects ?? []), ...hookFx, ...c.recharge.effects];
    }
    default:
      return [];
  }
}

const tfKind = (c: Card): 'gain' | 'remove' | 'none' => {
  const fx = allEffects(c);
  if (fx.some((e) => e.op === 'gain' && (e.pile.tf ?? 0) > 0)) return 'gain';
  if (fx.some((e) => e.op === 'removeTf' || e.op === 'cleanseWheels')) return 'remove';
  if (c.category === 'mastery' && c.hook && (c.hook.kind === 'shieldSpaceTf' || c.hook.kind === 'absorbCollectedTf')) return 'remove';
  if (c.category === 'enhancement' && c.effect.kind === 'tfGuard') return 'remove';
  return 'none';
};

export function CatalogScreen() {
  const { setScreen, setInspect, catalogBack, game } = useGameStore();
  const backTo = catalogBack === 'game' && game ? 'game' : 'menu';
  const [category, setCategory] = useState<AnyCategory | 'all'>('all');
  const [type, setType] = useState<string>('all');
  const [reqs, setReqs] = useState<'all' | '1' | '2' | '3'>('all');
  const [tf, setTf] = useState<'all' | 'gain' | 'remove'>('all');
  const [spot, setSpot] = useState<Profession | 'all'>('all');
  const [query, setQuery] = useState('');

  const cards = useMemo(
    () =>
      ALL_CARDS.filter((c) => {
        if (category !== 'all' && c.category !== category) return false;
        if (type !== 'all' && c.type !== type) return false;
        if (reqs !== 'all' && (!SCIENTIFIC.has(c.category) || !('requires' in c) || c.requires.length !== Number(reqs))) return false;
        if (tf !== 'all' && tfKind(c) !== tf) return false;
        if (spot !== 'all' && SPOT[c.category] !== spot) return false;
        if (query && !`${c.name} ${c.id} ${c.flavor}`.toLowerCase().includes(query.toLowerCase())) return false;
        return true;
      }),
    [category, type, reqs, tf, spot, query],
  );

  const types = category === 'all' ? [] : TYPES_BY_CATEGORY[category];

  return (
    <div className="mx-auto max-w-[1500px] px-4 py-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="gilded font-display text-3xl font-bold tracking-[0.3em]">CARD CATALOG</h1>
        <button className="btn-secondary" onClick={() => setScreen(backTo)}>
          {backTo === 'game' ? 'Back to the game' : 'Back'}
        </button>
      </div>
      <p className="mb-4 text-sm text-slate-400">
        {ALL_CARDS.length} designs across eight categories. Values are prototype numbers awaiting a balance pass.
      </p>

      <div className="panel mb-4 flex flex-col gap-3 p-4 text-xs">
        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Category">
          <span className="label mb-0 w-24">Category</span>
          {(['all', ...CATEGORIES] as const).map((c) => (
            <button
              key={c}
              role="radio"
              aria-checked={category === c}
              className={`btn-sm ${category === c ? 'btn-sm-on' : ''}`}
              onClick={() => {
                setCategory(c);
                setType('all');
              }}
            >
              {c === 'all' ? 'All' : PLURAL[c]}
            </button>
          ))}
        </div>
        {types.length > 0 && (
          <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Type">
            <span className="label mb-0 w-24">Type</span>
            {['all', ...types].map((t) => {
              const Icon = t === 'all' ? null : TYPE_ICON[t]!;
              return (
                <button key={t} role="radio" aria-checked={type === t} className={`btn-sm ${type === t ? 'btn-sm-on' : ''}`} onClick={() => setType(t)}>
                  {Icon && <Icon size={12} />} {t === 'all' ? 'All' : typeLabel(t)}
                </button>
              );
            })}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Worker profession">
          <span className="label mb-0 w-24">Worker spot</span>
          <button role="radio" aria-checked={spot === 'all'} className={`btn-sm ${spot === 'all' ? 'btn-sm-on' : ''}`} onClick={() => setSpot('all')}>
            Any
          </button>
          {PROFESSIONS.map((p) => (
            <button
              key={p}
              role="radio"
              aria-checked={spot === p}
              className={`btn-icon ${spot === p ? 'btn-sm-on' : ''}`}
              onClick={() => setSpot(p)}
              title={PROFESSION_LABEL[p]}
              aria-label={PROFESSION_LABEL[p]}
            >
              <ProfessionIcon profession={p} size={14} color={PROFESSION_COLOR[p]} />
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Prerequisites">
          <span className="label mb-0 w-24">Requires</span>
          {(['all', '1', '2', '3'] as const).map((r) => (
            <button key={r} role="radio" aria-checked={reqs === r} className={`btn-sm ${reqs === r ? 'btn-sm-on' : ''}`} onClick={() => setReqs(r)}>
              {r === 'all' ? 'Any' : `${r} type${r === '1' ? '' : 's'}`}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Temporal Fracture effect">
          <span className="label mb-0 w-24">Fractures</span>
          {(
            [
              ['all', 'Any'],
              ['gain', 'Generates TF'],
              ['remove', 'Removes / cleanses TF'],
            ] as const
          ).map(([v, l]) => (
            <button key={v} role="radio" aria-checked={tf === v} className={`btn-sm ${tf === v ? 'btn-sm-on' : ''}`} onClick={() => setTf(v)}>
              {l}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2">
          <span className="label mb-0 w-24">Search</span>
          <span className="relative flex-1">
            <Search size={14} className="absolute left-2 top-2 text-slate-500" />
            <input className="input w-full pl-7" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="name, id or flavour text" />
          </span>
        </label>
      </div>

      <p className="mb-2 text-xs text-slate-400">{cards.length} cards</p>
      <div className="flex flex-wrap gap-3">
        {cards.map((c) => (
          <CardView key={c.id} cardId={c.id} onClick={() => setInspect(c.id)} />
        ))}
      </div>
      <CardInspector />
    </div>
  );
}
