import { selectedSymbols } from '../../game/engine/EnhancementEngine';
import { PROJECT_DECK_OF } from '../../game/types/cards';
import { memo, useLayoutEffect, useRef, useState } from 'react';
import { ACTIONS, SEGMENTS, SEGMENT_BY_ID, SPACES, specializationOf } from '../../game/data/board';
import { RING_STEP_DEG, ringSteps, selectedGate } from '../../game/engine/RotationEngine';
import { GATE_IDS, type Timeline, type WorkerSpaceDef } from '../../game/types/board';
import type { GameState, Worker } from '../../game/types/game';
import { annularSector, polar, textArc } from '../../game/utils/geometry';
import { previewAction } from '../../game/engine/ActionEngine';
import type { Profession, SegmentDef, Specialization } from '../../game/types/board';
import { CircleDot, UserPlus, Users, type LucideIcon, Hand } from 'lucide-react';
import { CATEGORY_COLOR, CATEGORY_ICON } from '../cards/cardIcons';
import { actionLabelParts, type LabelPart } from './actionSymbols';
import { GATE_GLYPH, GATE_NAME, PROFESSION_COLOR, PROFESSION_ICON, PROFESSION_LABEL, ResourceIcon, GAIN_COLOR, PAY_COLOR } from '../ui/icons';
import type { PileKey } from '../../game/types/resources';
import type { RuleConfig } from '../../game/rules/config';
import { OriginPortal } from './OriginPortal';
import { BOARD_TOKEN_SIZE, WorkerPiece } from './WorkerPiece';
import { hideSpotCard, showSpotCard, type SpotInfo } from './SpotHoverCard';
import { BasinFigure, SectorArt, figureInBasin } from './SectorArt';
import { gearPath } from './gear';

export interface BoardInteraction {
  /** Board spaces the selected worker (or any worker) may legally move to. */
  legalSpaces: Set<string>;
  /** Workers of the active player that have at least one legal move. */
  movableWorkers: Set<string>;
  selectedWorkerId: string | null;
  /** The selected worker may return through Origin. */
  canReturn: boolean;
  showIds: boolean;
  onSpace: (spaceId: string) => void;
  onWorker: (workerId: string) => void;
  onOrigin: () => void;
}

interface RingStyle {
  r0: number;
  r1: number;
  label: number;
  spaces: number;
  fills: [string, string];
  stroke: string;
  labelColor: string;
}

const RINGS: Record<Timeline, RingStyle> = {
  past: { r0: 330, r1: 448, label: 429, spaces: 377, fills: ['#3a2c1e', '#33271b'], stroke: '#a67c3d', labelColor: '#e7c486' },
  present: { r0: 222, r1: 322, label: 304, spaces: 261, fills: ['#1d3140', '#192b38'], stroke: '#5f93b5', labelColor: '#a9d3ef' },
  future: { r0: 112, r1: 214, label: 197, spaces: 152, fills: ['#2b2145', '#251c3c'], stroke: '#8f72d6', labelColor: '#cdbcff' },
};

/** Gear teeth on each ring's outer edge: height reaches the next band; ~18 board units per tooth. */
const GEAR: Record<Timeline, { teeth: number; h: number }> = {
  past: { teeth: 156, h: 6 },
  present: { teeth: 112, h: 7 },
  future: { teeth: 76, h: 7 },
};

const TIMELINE_NAME: Record<Timeline, string> = { past: 'PAST', present: 'PRESENT', future: 'FUTURE' };
const RING_TRANSITION = 'transform 1100ms cubic-bezier(0.45, 0.05, 0.2, 1)';

/**
 * Designer request 2026-12-06: workers in the laboratory are as big as on the main board. The board publishes the
 * on-screen diameter of its worker tokens as the CSS variable --worker-px; lab tokens (LabToken) size to it.
 */
function useBoardTokenSize(ref: React.RefObject<SVGSVGElement | null>) {
  useLayoutEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const root = document.documentElement;
    const update = () => {
      const w = svg.getBoundingClientRect().width;
      if (w > 0) root.style.setProperty('--worker-px', `${((w / 1048) * 2 * BOARD_TOKEN_SIZE).toFixed(1)}px`);
    };
    update();
    if (typeof ResizeObserver === 'undefined') return; // e.g. the component tests
    const ro = new ResizeObserver(update);
    ro.observe(svg);
    return () => ro.disconnect();
  }, [ref]);
}

