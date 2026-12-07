import type { ReactNode } from 'react';
import {
  CircleArrowUp,
  CircleCheckBig,
  Cog,
  Flag,
  FlaskConical,
  GraduationCap,
  Hammer,
  Link2,
  Microscope,
  RefreshCw,
  Sparkles,
  Waves,
  type LucideIcon,
} from 'lucide-react';
import { getCard } from '../../game/data/cards';
import type { Card, PileSpec, ProjectStage } from '../../game/types/cards';
import { ARTIFACT_TYPES, FACILITY_TYPES, PROJECT_STAGES, PROJECT_TYPES, TECHNOLOGY_TYPES } from '../../game/types/cards';
import type { Profession } from '../../game/types/board';
import { PILE_KEYS } from '../../game/types/resources';
import { PROFESSION_COLOR, PROFESSION_LABEL, ProfessionIcon, ResourceIcon, RestorationIcon, TriangleMark } from '../ui/icons';
import { IconText, Lp } from '../ui/IconText';
import { CATEGORY_COLOR, CATEGORY_ICON, CATEGORY_LABEL, TYPE_ICON, typeLabel, TYPE_COLOR } from './cardIcons';
import { agendaText, conditionsText, effectsText, masteryText, passiveText } from './cardText';
import { EnhancementTile } from './EnhancementTile';
import { LabToken } from '../board/WorkerPiece';

/** Category feel (designer brief, 2026-11-29) and the background of the type line. */
const FEEL: Record<Card['category'], { tagline: string; typeBg: string }> = {
  artifact: { tagline: 'Recovered wonders', typeBg: 'rgba(176, 141, 60, 0.35)' }, // brass
  technology: { tagline: 'Scientific breakthroughs', typeBg: 'rgba(95, 168, 211, 0.3)' }, // blue
  facility: { tagline: 'Operational infrastructure', typeBg: 'rgba(111, 165, 122, 0.32)' }, // green
  project: { tagline: 'Civilization restored', typeBg: 'rgba(124, 92, 214, 0.35)' }, // purple
  mastery: { tagline: 'Temporal manipulation', typeBg: 'rgba(199, 128, 216, 0.22)' }, // light violet
  achievement: { tagline: 'Public milestones', typeBg: 'rgba(226, 189, 85, 0.32)' }, // golden
  agenda: { tagline: 'Secret institutional goals', typeBg: 'rgba(160, 98, 52, 0.4)' }, // bronze
  enhancement: { tagline: 'Machine modifications', typeBg: 'rgba(143, 179, 168, 0.25)' },
};

/**
 * A resource amount. `paid` marks it as something the player spends: one red ↓ before the whole group, as on
 * the board's spots (a cost paid when the worker spot is used).
 */
export function Cost({ pile, label, paid }: { pile: PileSpec; label?: string; paid?: boolean }) {
  const keys = PILE_KEYS.filter((k) => (pile[k] ?? 0) > 0);
  return (
    <span className="inline-flex flex-wrap items-center gap-1" aria-label={label ?? (paid && keys.length ? 'pay' : undefined)}>
      {keys.length === 0 && <span className="text-slate-400">free</span>}
      {paid && keys.length > 0 && <TriangleMark up={false} size={10} aria-label="pay" />}
      {keys.map((k) => (
        <span key={k} className="inline-flex items-center gap-0.5 font-mono">
          {pile[k]}
          <ResourceIcon kind={k} size={11} />
        </span>
      ))}
    </span>
  );
}

/** A Mastery recharge as one payment: its resource cost plus the TF it removes from your supply. */
function rechargePile(op: { cost: PileSpec; effects: { op: string; amount?: number }[] }): PileSpec {
  const tf = op.effects.reduce((n, e) => n + (e.op === 'removeTf' ? (e.amount ?? 0) : 0), 0);
  return tf ? { ...op.cost, tf: (op.cost.tf ?? 0) + tf } : op.cost;
}

/** Which science category a type belongs to (for its frame shape). */
const TYPE_CATEGORY: Record<string, 'artifact' | 'technology' | 'facility' | 'project'> = Object.fromEntries([
  ...ARTIFACT_TYPES.map((t) => [t, 'artifact']),
  ...TECHNOLOGY_TYPES.map((t) => [t, 'technology']),
  ...FACILITY_TYPES.map((t) => [t, 'facility']),
  ...PROJECT_TYPES.map((t) => [t, 'project']),
]);

/**
 * Frame shapes per category (designer request 2026-12-02), so a badge or requirement shows its tier by shape
 * as well as colour: Artifact = round, Technology = hexagon, Facility = square, Project = ribbon.
 * `chip` = the small square requirement icon; otherwise the text badge.
 */
