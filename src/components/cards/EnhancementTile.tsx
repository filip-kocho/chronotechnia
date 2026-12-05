import { Layers2, RectangleVertical, User } from 'lucide-react';
import { getEnhancement } from '../../game/data/cards';
import type { Profession } from '../../game/types/board';
import type { PileSpec, TileGain } from '../../game/types/cards';
import { PILE_KEYS, type PileKey } from '../../game/types/resources';
import { annularSector } from '../../game/utils/geometry';
import { CATEGORY_COLOR, CATEGORY_ICON } from './cardIcons';
import { GAIN_COLOR, GATE_GLYPH, PAY_COLOR, PROFESSION_COLOR, PROFESSION_ICON, ResourceIcon, TriangleMark } from '../ui/icons';

const GATE_SYMBOL: Record<string, string> = { alpha: GATE_GLYPH.alpha, beta: GATE_GLYPH.beta, gamma: GATE_GLYPH.gamma, delta: GATE_GLYPH.delta, origin: GATE_GLYPH.origin }; // RD-91: ⊙ too

/** The symbols of a tile side by side, separated by "|" (OR): Gate glyphs or profession icons, centred at (0, 0). */
export function TileSymbols({ symbols, size = 22 }: { symbols: string[]; size?: number }) {
  const gap = size * 1.55;
  const x0 = -((symbols.length - 1) * gap) / 2;
  return (
    <g>
      {symbols.slice(1).map((_, i) => (
        <text key={`sep${i}`} x={x0 + (i + 0.5) * gap} y={0} textAnchor="middle" dominantBaseline="central" fontSize={size * 0.8} fill="#7d8aa3">
          |
        </text>
      ))}
      {symbols.map((s, i) => {
        const x = x0 + i * gap;
        if (GATE_SYMBOL[s]) {
          return (
            <text key={s} x={x} y={0} textAnchor="middle" dominantBaseline="central" fontSize={size} fontFamily="Cinzel, serif" fill="#f0d897">
              {GATE_SYMBOL[s]}
            </text>
          );
        }
        const Icon = PROFESSION_ICON[s as Profession];
        return <Icon key={s} x={x - size / 2} y={-size / 2} width={size} height={size} color={PROFESSION_COLOR[s as Profession]} strokeWidth={2.2} />;
      })}
    </g>
  );
}

/** The reward of a tile: one green ▲ before what you gain — or one red ▼ before the Fractures you remove. */
export function TileGainIcons({ gain, size = 13 }: { gain?: TileGain; size?: number }) {
  if (!gain) return null;
  const items: { node: React.ReactNode; key: string }[] = [];
  if (gain.pile) {
    for (const k of PILE_KEYS) for (let i = 0; i < (gain.pile[k] ?? 0); i++) items.push({ key: `${k}${i}`, node: <ResourceIcon kind={k} size={size} /> });
  }
  if (gain.removeTf) for (let i = 0; i < gain.removeTf; i++) items.push({ key: `rtf${i}`, node: <ResourceIcon kind="tf" size={size} /> });
  if (gain.choice === 'anyResource') items.push({ key: 'any', node: <Layers2 size={size} color="#e5e8f2" aria-label="any resource" /> });
  if (gain.choice === 'artifactOrMastery') {
    const A = CATEGORY_ICON.artifact;
    const M = CATEGORY_ICON.mastery;
    items.push({ key: 'a', node: <A size={size} color={CATEGORY_COLOR.artifact} /> });
    items.push({ key: 'or', node: <span className="text-[9px] text-slate-400">/</span> });
    items.push({ key: 'm', node: <M size={size} color={CATEGORY_COLOR.mastery} /> });
  }
  return (
    <span className="inline-flex items-center gap-0.5">
      <TriangleMark up={!gain.removeTf} size={11} aria-label={gain.removeTf ? 'remove' : 'gain'} />
      {items.map((i) => (
        <span key={i.key} className="inline-flex">
          {i.node}
        </span>
      ))}
    </span>
  );
}