export const MainBoard = memo(function MainBoard({ game, ui }: { game: GameState; ui: BoardInteraction }) {
  const active = game.players[game.currentPlayer]!;
  const gateTile = selectedGate(active);
  // An Enhancement tile with several Gates (α | β …) selects all of them: every one lights up.
  const selectedGates = new Set(
    selectedSymbols(game, game.currentPlayer, 'gate')
      .map((g) => GATE_IDS.indexOf(g as (typeof GATE_IDS)[number]))
      .filter((i) => i >= 0),
  );
  const workersBySpace = new Map<string, Worker>();
  for (const w of game.workers) if (w.location.zone === 'board') workersBySpace.set(w.location.spaceId, w);
  const svgRef = useRef<SVGSVGElement>(null);
  useBoardTokenSize(svgRef);

  return (
    <svg ref={svgRef} viewBox="-524 -524 1048 1048" className="h-full w-full select-none" role="img" aria-label="Chronotechnia main board">
      <defs>
        <radialGradient id="board-bg" r="0.5">
          <stop offset="0%" stopColor="#141a2e" />
          <stop offset="85%" stopColor="#0d1222" />
          <stop offset="100%" stopColor="#070a14" />
        </radialGradient>
        <linearGradient id="brass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#e9cf8a" />
          <stop offset="50%" stopColor="#b08d3c" />
          <stop offset="100%" stopColor="#6e5420" />
        </linearGradient>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="5" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        {/* Ring textures (Phase 6 artwork): etched hatching for the Past, blueprint grid for the Present. */}
        <pattern id="tex-past" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <line x1="0" y1="0" x2="0" y2="14" stroke="#e7c486" strokeWidth="1" opacity="0.07" />
        </pattern>
        <pattern id="tex-present" width="22" height="22" patternUnits="userSpaceOnUse">
          <path d="M 22 0 L 0 0 0 22" fill="none" stroke="#a9d3ef" strokeWidth="0.8" opacity="0.08" />
        </pattern>
        <BoardArtDefs />
      </defs>

      {/* Geared rim */}
      <g pointerEvents="none" aria-hidden>
        {Array.from({ length: 72 }, (_, i) => {
          const a = i * 5;
          const r0 = 512;
          const r1 = 519;
          return <path key={i} d={annularSector(r0, r1, a - 1.3, a + 1.3)} fill="url(#brass)" stroke="#3a2a0c" strokeWidth={0.6} />;
        })}
      </g>
      <BoardEngraving />
      <circle r={516} fill="url(#board-bg)" stroke="url(#brass)" strokeWidth={6} />
      <circle r={512.5} fill="none" stroke="#2a1f08" strokeWidth={1.5} pointerEvents="none" />
      <circle r={449} fill="none" stroke="#e9cf8a" strokeOpacity={0.12} strokeWidth={1} pointerEvents="none" />

      <GateRing selected={selectedGates} />
      {/* Engraved degree ticks on the Gate band */}
      <g pointerEvents="none" aria-hidden opacity={0.35}>
        {Array.from({ length: 120 }, (_, i) => {
          const a = i * 3;
          const p0 = polar(i % 5 === 0 ? 452 : 454, a);
          const p1 = polar(458, a);
          return <line key={i} x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="#e9cf8a" strokeWidth={i % 5 === 0 ? 1.2 : 0.6} />;
        })}
      </g>

      {/* Brass gear tracks in the gaps between the rings (designer request 2026-12-04); the rings' teeth run in them. */}
      <GearTrack r={218} width={8} />
      <GearTrack r={326} width={8} />
      <GearTrack r={451} width={5} />
      {(['past', 'present', 'future'] as const).map((tl) => (
        <Ring key={tl} timeline={tl} game={game} ui={ui} workersBySpace={workersBySpace} />
      ))}
      <GearTrack r={109} width={5} />

      {/* Fixed Gate-boundary guides, above the rings so alignment is always readable. */}
      <g pointerEvents="none" opacity={0.45}>
        {GATE_IDS.map((_, i) => {
          const a = i * RING_STEP_DEG - RING_STEP_DEG / 2;
          const p0 = polar(112, a);
          const p1 = polar(456, a);
          return <line key={i} x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="#e9cf8a" strokeWidth={1.5} strokeDasharray="2 6" />;
        })}
      </g>

      <OriginPortal game={game} highlighted={ui.canReturn} originSelected={gateTile === 'origin'} onClick={ui.onOrigin} />
    </svg>
  );
});

function GateRing({ selected }: { selected: Set<number> }) {
  return (
    <g>
      {GATE_IDS.map((g, i) => {
        const a0 = i * RING_STEP_DEG - RING_STEP_DEG / 2;
        const a1 = i * RING_STEP_DEG + RING_STEP_DEG / 2;
        const sel = selected.has(i);
        const flip = false; // designer 2026-12-02: text bottoms face the board centre everywhere
        return (
          <g key={g}>
            <path
              d={annularSector(454, 510, a0 + 0.6, a1 - 0.6)}
              fill={sel ? 'url(#gate-leaf-on)' : 'url(#gate-leaf)'}
              stroke={sel ? '#f3d27a' : '#7a6332'}
              strokeWidth={sel ? 3 : 1.5}
              filter={sel ? 'url(#glow)' : undefined}
            >
              <title>{`Gate ${GATE_NAME[g]} (fixed)${sel ? ' — selected by the active player' : ''}`}</title>
            </path>
            <path id={`gate-arc-${i}`} d={textArc(482, a0, a1, flip)} fill="none" />
            {[a0 + 2, a1 - 2].flatMap((a) =>
              [463, 501].map((rr) => {
                const p = polar(rr, a);
                return <circle key={`${a}-${rr}`} cx={p.x} cy={p.y} r={3.2} fill="url(#rivet)" stroke="#2a1f08" strokeWidth={0.8} pointerEvents="none" />;
              }),
            )}
            <text fontFamily="Cinzel, serif" fontSize={22} fontWeight={700} fill={sel ? '#fff1c4' : '#e3c477'} letterSpacing={3} dominantBaseline="middle" stroke="#1a1206" strokeWidth={3} paintOrder="stroke">
              <textPath href={`#gate-arc-${i}`} startOffset="50%" textAnchor="middle">
                {`${GATE_GLYPH[g]}  ${GATE_NAME[g].toUpperCase()}`}
              </textPath>
            </text>
          </g>
        );
      })}
    </g>
  );
}