function frameShape(category: string | undefined, chip: boolean): { clip?: string; radius?: string } {
  switch (category) {
    case 'artifact':
      return { radius: '9999px' };
    case 'technology':
      return { clip: chip ? 'polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%)' : 'polygon(6px 0, calc(100% - 6px) 0, 100% 50%, calc(100% - 6px) 100%, 6px 100%, 0 50%)' };
    case 'facility':
      return { radius: '0' };
    case 'project':
      return { clip: chip ? 'polygon(0 0, 100% 0, 100% 68%, 50% 100%, 0 68%)' : 'polygon(0 0, calc(100% - 7px) 0, 100% 50%, calc(100% - 7px) 100%, 0 100%, 6px 50%)' };
    default:
      return { radius: '4px' };
  }
}

/** A type's coloured frame: outline in the type colour, tinted fill; clip-path shapes get the outline from a wrapper. */
function TypeFrame({ type, chip, className = '', children, label }: { type: string; chip?: boolean; className?: string; children: ReactNode; label?: string }) {
  const c = TYPE_COLOR[type] ?? '#9aa3bb';
  const { clip, radius } = frameShape(TYPE_CATEGORY[type], !!chip);
  const fill = `linear-gradient(${c}44, ${c}44), #111726`;
  if (!clip) {
    return (
      <span className={`inline-flex items-center justify-center ${className}`} style={{ background: fill, border: `1px solid ${c}bb`, borderRadius: radius }} aria-label={label}>
        {children}
      </span>
    );
  }
  return (
    <span className="inline-flex" style={{ background: `${c}cc`, clipPath: clip, padding: 1 }} aria-label={label}>
      <span className={`inline-flex items-center justify-center ${className}`} style={{ background: fill, clipPath: clip }}>
        {children}
      </span>
    </span>
  );
}

/**
 * RD-81: a License / Contract token — the type's icon in its tier shape and colour (Technology = hexagon,
 * Facility = square).
 */
export function TypeToken({ type, size = 26 }: { type: string; size?: number }) {
  const Icon = TYPE_ICON[type]!;
  return (
    <TypeFrame type={type} chip className="" label={`${typeLabel(type)} token`}>
      <span className="inline-flex items-center justify-center" style={{ width: size, height: size }}>
        <Icon size={Math.round(size * 0.58)} color={TYPE_COLOR[type] ?? '#e5e8f2'} strokeWidth={2.4} />
      </span>
    </TypeFrame>
  );
}

/** Type icons only (requirements). */
function TypeIcons({ types }: { types: string[] }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1" title={`Requires owning: ${types.map(typeLabel).join(' + ')}`}>
      {types.map((t) => {
        const Icon = TYPE_ICON[t]!;
        return (
          <TypeFrame key={t} type={t} chip className="h-[18px] w-[18px]" label={typeLabel(t)}>
            <Icon size={11} color={TYPE_COLOR[t] ?? '#e5e8f2'} strokeWidth={2.4} />
          </TypeFrame>
        );
      })}
    </span>
  );
}

/** A labelled line: small leading icon, then content. */
function Line({ icon: Icon, title, children, dim, color }: { icon: LucideIcon; title: string; children: ReactNode; dim?: boolean; color?: string }) {
  return (
    <div className={`flex items-start gap-1.5 text-[11px] leading-snug ${dim ? 'opacity-45' : ''}`} title={title}>
      <Icon size={13} className="mt-px shrink-0" color={color ?? '#c9b98f'} aria-label={title} />
      <span className="min-w-0">{children}</span>
    </div>
  );
}

/**
 * The worker spot of a card, drawn on the row of the action it triggers; blinks when the selected returning worker
 * may take it. Designer request 2026-12-06: a worker on it is the same painted wooden token as on the main board.
 */
