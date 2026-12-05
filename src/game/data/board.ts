import {
  type SpotBonus,
  ActionId,
  Discipline,
  type GateTile,
  Profession,
  RING_POSITIONS,
  RING_STEP_DEG,
  SegmentDef,
  Specialization,
  Timeline,
  WorkerSpaceDef,
} from '../types/board';
import type { PileKey, ResourceType } from '../types/resources';

/**
 * Main-board geometry — baseline 25 / 15 / 5 layout (GAME_SPEC §1, UR-04).
 * Angles: degrees clockwise from 12 o'clock at ring step 0. Gate i is centred on i×90° (RD-69: four Gates).
 * Worker spots and their professions / Fractures: RD-52 (designer table, replaces RD-06).
 */

interface SpaceSpec {
  preferred?: Profession;
  secondary?: Profession;
  tf?: number;
  discipline?: Discipline;
  /** Future only: explicit gate for a space inside a multi-gate segment. */
  baseGate?: number;
  /** RD-97: explicit angle (degrees at ring step 0) instead of an even spread. */
  angle?: number;
  /** RD-59: per-spot counter override (see WorkerSpaceDef.value). */
  value?: number;
  /** RD-60 */
  bonus?: SpotBonus;
  quickReturn?: boolean;
  takeBasin?: boolean;
}

interface SegmentSpec {
  /** RD-72: spots share only this fraction of the sector (from its start); the rest is the basin. */
  spotSpan?: number;
  id: string;
  timeline: Timeline;
  actionId: ActionId;
  name: string;
  startDeg: number;
  widthDeg: number;
  spaces: SpaceSpec[];
}

/** RD-60: add Fractures / bonuses / quick return to the spot at `index` (0-based; negative from the end). */
function withExtras(spaces: SpaceSpec[], index: number, extra: Pick<SpaceSpec, 'tf' | 'bonus' | 'quickReturn'>): SpaceSpec[] {
  const i = index < 0 ? spaces.length + index : index;
  return spaces.map((sp, k) => (k === i ? { ...sp, ...extra } : sp));
}
const bonuses = (spaces: SpaceSpec[], ...list: [number, Pick<SpaceSpec, 'tf' | 'bonus' | 'quickReturn'>][]) =>
  list.reduce((acc, [i, extra]) => withExtras(acc, i, extra), spaces);

/** RD-73: the last spot becomes the hand spot (takes the sector's basin; no bonus of its own). */
const handSpot = (spaces: SpaceSpec[]): SpaceSpec[] => spaces.map((sp, k) => (k === spaces.length - 1 ? { ...sp, bonus: undefined, takeBasin: true } : sp));

/** RD-59: give the spot at `index` (0-based; negative counts from the end) its own counter. */
function withValue(spaces: SpaceSpec[], index: number, value: number): SpaceSpec[] {
  const i = index < 0 ? spaces.length + index : index;
  return spaces.map((sp, k) => (k === i ? { ...sp, value } : sp));
}

/**
 * Worker spots (designer table, 2026-11-28 — RD-52). Each entry is one spot, in order:
 * a profession, or 'any' (neutral), optionally with personal Temporal Fractures: 'any+1', 'any+2'.
 * The first profession listed is the preferred spot, the second the secondary one; neutral spots
 * are open to every profession (RD-44) and give the neutral reward.
 */
type SpotCode = Profession | 'any' | 'any+1' | 'any+2';

function spots(...codes: SpotCode[]): SpaceSpec[] {
  const profs = codes.filter((c): c is Profession => !c.startsWith('any'));
  return codes.map((c) => {
    if (c.startsWith('any')) return { tf: c === 'any+1' ? 1 : c === 'any+2' ? 2 : 0 };
    const prof = c as Profession;
    return profs.indexOf(prof) === 0 ? { preferred: prof, tf: 0 } : { secondary: prof, tf: 0 };
  });
}

/**
 * A Future action (RD-68): its profession spots — preferred (draw 3) and, on the double sectors, secondary
 * (draw 2) — an optional neutral spot (draw 1, +1 Energy) and the light purple neutral spot: counter 0 (the
 * action is forfeit), +1 TF and a quick return through Origin (RD-59 / RD-60).
 */