function Ring({
  timeline,
  game,
  ui,
  workersBySpace,
}: {
  timeline: Timeline;
  game: GameState;
  ui: BoardInteraction;
  workersBySpace: Map<string, Worker>;
}) {
  const st = RINGS[timeline];
  // The active player's selected profession: their workers of it glow like the selected Gate.
  // All professions the selected Profession sector gives (an Enhancement tile may give several).
  const selProf = new Set(selectedSymbols(game, game.currentPlayer, 'profession') as Profession[]);
  const steps = ringSteps(game, timeline);
  const rotation = steps * RING_STEP_DEG;
  const segments = SEGMENTS.filter((s) => s.timeline === timeline);
  const spaces = SPACES.filter((s) => s.timeline === timeline);
  // Labels are drawn after the ring's artwork (grain, light, dividers) so the text stays crisp.
  const labelEls: React.ReactNode[] = [];

  return (
    <g style={{ transform: `rotate(${rotation}deg)`, transition: RING_TRANSITION }} data-ring={timeline}>
      {/* Designer request 2026-12-05: every ring is a gear — brass teeth on its outer edge turn with it. */}
      <path d={gearPath(st.r1 - 2, st.r1 + GEAR[timeline].h, GEAR[timeline].teeth, st.r1 - 4)} fill="url(#brass)" fillRule="evenodd" stroke="#2a1f08" strokeWidth={0.8} pointerEvents="none" />
      {segments.map((seg, i) => {
        const a0 = seg.startDeg;
        const a1 = seg.startDeg + seg.widthDeg;
        const action = ACTIONS[seg.actionId];
        // One label per action; a double Future sector (RD-68) carries one name stretched across it.
        const groups = new Map<string, string[]>();
        for (const sid of seg.spaceIds) {
          // RD-97: a Future sector carries one label, even the mixed Biological / Structural / Mechanical one.
          const k = seg.timeline === 'future' ? seg.id : (SPACES.find((sp) => sp.id === sid)?.discipline ?? seg.id);
          groups.set(k, [...(groups.get(k) ?? []), sid]);
        }
        const labels = [...groups.values()].map((ids, k, all) => ({
          key: all.length > 1 ? `${seg.id}-${k}` : seg.id,
          a0: a0 + (k * seg.widthDeg) / all.length,
          a1: a0 + ((k + 1) * seg.widthDeg) / all.length,
          ids,
        }));
        return (
          <g key={seg.id}>
            <path d={annularSector(st.r0, st.r1, a0, a1)} fill={st.fills[i % 2]} stroke={st.stroke} strokeWidth={2}>
              <title>{`${TIMELINE_NAME[timeline]} · ${seg.id} ${seg.name}
${action.summary}`}</title>
            </path>
            {timeline !== 'future' && (
              <path d={annularSector(st.r0, st.r1, a0, a1)} fill={`url(#tex-${timeline})`} pointerEvents="none" />
            )}
            {void labelEls.push(
              ...labels.map((l) => (
                <ActionLabel key={l.key} id={l.key} a0={l.a0} a1={l.a1} r={st.label} name={sectorName(seg, l.ids)} parts={actionLabelParts(seg, game.config, l.ids)} color={st.labelColor} />
              )),
            )}
          </g>
        );
      })}

      {timeline === 'future' && <Nebula r0={st.r0} r1={st.r1} />}
      <LatheGrain r0={st.r0} r1={st.r1} tint={st.labelColor} />
      {/* Light and shade across the ring's width: it reads as a raised, turned band of material. */}
      <circle r={(st.r0 + st.r1) / 2} fill="none" strokeWidth={st.r1 - st.r0} stroke={`url(#bevel-${timeline})`} pointerEvents="none" />
      {segments.map((seg) => (
        <SectorArt key={`art-${seg.id}`} seg={seg} r={st.spaces} r0={st.r0} labelR={st.label} color={st.labelColor} />
      ))}
      {segments.map((seg) => (
        <SegmentDivider key={`div-${seg.id}`} r0={st.r0} r1={st.r1} a={seg.startDeg} />
      ))}
      {labelEls}
      {segments.map((seg) => seg.basin && <OutpostBasin key={`basin-${seg.id}`} basin={seg.basin} r={st.spaces} game={game} segmentId={seg.id} />)}
      {timeline === 'future' && <Starfield r0={st.r0} r1={st.r1} />}
      {spaces.map((space) => (
        <Space key={space.id} space={space} r={st.spaces} ui={ui} worker={workersBySpace.get(space.id)} game={game} rotation={rotation} selProf={selProf} />
      ))}
    </g>
  );
}

/** Deterministic faint stars inside the Future band (decorative; rotates with the ring). */
const STARS = Array.from({ length: 70 }, (_, i) => {
  const a = (i * 137.508) % 360; // golden-angle spread
  const t = ((i * 7919) % 97) / 97;
  return { a, t, s: 0.6 + ((i * 31) % 10) / 10 };
});
function Starfield({ r0, r1 }: { r0: number; r1: number }) {
  return (
    <g pointerEvents="none" aria-hidden>
      {STARS.map((st, i) => {
        const p = polar(r0 + 8 + st.t * (r1 - r0 - 16), st.a);
        return (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r={st.s}
            fill="#e6dcff"
            opacity={0.25 + st.t * 0.45}
            className={i % 3 === 0 ? 'star' : undefined}
            style={i % 3 === 0 ? { animationDelay: `${(i % 9) * 0.6}s` } : undefined}
          />
        );
      })}
    </g>
  );
}

function spotSpecialization(space: WorkerSpaceDef): Specialization {
  const mark = space.preferred ?? space.secondary;
  return mark ? specializationOf(space, mark) : 'neutral';
}

/** Worker icon inside a spot: the profession allowed there, or "any worker" on a neutral spot (RD-44 / RD-52). */
function SpotWorker({ space }: { space: WorkerSpaceDef }) {
  const prof = space.preferred ?? space.secondary;
  if (!prof) return <Users x={-9} y={-9} width={18} height={18} color="#9aa3b5" strokeWidth={2} pointerEvents="none" />;
  const Icon = PROFESSION_ICON[prof];
  return <Icon x={-11} y={-11} width={22} height={22} color={PROFESSION_COLOR[prof]} strokeWidth={2.3} pointerEvents="none" />;
}