/** The tile reward drawn in SVG (for tiles installed on a wheel), centred at (0, 0): ▲ / ▼ then the icons. */
export function TileGainSvg({ gain, size = 13 }: { gain?: TileGain; size?: number }) {
  if (!gain) return null;
  type Item = { key: string; kind?: PileKey; node?: React.ReactNode };
  const items: Item[] = [];
  if (gain.pile) for (const k of PILE_KEYS) for (let i = 0; i < (gain.pile[k] ?? 0); i++) items.push({ key: `${k}${i}`, kind: k });
  if (gain.removeTf) for (let i = 0; i < gain.removeTf; i++) items.push({ key: `rtf${i}`, kind: 'tf' });
  if (gain.choice === 'anyResource') items.push({ key: 'any', node: <Layers2 width={size} height={size} color="#e5e8f2" /> });
  if (gain.choice === 'artifactOrMastery') {
    const A = CATEGORY_ICON.artifact;
    const M = CATEGORY_ICON.mastery;
    items.push({ key: 'a', node: <A width={size} height={size} color={CATEGORY_COLOR.artifact} /> });
    items.push({ key: 'm', node: <M width={size} height={size} color={CATEGORY_COLOR.mastery} /> });
  }
  const step = size + 2;
  const total = (items.length + 1) * step;
  const x0 = -total / 2;
  const up = !gain.removeTf;
  return (
    <g>
      <path
        transform={`translate(${x0 + 1} ${-size / 2})`}
        d={up ? `M${size / 2} 1 ${size - 1} ${size - 2}H1Z` : `M${size / 2} ${size - 1} ${size - 1} 2H1Z`}
        fill={up ? GAIN_COLOR : PAY_COLOR}
        stroke="#0b0f1c"
        strokeWidth={0.9}
      />
      {items.map((it, i) => (
        <g key={it.key} transform={`translate(${x0 + (i + 1) * step} ${-size / 2})`}>
          {it.kind ? <ResourceIcon kind={it.kind} size={size} /> : it.node}
        </g>
      ))}
    </g>
  );
}

/**
 * Cost in small print: one red ▼ before everything paid (resources, a discarded card or worker), then one
 * green ▲ before the Fractures taken.
 */
export function TileCost({ cost, discard }: { cost: PileSpec; discard?: 'card' | 'worker' }) {
  const paid = PILE_KEYS.filter((k) => k !== 'tf' && (cost[k] ?? 0) > 0);
  const pays = paid.length > 0 || !!discard;
  return (
    <span className="inline-flex flex-wrap items-center justify-center gap-1 font-mono text-[9px] text-slate-400">
      {pays && <TriangleMark up={false} size={9} aria-label="pay" />}
      {paid.map((k) => (
        <span key={k} className="inline-flex items-center gap-px">
          {cost[k]}
          <ResourceIcon kind={k} size={10} />
        </span>
      ))}
      {discard === 'card' && (
        <span className="inline-flex items-center gap-px" title="Discard 1 card" aria-label="Discard 1 card">
          <RectangleVertical size={10} className="text-slate-200" />
        </span>
      )}
      {discard === 'worker' && (
        <span className="inline-flex items-center gap-px" title="Discard 1 worker" aria-label="Discard 1 worker">
          <User size={10} className="text-slate-200" />
        </span>
      )}
      {(cost.tf ?? 0) > 0 && (
        <span className="inline-flex items-center gap-px" title="Take Temporal Fractures">
          <TriangleMark up size={9} aria-label="take" />
          {cost.tf}
          <ResourceIcon kind="tf" size={10} />
        </span>
      )}
    </span>
  );
}

/**
 * A Wheel Enhancement drawn as the sector part it replaces (RD-62): a wedge with only its symbols, the
 * reward under them and the cost in small print near the narrow (centre) end.
 */
export function EnhancementTile({ cardId, width = 176 }: { cardId: string; width?: number }) {
  const card = getEnhancement(cardId);
  const tile = card.effect.kind === 'tile' ? card.effect : null;
  const half = 36; // both wheels have five 72° sectors (RD-69: four Gates + Origin)
  const accent = card.type === 'gate' ? '#f1c75b' : '#a9d3ef';
  return (
    <div className="relative mx-auto" style={{ width }} aria-label={`${card.type === 'gate' ? 'Gate' : 'Profession'} tile ${card.name}`}>
      <svg viewBox="-110 -128 220 116" className="w-full">
        <path d={annularSector(26, 124, -half, half)} fill="#141a2b" stroke={accent} strokeWidth={2.5} />
        {tile && (
          <g transform="translate(0 -92)">
            <TileSymbols symbols={tile.symbols} size={tile.symbols.length > 2 ? 22 : 26} />
          </g>
        )}
      </svg>
      {tile?.gain && (
        <div className="pointer-events-none absolute inset-x-0 flex justify-center" style={{ top: '50%' }}>
          <TileGainIcons gain={tile.gain} />
        </div>
      )}
      {/* Cost in small print below the sector's inner arc. */}
      <div className="-mt-0.5 flex justify-center">
        <TileCost cost={card.cost} discard={card.discard} />
      </div>
    </div>
  );
}