type FutureSpot = { prefer: Profession } | { second: Profession } | 'energy' | 'tfGate';
function future(discipline: Discipline, ...list: FutureSpot[]): SpaceSpec[] {
  return list.map((s) =>
    s === 'energy'
      ? { discipline, tf: 0, bonus: { energy: 1 } }
      : s === 'tfGate'
        ? { discipline, tf: 1, value: 0, quickReturn: true }
        : 'prefer' in s
          ? { discipline, preferred: s.prefer, tf: 0 }
          : { discipline, secondary: s.second, tf: 0 },
  );
}

const SEGMENT_SPECS: SegmentSpec[] = [
  // ── PAST — RD-69: five segments under four Gates (90° each); P1/P2 split the Alpha region ─────────────
  { id: 'P1', timeline: 'past', actionId: 'P1', name: 'Excavation', startDeg: -45, widthDeg: 45,
    spaces: bonuses(spots('explorer', 'scientist', 'any'), [2, { bonus: { materials: 1 } }]) },
  { id: 'P2', timeline: 'past', actionId: 'P2', name: 'Temporal Anomaly', startDeg: 0, widthDeg: 45,
    spaces: bonuses(spots('chronomancer', 'explorer'), [0, { bonus: { removeTf: 2 } }], [1, { bonus: { removeTf: 1 } }]) },
  // RD-73: every use adds 1 Materials to the basin; the last (hand) spot gains nothing itself but takes the basin.
  { id: 'P3', timeline: 'past', actionId: 'P3', name: 'Material Recovery', startDeg: 45, widthDeg: 90, spotSpan: 0.8,
    spaces: handSpot(bonuses(withValue(spots('architect', 'engineer', 'any', 'any+1', 'any+2'), -1, 0), [3, { tf: 1, bonus: { knowledge: 1 } }], [4, { tf: 2 }])) }, // 4/3/2/2/0
  // RD-73: every use adds 1 Knowledge to the basin; the last (hand) spot gains nothing itself but takes the basin.
  { id: 'P4', timeline: 'past', actionId: 'P4', name: 'Ancient Archives', startDeg: 135, widthDeg: 90, spotSpan: 0.8,
    spaces: handSpot(bonuses(withValue(spots('scientist', 'chronomancer', 'any', 'any+1', 'any+2'), -1, 0), [3, { tf: 1, bonus: { materials: 1 } }], [4, { tf: 2 }])) }, // 4/3/2/2/0
  // RD-72: Lost Outpost takes everything in its basin; spots gathered toward the primary spot, the basin beside them.
  { id: 'P5', timeline: 'past', actionId: 'P5', name: 'Lost Outpost', startDeg: 225, widthDeg: 90, spotSpan: 0.62,
    spaces: bonuses(spots('engineer', 'architect', 'any', 'any+1', 'any+2'), [1, { bonus: { materials: 1 } }], [2, { bonus: { worker: 1 } }], [3, { tf: 1, bonus: { artifact: 1 } }], [4, { tf: 2, bonus: { artifact: 1, mastery: 1 } }]) }, // RD-83: every spot takes the basin

  // ── PRESENT — RD-69: four segments; Recruitment Academy joined Scientific Council (Agenda OR recruit) ──
  { id: 'M1', timeline: 'present', actionId: 'M1', name: 'Research Institute', startDeg: -45, widthDeg: 90,
    spaces: withValue(spots('engineer', 'scientist', 'any', 'any'), -1, -1) }, // discount 2/1/0, 4th spot pays +1 Knowledge
  { id: 'M2', timeline: 'present', actionId: 'M2', name: 'Construction Complex', startDeg: 45, widthDeg: 90,
    spaces: withValue(spots('architect', 'engineer', 'any', 'any'), -1, -1) }, // discount 2/1/0, 4th spot pays +1 Materials
  { id: 'M3', timeline: 'present', actionId: 'M3', name: 'Research Grants', startDeg: 135, widthDeg: 90,
    spaces: bonuses(withValue(spots('explorer', 'chronomancer', 'any', 'any'), -1, 1), [2, { bonus: { energy: 1 } }], [3, { tf: 1, bonus: { energy: 1 } }]) }, // 4/3/2/1 Credits; RD-70: Explorer primary; RD-80: Chronomancer secondary (was Architect)
  { id: 'M5', timeline: 'present', actionId: 'M5', name: 'Scientific Council', startDeg: 225, widthDeg: 90,
    // RD-70: two primary spots (draw 3 Agendas / recruit for 3 Credits) and two secondary (draw 2 / recruit for 4); no spot bonuses.
    // RD-80: the second secondary spot is the Architect's (was a second Chronomancer spot).
    spaces: [{ preferred: 'scientist', tf: 0 }, { preferred: 'chronomancer', tf: 0 }, { secondary: 'explorer', tf: 0 }, { secondary: 'architect', tf: 0 }] }, // RD-69: Agenda OR recruit

  // ── FUTURE — RD-68 / RD-69 / RD-90 / RD-97: five Project types on three sectors.
  // RD-97: one half-ring sector with three spots — the worker placed decides the Project type it draws
  // (Explorer → Biological, Architect → Structural, Engineer → Mechanical; draw 3, keep 1).
  { id: 'F1', timeline: 'future', actionId: 'F', name: 'Biological / Structural / Mechanical Project', startDeg: -135, widthDeg: 180,
    spaces: [
      // Biological and Structural under δ, Mechanical under α — the columns they had before (RD-90).
      { discipline: 'biological', preferred: 'explorer', tf: 0, angle: -112.5 },
      { discipline: 'structural', preferred: 'architect', tf: 0, angle: -67.5 },
      { discipline: 'mechanical', preferred: 'engineer', tf: 0, angle: -22.5 },
      // RD-98: a neutral spot right of the Engineer, like the last Quantum / Temporal spots (1 TF, draws nothing, returns to the Gate).
      { discipline: 'mechanical', tf: 1, value: 0, quickReturn: true, angle: 22.5 },
    ] },
  { id: 'F2', timeline: 'future', actionId: 'F', name: 'Quantum Project', startDeg: 45, widthDeg: 90,
    spaces: future('quantum', { prefer: 'scientist' }, 'tfGate') }, // RD-92 / RD-98: like Temporal
  { id: 'F3', timeline: 'future', actionId: 'F', name: 'Temporal Project', startDeg: 135, widthDeg: 90,
    spaces: future('temporal', { prefer: 'chronomancer' }, 'tfGate') }, // RD-98: the middle (1 Energy) spot is gone
];