const EM = ' ';
const ICON_FONT = 17; // an em space at this size leaves room for one inline icon

/**
 * Sector label: the action name, then the action written with symbols and its capacity per spot
 * (e.g. "MATERIAL RECOVERY : GAIN 4/3/2/2/2 ▣"). Icons sit in em-space gaps of the text; their
 * places are read from the laid-out text, and the whole label shrinks if it would overrun its sector.
 */
function SectorLabel({ id, a0, a1, r, name, parts: allParts, fontSize, flip, color, onOverflow }: {
  id: string; a0: number; a1: number; r: number; name: string; parts: LabelPart[]; fontSize: number; flip: boolean; color: string;
  /** Called instead of shrinking when the label does not fit on its arc. */
  onOverflow?: () => void;
}) {
  const parts = allParts.filter((p): p is Exclude<LabelPart, { br: true }> => !('br' in p));
  const textRef = useRef<SVGTextElement>(null);
  const [scale, setScale] = useState(1);
  const [spots, setSpots] = useState<{ x: number; y: number; deg: number }[] | null>(null);
  const key = name + parts.map((p) => ('text' in p ? p.text : '◆')).join('');

  // Character index of each icon gap inside the whole <text>.
  const iconChars: number[] = [];
  let n = name.length;
  for (const p of parts) {
    if ('text' in p) n += p.text.length;
    else iconChars.push(n++);
  }

  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el || typeof el.getStartPositionOfChar !== 'function') return;
    const avail = (r * (a1 - a0 - 3) * Math.PI) / 180;
    const w = el.getComputedTextLength();
    if (w > avail && onOverflow) {
      onOverflow();
      return;
    }
    if (w > avail && scale > 0.55) {
      setScale((s) => Math.max(0.55, (s * avail) / w));
      return;
    }
    try {
      setSpots(
        iconChars.map((ci) => {
          const p0 = el.getStartPositionOfChar(ci);
          const p1 = el.getEndPositionOfChar(ci);
          const deg = (Math.atan2((p0.x + p1.x) / 2, -(p0.y + p1.y) / 2) * 180) / Math.PI;
          return { ...polar(r, deg), deg };
        }),
      );
    } catch {
      setSpots(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, fontSize, flip, scale, r, a0, a1]);

  const fs = fontSize * scale;
  const iconSize = ICON_FONT * scale * 0.95;
  return (
    <g pointerEvents="none">
      <path id={`arc-${id}`} d={textArc(r, a0 + 1, a1 - 1, flip)} fill="none" />
      <text ref={textRef} fontFamily="Cinzel, serif" fontSize={fs} fontWeight={700} fill={color} letterSpacing={1.1 * scale} dominantBaseline="middle">
        <textPath href={`#arc-${id}`} startOffset="50%" textAnchor="middle">
          {name}
          {parts.map((p, k) =>
            'text' in p ? (
              <tspan key={k} fontWeight={600} fill="#f2ead7" fontSize={fs * 0.92}>
                {/* Numbers and brackets in a monospace face: Cinzel's "1" reads as "I". */}
                {p.text.split(/([0-9/[\]()→−+]+)/).map((run, j) =>
                  j % 2 ? (
                    <tspan key={j} fontFamily="JetBrains Mono, monospace" fontWeight={500} letterSpacing={0}>
                      {run}
                    </tspan>
                  ) : (
                    run
                  ),
                )}
              </tspan>
            ) : (
              <tspan key={k} fontSize={ICON_FONT * scale} letterSpacing={0}>
                {EM}
              </tspan>
            ),
          )}
        </textPath>
      </text>
      {spots &&
        parts
          .filter((p): p is Extract<LabelPart, { icon: unknown }> => !('text' in p))
          .map((p, k) => {
            const at = spots[k];
            if (!at) return null;
            const Icon = p.icon;
            return (
              <g key={k} transform={`translate(${at.x} ${at.y}) rotate(${flip ? at.deg + 180 : at.deg})`} data-label-icon>
                <Icon x={-iconSize / 2} y={-iconSize / 2} width={iconSize} height={iconSize} color={p.color} strokeWidth={2.3} />
              </g>
            );
          })}
    </g>
  );
}

/** Font size of every action label (designer request 2026-12-04: all as on Excavation). */
const LABEL_FONT = 13;

/**
 * An action label at full size. If it does not fit its arc on one line it wraps onto two (designer request
 * 2026-12-04) instead of shrinking: at the label's `br` mark (e.g. before "/ LICENSE" or "OR RECRUIT"), else
 * after the sector name.
 */
function ActionLabel({ id, a0, a1, r, name, parts, color }: { id: string; a0: number; a1: number; r: number; name: string; parts: LabelPart[]; color: string }) {
  // Wrapped for this exact text only: a changed label is measured on one line again.
  const key = name + parts.map((p) => ('text' in p ? p.text : 'br' in p ? '|' : '◆')).join('');
  const [wrapped, setWrapped] = useState<string | null>(null);
  if (wrapped !== key) {
    return <SectorLabel id={id} a0={a0} a1={a1} r={r} name={name} parts={parts} fontSize={LABEL_FONT} flip={false} color={color} onOverflow={() => setWrapped(key)} />;
  }
  let cut = parts.findIndex((p) => 'br' in p);
  let rest: LabelPart[];
  if (cut >= 0) rest = parts.slice(cut + 1);
  else {
    // After the name and its ":".
    cut = parts.length && 'text' in parts[0]! && /^\s*:/.test(parts[0].text) ? 1 : 0;
    rest = parts.slice(cut);
  }
  const head = parts.slice(0, cut).filter((p) => !('br' in p));
  // Line 2 drops a leading " / " separator.
  if (rest[0] && 'text' in rest[0]) rest = [{ text: rest[0].text.replace(/^\s*\/\s*/, '').replace(/^\s+/, '') }, ...rest.slice(1)];
  return (
    <g>
      <SectorLabel id={id} a0={a0} a1={a1} r={r + 8} name={name} parts={head} fontSize={LABEL_FONT} flip={false} color={color} />
      <SectorLabel id={`${id}-2`} a0={a0} a1={a1} r={r - 8} name="" parts={rest} fontSize={LABEL_FONT} flip={false} color={color} />
    </g>
  );
}