function WorkerSpot({ profession, occupantColor, ready }: { profession: Profession; occupantColor?: string; ready?: boolean }) {
  if (occupantColor) {
    const title = `${PROFESSION_LABEL[profession]} worker spot (occupied)`;
    return (
      <span className="inline-flex shrink-0 items-center justify-center" title={title} aria-label={title}>
        <LabToken worker={{ id: `spot-${profession}`, owner: 0, profession, location: { zone: 'lab-start' } }} color={occupantColor} selected={false} movable={false} />
      </span>
    );
  }
  return (
    <span
      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${ready ? 'hand-blink' : ''}`}
      style={{ borderColor: PROFESSION_COLOR[profession], background: occupantColor ?? 'rgba(0,0,0,0.35)' }}
      title={`${PROFESSION_LABEL[profession]} worker spot${occupantColor ? ' (occupied)' : ready ? ' — available' : ''}`}
      aria-label={`${PROFESSION_LABEL[profession]} worker spot`}
    >
      <ProfessionIcon profession={profession} size={13} color={occupantColor ? '#0a0d18' : PROFESSION_COLOR[profession]} />
    </span>
  );
}

/** A row led by the card's worker spot: the action that worker carries out. */
function SpotRow({ profession, occupantColor, ready, dim, title, children }: {
  profession: Profession; occupantColor?: string; ready?: boolean; dim?: boolean; title: string; children: ReactNode;
}) {
  return (
    <div className={`flex items-center gap-1.5 rounded-md bg-black/25 px-1.5 py-1 text-[11px] leading-snug ${dim ? 'opacity-45' : ''}`} title={title}>
      <WorkerSpot profession={profession} occupantColor={dim ? undefined : occupantColor} ready={dim ? false : ready} />
      <span className="min-w-0">{children}</span>
    </div>
  );
}

const STAGE_ICONS: LucideIcon[] = [Flag, Microscope, Cog, CircleCheckBig];
const STAGE_NAMES = ['Initiated', 'Researched', 'Implemented', 'Completed'];

export interface CardViewProps {
  cardId: string;
  compact?: boolean;
  level?: 1 | 2;
  stage?: ProjectStage;
  /** Colour of the worker occupying the card's spot, if any. */
  occupantColor?: string;
  /** Temporal Mastery: current charges. */
  charges?: number;
  /** Overrides shown when choosing (e.g. discounted price, why illegal). */
  price?: PileSpec;
  disabledReason?: string | null;
  highlight?: boolean;
  /** RD-58: a hand card that can be researched / built / started now. */
  blink?: boolean;
  /** The selected returning worker may take this card's worker spot. */
  spotReady?: boolean;
  onClick?: () => void;
  footer?: ReactNode;
}

/**
 * One card (designer card layout, 2026-11-29): category icon + name, ID top right, type on a coloured band,
 * then the category's own layout. Worker spots sit on the row of the action they trigger.
 */
export function CardView({ cardId, compact, level, stage, charges, occupantColor, price, disabledReason, highlight, blink, spotReady, onClick, footer }: CardViewProps) {
  const card = getCard(cardId);
  const color = CATEGORY_COLOR[card.category];
  const TypeIcon = TYPE_ICON[card.type]!;
  const CatIcon = CATEGORY_ICON[card.category];
  const feel = FEEL[card.category];

  // RD-62: an Enhancement is a sector tile — only its symbols, reward and cost.
  if (card.category === 'enhancement') {
    return (
      <article
        className={`card-frame relative flex flex-col gap-1 rounded-lg p-2 ${compact ? 'w-48' : 'w-56'} ${highlight ? 'ring-2 ring-teal-300/70' : ''} ${disabledReason ? 'opacity-70' : ''}`}
        style={{ ['--cat' as string]: color }}
        aria-label={`${CATEGORY_LABEL[card.category]} ${card.name}`}
      >
        <button type="button" onClick={onClick} disabled={!onClick} className="disabled:cursor-default" title={onClick ? 'Inspect card' : card.name}>
          <EnhancementTile cardId={card.id} width={compact ? 168 : 196} />
        </button>
        <span className="absolute right-2 top-2 font-mono text-[9px] text-slate-500">{card.id}</span>
        {disabledReason && <p className="text-[10px] text-amber-200">{disabledReason}</p>}
        {footer}
      </article>
    );
  }

  return (
    <article
      className={`card-frame relative flex flex-col gap-1.5 rounded-lg p-2 text-left ${compact ? 'w-48' : 'w-56'} ${highlight ? 'ring-2 ring-teal-300/70' : ''} ${blink ? 'hand-blink' : ''} ${disabledReason ? 'opacity-70' : ''}`}
      style={{ ['--cat' as string]: color }}
      aria-label={`${CATEGORY_LABEL[card.category]} ${card.name}`}
    >
      <button type="button" onClick={onClick} disabled={!onClick} className="flex flex-col gap-1 text-left disabled:cursor-default" title={onClick ? 'Inspect card' : undefined}>
        <span className="flex items-start gap-1.5 pr-9">
          <CatIcon size={15} color={color} className="mt-0.5 shrink-0" aria-hidden />
          <span className="line-clamp-2 font-display text-[13px] font-bold leading-tight text-white">{card.name}</span>
        </span>
        <span className="absolute right-2 top-2 font-mono text-[9px] text-slate-400">{card.id}</span>
        {TYPE_COLOR[card.type] ? (
          <span className="w-fit">
            <TypeFrame type={card.type} className={`gap-1 py-0.5 text-[10px] text-slate-100 ${card.category === 'technology' || card.category === 'project' ? 'px-2.5' : 'px-1.5'}`}>
              <TypeIcon size={11} color={TYPE_COLOR[card.type]} /> {typeLabel(card.type)}
            </TypeFrame>
          </span>
        ) : (
          <span className="inline-flex w-fit items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-slate-100" style={{ background: feel.typeBg }}>
            <TypeIcon size={11} /> {typeLabel(card.type)}
          </span>
        )}
      </button>

      {card.category === 'artifact' && (
        <Line icon={Sparkles} title="Discovery: what you gain when you find it">
          <IconText text={effectsText(card.discovery)} />
        </Line>
      )}

      {card.category === 'technology' && (
        <>
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <Line icon={Link2} title="Required Artifact types (owned, not consumed)">
              <TypeIcons types={card.requires as string[]} />
            </Line>
            <Line icon={FlaskConical} title="Research cost">
              <Cost pile={price ?? card.cost} paid />
            </Line>
          </div>
          <Line icon={GraduationCap} title="Learned ability (always active)">
            <IconText text={passiveText(card.learned)} />
          </Line>
          <SpotRow profession="engineer" occupantColor={occupantColor} ready={spotReady} title="Engineer activation: a returning Engineer pays and resolves this">
            <Cost pile={card.activation.cost} paid /> → <IconText text={effectsText(card.activation.effects)} />
          </SpotRow>
        </>
      )}

      {card.category === 'facility' && (
        <>
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <Line icon={Link2} title="Required Technology types (owned, not consumed)">
              <TypeIcons types={card.requires as string[]} />
            </Line>
            <Line icon={Hammer} title="Build cost">
              <Cost pile={price ?? card.cost} paid />
            </Line>
          </div>
          {/* Front: Level I */}
          {(level !== 2 || !compact) && (
            <>
              {!compact && <span className="text-[9px] uppercase tracking-[0.2em] text-slate-500">Level I side</span>}
              <SpotRow
                profession="architect"
                occupantColor={level !== 2 ? occupantColor : undefined}
                ready={level !== 2 && spotReady}
                dim={level === 2}
                title="Level I operation: a returning Architect pays and resolves this, or upgrades the Facility"
              >
                <Cost pile={card.level1.cost} paid /> → <IconText text={effectsText(card.level1.effects)} />
              </SpotRow>
              <div className={`flex items-center gap-1.5 rounded border border-white/10 px-1.5 py-0.5 text-[11px] ${level === 2 ? 'opacity-45' : ''}`} title="Upgrade to Level II (Architect)">
                <CircleArrowUp size={13} color="#c9b98f" aria-label="Upgrade cost" />
                <Cost pile={card.upgradeCost} paid />
                {card.upgradeEffects.length > 0 && (
                  <>
                    {' '}→ <IconText text={effectsText(card.upgradeEffects)} />
                  </>
                )}
              </div>
            </>
          )}
          {/* Back: Level II */}
          {(level === 2 || !compact) && (
            <>
              {!compact && <span className="text-[9px] uppercase tracking-[0.2em] text-slate-500">Level II side</span>}
              <SpotRow
                profession="architect"
                occupantColor={level === 2 ? occupantColor : undefined}
                ready={level === 2 && spotReady}
                dim={level === 1}
                title="Level II operation: a returning Architect pays and resolves this"
              >
                <Cost pile={card.level2.cost} paid /> → <IconText text={effectsText(card.level2.effects)} />
              </SpotRow>
              <Line icon={Waves} title="Advanced ability (passive, Level II only)" dim={level === 1}>
                <IconText text={passiveText(card.advanced)} />
              </Line>
            </>
          )}
        </>
      )}

      {card.category === 'project' && (
        <>
          {/* RD-66: the required Facility types are a requirement (to start the Project), not a development stage. */}
          <div className="flex items-center gap-2 text-[11px]">
            <Line icon={Link2} title="Required Facility types to start the Project (owned, not consumed)">
              <TypeIcons types={card.requires as string[]} />
            </Line>
          </div>
          <div className="flex items-stretch gap-1.5 rounded-md bg-black/25 p-1.5">
            <WorkerSpot profession="scientist" occupantColor={occupantColor} ready={spotReady} />
            <ol className="flex min-w-0 flex-1 flex-col gap-1" aria-label="Development">
              {[1, 2, 3].map((i) => {
                const Icon = STAGE_ICONS[i]!;
                const done = stage !== undefined && stage >= i + 1;
                const next = stage !== undefined && stage === i;
                const op = card.stages[PROJECT_STAGES[i - 1]!];
                return (
                  <li key={i} className={`flex items-center gap-1.5 text-[11px] ${next ? 'text-white' : 'text-slate-300'}`} title={`${STAGE_NAMES[i]}${done ? ' ✓' : next ? ' — next' : ''}`}>
                    <span
                      className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm border text-[9px] ${done ? 'border-violet-300 bg-violet-400 text-black' : 'border-slate-500'}`}
                      aria-label={done ? 'done' : 'open'}
                    >
                      {done ? '✓' : ''}
                    </span>
                    <Icon size={12} color={next ? '#e6dcff' : '#a99bd6'} aria-label={STAGE_NAMES[i]} />
                    <span className="min-w-0">
                      <Cost pile={op.cost} paid />
                      {/* RD-100: (cost) → (LP) on every stage. */}
                      {op.effects.length > 0 && (
                        <>
                          {' '}→ <IconText text={effectsText(op.effects)} />
                        </>
                      )}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
          {card.initiation.length > 0 && !compact && (
            <Line icon={Flag} title="On initiation">
              <IconText text={effectsText(card.initiation)} />
            </Line>
          )}
          <div className="flex items-center justify-between text-[12px]">
            <span className="inline-flex items-center gap-1 text-slate-400" title="Legacy Points over the three stages (earned stage by stage)">
              Σ <Lp value={card.lp} className="text-brass-100" />
            </span>
            <span className="inline-flex items-center gap-0.5 font-mono text-violet-200" title="Temporal Restoration, gained on completion">
              {card.tr}
              <RestorationIcon size={12} />
            </span>
          </div>
        </>
      )}

      {card.category === 'mastery' && (
        <>
          <Line icon={TYPE_ICON[card.type]!} title={`${typeLabel(card.type)} ability`} color={color}>
            <IconText text={masteryText(card)} />
          </Line>
          <div className="flex justify-center gap-1" aria-label={`${charges ?? card.capacity} of ${Math.max(card.capacity, charges ?? 0)} charges`} title="Charges">
            {Array.from({ length: Math.max(card.capacity, charges ?? 0) }, (_, i) => (
              <span key={i} className={`h-2.5 w-2.5 rotate-45 border border-fuchsia-300/70 ${i < (charges ?? card.capacity) ? 'bg-fuchsia-300' : 'bg-transparent'}`} />
            ))}
          </div>
          <SpotRow profession="chronomancer" occupantColor={occupantColor} ready={spotReady} title="Recharge (Chronomancer)">
            <RefreshCw size={12} className="inline text-fuchsia-200" aria-label="Recharge (Chronomancer)" /> {/* Removing TF on a recharge is paying TF out of your supply: shown as ↓ TF with the cost (designer 2026-12-02). */}
            <Cost pile={rechargePile(card.recharge)} paid />
            {card.recharge.effects.some((e) => e.op !== 'removeTf') && (
              <>
                {' '}→ <IconText text={effectsText(card.recharge.effects.filter((e) => e.op !== 'removeTf'))} />
              </>
            )}
          </SpotRow>
        </>
      )}

      {card.category === 'achievement' && (
        <>
          <p className="text-[11px] leading-snug text-slate-200">
            <IconText text={conditionsText(card.requires)} />
          </p>
          <div className="flex items-center justify-center rounded-md border border-amber-300/40 bg-amber-300/10 py-1 text-[13px]">
            <Lp value={card.lp} size={14} className="text-brass-100" />
          </div>
        </>
      )}

      {card.category === 'agenda' && (
        <>
          <p className="text-[11px] leading-snug text-slate-200">
            <IconText text={agendaText(card.scoring)} />
          </p>
          <div className="flex items-center justify-center gap-1 rounded-md border border-orange-300/30 bg-orange-900/20 py-1 text-[12px]">
            {card.scoring.kind === 'threshold' ? (
              <Lp value={card.scoring.lp} size={13} className="text-brass-100" />
            ) : (
              <>
                <Lp value={card.scoring.lpEach} size={13} className="text-brass-100" />
                <span className="text-[10px] text-slate-400">each{card.scoring.max !== undefined ? ` · max ${card.scoring.max}` : ''}</span>
              </>
            )}
          </div>
        </>
      )}


      {level === 2 && card.category === 'facility' && compact && (
        <span className="absolute right-2 top-6 rounded bg-emerald-700/70 px-1 text-[9px] font-bold">LV II</span>
      )}
      {disabledReason && <p className="text-[10px] text-amber-200">{disabledReason}</p>}
      {footer}
    </article>
  );
}