const mod = (a: number, m: number) => ((a % m) + m) % m;

function build() {
  const segments: SegmentDef[] = [];
  const spaces: WorkerSpaceDef[] = [];
  for (const seg of SEGMENT_SPECS) {
    const ids: string[] = [];
    const count = seg.spaces.length;
    seg.spaces.forEach((sp, i) => {
      const index = i + 1;
      const baseAngle = sp.angle ?? seg.startDeg + (seg.widthDeg * (seg.spotSpan ?? 1) * (i + 0.5)) / count;
      const id = `${seg.id}.${index}`;
      ids.push(id);
      spaces.push({
        id,
        timeline: seg.timeline,
        segmentId: seg.id,
        index,
        baseAngle,
        // Gate whose region contains the space centre.
        baseGate: sp.baseGate ?? mod(Math.round(baseAngle / RING_STEP_DEG), RING_POSITIONS),
        preferred: sp.preferred,
        secondary: sp.secondary,
        tf: sp.tf ?? 0,
        discipline: sp.discipline,
        ownColumn: sp.angle !== undefined || undefined,
        value: sp.value,
        bonus: sp.bonus,
        quickReturn: sp.quickReturn,
        takeBasin: sp.takeBasin,
      });
    });
    segments.push({
      id: seg.id,
      timeline: seg.timeline,
      actionId: seg.actionId,
      name: seg.name,
      startDeg: seg.startDeg,
      widthDeg: seg.widthDeg,
      spaceIds: ids,
      ...(seg.spotSpan && seg.spotSpan < 1
        ? { basin: { startDeg: seg.startDeg + seg.widthDeg * seg.spotSpan, widthDeg: seg.widthDeg * (1 - seg.spotSpan) } }
        : {}),
    });
  }
  return { segments, spaces };
}