/** Sector name without its ID; narrow Past sectors keep their last word, Future sectors the Project deck they draw (RD-64). */
function sectorName(seg: SegmentDef, spaceIds: string[]): string {
  const upper = seg.name.toUpperCase();
  let out = upper;
  if (seg.timeline === 'future') {
    const ds = new Set(spaceIds.map((id) => SPACES.find((sp) => sp.id === id)?.discipline));
    // RD-97: the mixed sector writes each Project type inside its action text (no separate name).
    if (ds.size > 1) return '';
    const d = SPACES.find((sp) => sp.id === spaceIds[0])?.discipline;
    out = d ? `${PROJECT_DECK_OF[d].toUpperCase()} PROJECT` : upper;
  } else if (seg.widthDeg < 40) out = upper.split(' ').slice(-1)[0]!;
  return out.replace(/ /g, ' ') + ' ';
}

/** RD-73: greyish fill of the hand spots (they take their sector's basin). */
export const HAND_FILL = '#3b3f4a';

/** RD-59: light purple fill of Future spots whose action is forfeit (counter 0); the Portal uses it too. */
export const FORFEIT_FILL = '#4d3f80';

/** Plain-text summary of a spot's own bonus (RD-60), for its tooltip. */
function bonusText(space: WorkerSpaceDef): string | null {
  const b = space.bonus;
  if (!b) return null;
  const parts = [
    b.materials && `+${b.materials} Materials`,
    b.knowledge && `+${b.knowledge} Knowledge`,
    b.credits && `+${b.credits} Credits`,
    b.energy && `+${b.energy} Energy`,
    b.artifact && `+${b.artifact} random Artifact`,
    b.mastery && `+${b.mastery} random Mastery`,
    b.worker && `+${b.worker} free worker(s) of your choice`,
    b.removeTf && `remove ${b.removeTf} TF`,
  ].filter(Boolean);
  return parts.length ? `Spot bonus: ${parts.join(', ')}` : null;
}

/** One extra on a spot's rim: a resource / Fracture, or a card, worker or Origin symbol. */
type Extra = { kind?: PileKey; icon?: LucideIcon; color?: string; paid: boolean; arrow?: boolean };

/**
 * What a spot itself adds or charges besides its action (RD-59 / RD-60): Fractures gained, resource / card /
 * worker bonuses, Fractures removed, the M1 / M2 discount (one icon per point) or surcharge, and the quick
 * Origin return.
 */
function spotExtras(space: WorkerSpaceDef, config: RuleConfig): Extra[] {
  const out: Extra[] = Array.from({ length: space.tf }, () => ({ kind: 'tf' as const, paid: false }));
  const b = space.bonus ?? {};
  for (const k of ['materials', 'knowledge', 'credits', 'energy'] as const) for (let i = 0; i < (b[k] ?? 0); i++) out.push({ kind: k, paid: false });
  for (let i = 0; i < (b.artifact ?? 0); i++) out.push({ icon: CATEGORY_ICON.artifact, color: CATEGORY_COLOR.artifact, paid: false });
  for (let i = 0; i < (b.mastery ?? 0); i++) out.push({ icon: CATEGORY_ICON.mastery, color: CATEGORY_COLOR.mastery, paid: false });
  for (let i = 0; i < (b.worker ?? 0); i++) out.push({ icon: UserPlus, color: '#9fd0a8', paid: false });
  for (let i = 0; i < (b.removeTf ?? 0); i++) out.push({ kind: 'tf', paid: true });
  const action = SEGMENT_BY_ID.get(space.segmentId)!.actionId;
  if (action === 'M1' || action === 'M2') {
    const d = space.value ?? config.marketDiscount[spotSpecialization(space)];
    const kind: PileKey = action === 'M1' ? 'knowledge' : 'materials';
    for (let i = 0; i < Math.abs(d); i++) out.push({ kind, paid: d < 0 });
  }
  if (space.quickReturn) out.push({ icon: CircleDot, color: '#f3d27a', paid: false, arrow: false });
  // RD-73: the hand spot takes the sector's basin.
  if (space.takeBasin) out.push({ icon: Hand, color: '#e8c89a', paid: false, arrow: false });
  return out;
}

/**
 * Icons centred on the spot's rim, from the upper right going clockwise. Each carries a small arrow beside
 * it: green up = gained, red down = paid / lost. The quick Origin symbol has no arrow.
 */
function SpotExtras({ space, r, config }: { space: WorkerSpaceDef; r: number; config: RuleConfig }) {
  const extras = spotExtras(space, config);
  if (!extras.length) return null;
  // Designer 2026-12-05: far enough apart that the black backings do not touch.
  const step = extras.length > 3 ? 56 : 68;
  return (
    <g pointerEvents="none">
      {extras.map((e, k) => {
        const p = polar(r + 5, 40 + k * step);
        const Icon = e.icon;
        return (
          <g key={k} transform={`translate(${p.x} ${p.y})`}>
            {/* black backing so icon and arrow read clearly over the rim and the board (designer 2026-12-05) */}
            <rect
              x={-11.5}
              y={-9.5}
              width={e.arrow !== false ? 29.5 : 19}
              height={19}
              rx={9.5}
              fill="#000"
              fillOpacity={0.88}
              stroke="#5a4a2a"
              strokeWidth={0.8}
            />
            {e.kind ? (
              <>
                <ResourceIcon kind={e.kind} size={14} x={-9} y={-7} color="#0b0f1c" strokeWidth={5} />
                <ResourceIcon kind={e.kind} size={14} x={-9} y={-7} />
              </>
            ) : Icon ? (
              <>
                <Icon x={-9} y={-7} width={14} height={14} color="#0b0f1c" strokeWidth={5} />
                <Icon x={-9} y={-7} width={14} height={14} color={e.color} strokeWidth={2.4} />
              </>
            ) : null}
            {e.arrow !== false && (
              <path
                d={e.paid ? 'M10 7.5 15.5 -3.5H4.5Z' : 'M10 -6.5 15.5 4.5H4.5Z'}
                fill={e.paid ? PAY_COLOR : GAIN_COLOR}
                stroke="#0b0f1c"
                strokeWidth={1.6}
                strokeLinejoin="round"
              />
            )}
          </g>
        );
      })}
    </g>
  );
}

function Space({
  space,
  r,
  ui,
  worker,
  game,
  rotation: _rotation,
  selProf,
}: {
  space: WorkerSpaceDef;
  r: number;
  ui: BoardInteraction;
  worker: Worker | undefined;
  game: GameState;
  rotation: number;
  selProf: Set<Profession>;
}) {
  const p = polar(r, space.baseAngle);
  const legal = ui.legalSpaces.has(space.id);
  const spec = space.preferred ? 'preferred' : space.secondary ? 'secondary' : null;
  const effect = previewAction(game, space, spotSpecialization(space));
  // One grey for every spot; the line tells the kind: bold = preferred, normal = secondary, dashed = neutral.
  const ringColor = '#8a8f9c';
  // Designer request 2026-12-05: a styled hover card (SpotHoverCard) instead of the slow browser tooltip.
  const quickFuture = space.timeline === 'future' && space.value === 0;
  const info: SpotInfo = {
    title: `${SEGMENT_BY_ID.get(space.segmentId)!.name} · ${space.id}`,
    effect: quickFuture
      ? 'No Project drawn'
      : `${effect.charAt(0).toUpperCase()}${effect.slice(1)}${space.discipline ? ` (${PROJECT_DECK_OF[space.discipline]} Projects)` : ''}`,
    who: space.preferred
      ? `${PROFESSION_LABEL[space.preferred]} only (best reward)`
      : space.secondary
        ? `${PROFESSION_LABEL[space.secondary]} only (second reward)`
        : 'Any worker (neutral reward)',
    extras: [
      space.tf ? `+${space.tf} Temporal Fracture (TF)` : null,
      bonusText(space),
      space.quickReturn ? 'The worker returns to the Lab at once' : null,
      space.takeBasin ? "Takes everything in this sector's basin" : null,
    ].filter((x): x is string => !!x),
    legal,
  };
  const tip = [info.title, info.effect, info.who, ...info.extras].join('\n');

  const onActivate = () => legal && ui.onSpace(space.id);
  // The bottom of every spot glyph faces the centre of the board (designer 2026-12-02).
  const facing = space.baseAngle;
  const upright = { transform: `translate(${p.x}px, ${p.y}px) rotate(${facing}deg)`, transition: RING_TRANSITION };

  return (
    <g
      onPointerEnter={(e) => showSpotCard(info, e.clientX, e.clientY)}
      onPointerMove={(e) => showSpotCard(info, e.clientX, e.clientY)}
      onPointerLeave={hideSpotCard}
    >
      <g style={upright}>
        <circle
          r={legal ? 23 : 20}
          fill={legal ? '#123a3f' : space.timeline === 'future' && space.value === 0 ? FORFEIT_FILL : space.takeBasin ? HAND_FILL : 'url(#spot-glass)'}
          stroke={legal ? '#6ff2e0' : ringColor}
          strokeWidth={legal ? 3 : spec === 'preferred' ? 3.2 : 1.5}
          strokeDasharray={!legal && !spec ? '4 3' : undefined}
          filter={legal ? 'url(#glow)' : 'url(#spot-shadow)'}
          className={legal ? 'legal-pulse cursor-pointer' : undefined}
          onClick={onActivate}
          tabIndex={legal ? 0 : -1}
          role={legal ? 'button' : undefined}
          aria-label={legal ? `Move to ${space.id}` : undefined}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onActivate()}
        >
          <desc>{tip}</desc>
        </circle>
        {!legal && <circle r={16.5} fill="none" stroke="#ffffff" strokeOpacity={0.08} strokeWidth={1} pointerEvents="none" />}
        {!legal && <circle r={22.6} fill="none" stroke="url(#bezel)" strokeWidth={2} pointerEvents="none" />}
        {/* Worker icon of the profession allowed on this spot (any worker on a neutral spot). */}
        {!worker && !ui.showIds && <SpotWorker space={space} />}
        {/* Spot extras centred on the rim: gained = plain icon, paid = icon in a circle (RD-59). */}
        <SpotExtras space={space} r={legal ? 23 : 20} config={game.config} />
        {ui.showIds && !worker && (
          <text fontSize={9} fill="#9aa3b5" textAnchor="middle" dominantBaseline="central" pointerEvents="none" fontFamily="JetBrains Mono, monospace">
            {space.id}
          </text>
        )}
        {worker && (
          <WorkerPiece
            worker={worker}
            color={game.players[worker.owner]!.color}
            selected={ui.selectedWorkerId === worker.id}
            highlight={worker.owner === game.currentPlayer && selProf.has(worker.profession)}
            movable={ui.movableWorkers.has(worker.id)}
            onClick={() => ui.onWorker(worker.id)}
          />
        )}
      </g>
    </g>
  );
}