const built = build();
export const SEGMENTS: readonly SegmentDef[] = built.segments;
export const SPACES: readonly WorkerSpaceDef[] = built.spaces;
export const SPACE_BY_ID: ReadonlyMap<string, WorkerSpaceDef> = new Map(SPACES.map((s) => [s.id, s]));
export const SEGMENT_BY_ID: ReadonlyMap<string, SegmentDef> = new Map(SEGMENTS.map((s) => [s.id, s]));

export function getSpace(id: string): WorkerSpaceDef {
  const s = SPACE_BY_ID.get(id);
  if (!s) throw new Error(`Unknown worker space ${id}`);
  return s;
}

export function specializationOf(space: WorkerSpaceDef, profession: Profession): Specialization {
  if (space.preferred === profession) return 'preferred';
  if (space.secondary === profession) return 'secondary';
  return 'neutral';
}

// ── Timeline action table (Phase 1) ─────────────────────────────────────────
export type CardSource = 'artifactDraw' | 'techDraw' | 'techMarket' | 'facilityMarket' | 'projectDraw' | 'masteryDraw' | 'agendaDraw';

export type ActionDef =
  | { kind: 'gain'; resource: ResourceType; amounts: Record<Specialization, number>; summary: string }
  | { kind: 'choice'; summary: string }
  | { kind: 'recruit'; summary: string }
  /** RD-53: exchange each Energy / Credit for `rates[spec]` Materials / Knowledge. */
  | { kind: 'exchange'; rates: Record<Specialization, number>; summary: string }
  /** RD-72: take everything in the Outpost basin. */
  | { kind: 'basin'; summary: string }
  /** Phase 3 card actions. `draws` = cards revealed by specialization; market actions use config.marketDiscount. */
  | {
      kind: 'card';
      source: CardSource;
      summary: string;
      draws?: Record<Specialization, number>;
      /** RD-52: the specialization discount (config.marketDiscount, 2/1/0) applies to this resource only. */
      discountResource?: ResourceType;
    }
  | { kind: 'placeholder'; summary: string; draws?: Record<Specialization, number> };

const draws = { neutral: 1, secondary: 2, preferred: 3 };

export const ACTIONS: Record<ActionId, ActionDef> = {
  P1: { kind: 'card', source: 'artifactDraw', summary: 'Discover an Artifact (draw N, keep 1)', draws },
  P2: { kind: 'card', source: 'masteryDraw', summary: 'Discover a Temporal Mastery (draw N, keep 1)', draws },
  P3: { kind: 'gain', resource: 'materials', amounts: { neutral: 2, secondary: 3, preferred: 4 }, summary: 'Gain Materials' },
  P4: { kind: 'gain', resource: 'knowledge', amounts: { neutral: 2, secondary: 3, preferred: 4 }, summary: 'Gain Knowledge' },
  P5: { kind: 'basin', summary: 'Take everything in the Outpost basin' },
  M1: { kind: 'card', source: 'techMarket', summary: 'Research a Technology from the market', discountResource: 'knowledge' },
  M2: { kind: 'card', source: 'facilityMarket', summary: 'Construct a Facility from the market', discountResource: 'materials' },
  M3: { kind: 'gain', resource: 'credits', amounts: { neutral: 2, secondary: 3, preferred: 4 }, summary: 'Gain Credits' },
  M5: { kind: 'card', source: 'agendaDraw', summary: 'Scientific Council (draw N Agendas, keep 1 — or recruit)', draws },
  F: { kind: 'card', source: 'projectDraw', summary: 'Acquire a Project (draw N, keep 1)', draws },
};

/** RD-72: what each Gate adds to the Outpost basin when a Gate wheel stops on it. */
export const GATE_RESOURCE: Record<GateTile, PileKey> = { alpha: 'materials', beta: 'knowledge', gamma: 'credits', delta: 'energy', origin: 'tf' };

export const PROFESSION_RETURN_REWARD: Record<Profession, ResourceType | 'removeTf'> = {
  explorer: 'materials',
  engineer: 'energy',
  scientist: 'knowledge',
  architect: 'credits',
  chronomancer: 'removeTf',
};