/**
 * RD-72: the Lost Outpost basin — a bronze hollow following the sector's curve beside its spots. Each Gate wheel
 * rotation adds 1 resource of the Gate it stops on; the contents sit in one row, their bottoms toward the board centre.
 */
function OutpostBasin({ basin, r, game, segmentId }: { basin: { startDeg: number; widthDeg: number }; r: number; game: GameState; segmentId: string }) {
  // RD-73: Material Recovery / Ancient Archives hold one resource in a smaller basin.
  const single = segmentId === 'P3' ? 'materials' : segmentId === 'P4' ? 'knowledge' : null;
  const empty = { materials: 0, knowledge: 0, credits: 0, energy: 0, tf: 0 };
  const pile = single ? { ...empty, [single]: game.board.basins?.[segmentId as 'P3' | 'P4'] ?? 0 } : (game.board.outpost ?? empty);
  const half = single ? 22 : 34;
  const keys = (['materials', 'knowledge', 'credits', 'energy', 'tf'] as const).filter((k) => pile[k] > 0);
  const a0 = basin.startDeg + 2;
  const a1 = basin.startDeg + basin.widthDeg - 2;
  const mid = (a0 + a1) / 2;
  // Facing the centre of the board, turned over in the lower half (as the sector labels).
  const face = (a: number) => a; // bottoms toward the board centre
  return (
    <g pointerEvents="none">
      <path d={annularSector(r - half, r + half, a0, a1)} fill="#8a5a2b" fillOpacity={0.5} stroke="#d9a86a" strokeWidth={2} strokeLinejoin="round" />
      <path d={annularSector(r - half + 6, r + half - 6, a0 + 1.5, a1 - 1.5)} fill="#5e3b1a" fillOpacity={0.55} stroke="#b9854d" strokeOpacity={0.6} strokeWidth={1} />
      {figureInBasin({ id: segmentId }) && <BasinFigure id={segmentId} a={a0 + (a1 - a0) * 0.27} r={r} size={2 * half - 10} color="#f3d9a8" />}
      <title>{`${single ? 'Basin' : 'Outpost basin'}: ${keys.length ? keys.map((k) => `${pile[k]} ${k}`).join(', ') : 'empty'}`}</title>
      {keys.length === 0 ? (
        <g transform={`translate(${polar(r, mid).x} ${polar(r, mid).y}) rotate(${face(mid)})`}>
          <text textAnchor="middle" dominantBaseline="central" fontSize={single ? 10 : 12} fill="#e8c89a" opacity={0.7}>{single ? '0' : 'empty'}</text>
        </g>
      ) : (
        // One row along the basin, each resource facing the centre of the board.
        keys.map((k, i) => {
          const step = Math.min(7, (a1 - a0 - 4) / keys.length);
          const a = mid + (i - (keys.length - 1) / 2) * step;
          const p = polar(r, a);
          return (
            <g key={k} transform={`translate(${p.x} ${p.y}) rotate(${face(a)})`}>
              <text x={-3} textAnchor="end" dominantBaseline="central" fontSize={15} fontWeight={700} fill="#fbe7c4" stroke="#2a1a0a" strokeWidth={3} paintOrder="stroke">
                {pile[k]}
              </text>
              <ResourceIcon kind={k} size={16} x={-1} y={-8} />
            </g>
          );
        })
      )}
    </g>
  );
}

/* ───────────── Artwork (designer request 2026-12-04: artistic pleasure on the main board) ───────────── */

/** A radial gradient lighting a ring band from its inner edge (r0) to its outer edge (r1): shade, light, shade. */
function Bevel({ id, r0, r1, tint }: { id: string; r0: number; r1: number; tint: string }) {
  const o = (r: number) => `${(r / r1) * 100}%`;
  return (
    <radialGradient id={id} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={r1}>
      <stop offset={o(r0)} stopColor="#000" stopOpacity={0.7} />
      <stop offset={o(r0 + 3)} stopColor={tint} stopOpacity={0.28} />
      <stop offset={o(r0 + 22)} stopColor="#000" stopOpacity={0.05} />
      <stop offset={o((r0 + r1) / 2)} stopColor={tint} stopOpacity={0.1} />
      <stop offset={o(r1 - 20)} stopColor="#000" stopOpacity={0.05} />
      <stop offset={o(r1 - 3)} stopColor={tint} stopOpacity={0.26} />
      <stop offset="100%" stopColor="#000" stopOpacity={0.75} />
    </radialGradient>
  );
}

function BoardArtDefs() {
  return (
    <>
      <Bevel id="bevel-past" r0={RINGS.past.r0} r1={RINGS.past.r1} tint="#ffd99a" />
      <Bevel id="bevel-present" r0={RINGS.present.r0} r1={RINGS.present.r1} tint="#bfe6ff" />
      <Bevel id="bevel-future" r0={RINGS.future.r0} r1={RINGS.future.r1} tint="#e2d4ff" />
      <radialGradient id="spot-glass" cx="0.38" cy="0.3" r="0.8">
        <stop offset="0%" stopColor="#2c3554" />
        <stop offset="55%" stopColor="#0f1424" />
        <stop offset="100%" stopColor="#06080f" />
      </radialGradient>
      <filter id="spot-shadow" x="-40%" y="-40%" width="180%" height="180%">
        <feDropShadow dx="0" dy="2" stdDeviation="2.2" floodColor="#000" floodOpacity="0.65" />
      </filter>
      <linearGradient id="gate-leaf" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#30271a" />
        <stop offset="50%" stopColor="#1a150b" />
        <stop offset="100%" stopColor="#33291a" />
      </linearGradient>
      <linearGradient id="gate-leaf-on" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#8a6a26" />
        <stop offset="45%" stopColor="#5a4517" />
        <stop offset="100%" stopColor="#9b7a30" />
      </linearGradient>
      <radialGradient id="rivet" cx="0.35" cy="0.3" r="0.8">
        <stop offset="0%" stopColor="#fff4cf" />
        <stop offset="45%" stopColor="#c9a24e" />
        <stop offset="100%" stopColor="#5a4214" />
      </radialGradient>
      <linearGradient id="bezel" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#f6e2a4" />
        <stop offset="50%" stopColor="#9c7a33" />
        <stop offset="100%" stopColor="#4a3812" />
      </linearGradient>
      <radialGradient id="nebula-rose" r="0.5">
        <stop offset="0%" stopColor="#ff7ac8" stopOpacity="0.35" />
        <stop offset="100%" stopColor="#ff7ac8" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="nebula-azure" r="0.5">
        <stop offset="0%" stopColor="#6fc6ff" stopOpacity="0.3" />
        <stop offset="100%" stopColor="#6fc6ff" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="nebula-gold" r="0.5">
        <stop offset="0%" stopColor="#ffd88a" stopOpacity="0.22" />
        <stop offset="100%" stopColor="#ffd88a" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="portal-swirl" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0%" stopColor="#fff2c8" stopOpacity="0.32" />
        <stop offset="40%" stopColor="#b9a3ff" stopOpacity="0.14" />
        <stop offset="100%" stopColor="#0a0c18" stopOpacity="0" />
      </radialGradient>
    </>
  );
}

/** A brass gear track in the gap between two rings: a polished band with teeth cut into it. */
function GearTrack({ r, width }: { r: number; width: number }) {
  return (
    <g pointerEvents="none" aria-hidden>
      <circle r={r} fill="none" stroke="#120d04" strokeWidth={width + 3} />
      <circle r={r} fill="none" stroke="url(#brass)" strokeWidth={width} />
      <circle r={r} fill="none" stroke="#2a1f08" strokeWidth={width * 0.55} strokeDasharray="1.5 4.5" opacity={0.7} />
      <circle r={r - width / 2} fill="none" stroke="#fff1c4" strokeOpacity={0.35} strokeWidth={0.7} />
      <circle r={r + width / 2} fill="none" stroke="#000" strokeOpacity={0.5} strokeWidth={0.8} />
    </g>
  );
}

/** Fine engraved lines just outside the brass rim. */
function BoardEngraving() {
  return (
    <g pointerEvents="none" aria-hidden>
      <circle r={521.5} fill="none" stroke="#d9b866" strokeOpacity={0.35} strokeWidth={0.8} />
    </g>
  );
}

/** Fine concentric lathe marks across a ring: the band looks turned from metal. */
function LatheGrain({ r0, r1, tint }: { r0: number; r1: number; tint: string }) {
  const lines = [];
  for (let r = r0 + 5, k = 0; r < r1 - 3; r += 3.5, k++)
    lines.push(<circle key={r} r={r} fill="none" stroke={k % 4 === 0 ? tint : '#000'} strokeOpacity={k % 4 === 0 ? 0.07 : 0.12} strokeWidth={0.6} />);
  return (
    <g pointerEvents="none" aria-hidden>
      {lines}
    </g>
  );
}

/** A brass divider between two actions of a ring, riveted at both ends. */
function SegmentDivider({ r0, r1, a: angle }: { r0: number; r1: number; a: number }) {
  // An exactly vertical / horizontal line has a zero-width box, and the bounding-box brass gradient would then
  // draw nothing (only the dark underline showed, e.g. Excavation | Temporal Anomaly). Nudge it off the axis.
  const a = angle % 90 === 0 ? angle + 0.05 : angle;
  const p0 = polar(r0, a);
  const p1 = polar(r1, a);
  const q0 = polar(r0 + 7, a);
  const q1 = polar(r1 - 7, a);
  return (
    <g pointerEvents="none" aria-hidden>
      <line x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="#0d0903" strokeWidth={5} />
      <line x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="#b8924a" strokeWidth={2.4} />
      <line x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="url(#brass)" strokeWidth={2.4} />
      <circle cx={q0.x} cy={q0.y} r={3.4} fill="url(#rivet)" stroke="#2a1f08" strokeWidth={0.8} />
      <circle cx={q1.x} cy={q1.y} r={3.4} fill="url(#rivet)" stroke="#2a1f08" strokeWidth={0.8} />
    </g>
  );
}

/** Coloured clouds drifting through the Future band (they turn with the ring). */
const NEBULAE = [
  { a: 20, f: 0.35, w: 120, h: 60, g: 'nebula-rose' },
  { a: 95, f: 0.6, w: 140, h: 55, g: 'nebula-azure' },
  { a: 170, f: 0.45, w: 110, h: 60, g: 'nebula-gold' },
  { a: 235, f: 0.55, w: 150, h: 55, g: 'nebula-rose' },
  { a: 300, f: 0.4, w: 130, h: 60, g: 'nebula-azure' },
];
function Nebula({ r0, r1 }: { r0: number; r1: number }) {
  return (
    <g pointerEvents="none" aria-hidden>
      {NEBULAE.map((n, i) => {
        const p = polar(r0 + (r1 - r0) * n.f, n.a);
        return <ellipse key={i} cx={p.x} cy={p.y} rx={n.w / 2} ry={n.h / 2} transform={`rotate(${n.a} ${p.x} ${p.y})`} fill={`url(#${n.g})`} />;
      })}
    </g>
  );
}
