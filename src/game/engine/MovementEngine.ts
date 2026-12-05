import { PROJECT_DECK_OF } from '../types/cards';
import { SEGMENT_BY_ID, SPACES, getSpace, specializationOf } from '../data/board';
import { GATE_IDS, RING_POSITIONS, type Profession, type Specialization, type Timeline, type WorkerSpaceDef } from '../types/board';
import type { RuleConfig } from '../rules/config';
import type { GameState, MoveTarget, PlayerState, Worker, WorkerLocation } from '../types/game';
import type { Pile } from '../types/resources';
import { cardSpotsFor } from './LabCardEngine';
import { actionPossible } from './ActionEngine';
import { sectorEnhancement, selectedEffects, selectedSymbols } from './EnhancementEngine';
import { toPile } from './EffectEngine';
import { addPiles, canAfford } from './ResourceEngine';
import {
  selectedGate,
  selectedGateSector,
  selectedProfession,
  selectedProfessionSector,
  spaceGates,
} from './RotationEngine';

/**
 * Legal worker movement (designer ruling RD-48, 2026-11-26).
 *
 * The selected profession (Profession wheel) picks ONE worker type. The selected Gate-wheel sector
 * picks what that worker type may do:
 *  • a Gate α–ε → one column of the board; one step inside it:
 *      deploy Lab → Past · advance Past → Present · advance Present → Future
 *  • Origin ⊙ (RD-50) → only Future → Origin → Lab returns, from any Future space.
 *    In the Lab the player chooses the profession return track (resources) or a card spot.
 * Plus RD-44: a board destination must be marked with the worker's profession or be unmarked.
 * Config `movementColumn: 'any'`, `professionRestriction`, `originGateDeployment` restore older prototypes.
 */
export type MoveKind = 'deploy' | 'advance-present' | 'advance-future' | 'return';

export interface MoveOption {
  workerId: string;
  kind: MoveKind;
  from: WorkerLocation;
  to: MoveTarget;
  /** Board destination only. */
  specialization?: Specialization;
  spaceTf: number;
  /** Counts as a qualifying movement for Future-ring rotation (§8.1). */
  qualifiesForFuture: boolean;
  /** Card-spot returns only. */
  cardLabel?: string;
  cardCost?: Pile;
}

/** What a return move will collect before its Lab action: both selected wheel sectors (RD-95) + portal (settled). */
export function returnCollectionPreview(state: GameState, playerIndex: number): Pile {
  const player = state.players[playerIndex] as PlayerState;
  let pile = state.board.portal.settled;
  if (state.turn.collected) return pile;
  for (const mech of ['gate', 'profession'] as const) {
    const sector = mech === 'gate' ? selectedGateSector(player) : selectedProfessionSector(state);
    const wheel = mech === 'gate' ? player.gateWheel : player.professionWheel;
    pile = addPiles(pile, wheel.sectors[sector]!.settled);
    const enh = sectorEnhancement(player, mech, sector);
    if (enh?.effect.kind === 'collectBonus') pile = addPiles(pile, toPile(enh.effect.pile));
  }
  return pile;
}

export function occupiedSpaces(state: GameState): Set<string> {
  const set = new Set<string>();
  for (const w of state.workers) if (w.location.zone === 'board') set.add(w.location.spaceId);
  return set;
}

export function workerTimeline(w: Worker): Timeline | 'lab' {
  return w.location.zone === 'board' ? w.location.timeline : 'lab';
}

/**
 * RD-44 (designer ruling): a space marked with professions accepts only those professions; an
 * unmarked space accepts any worker. Applies to every move onto the board.
 */
export function spaceAllows(config: RuleConfig, space: WorkerSpaceDef, profession: Profession): boolean {
  if (config.spotRestriction === 'any') return true;
  if (!space.preferred && !space.secondary) return true;
  return space.preferred === profession || space.secondary === profession;
}

function freeSpacesAtGate(state: GameState, timeline: Timeline, gate: number, occupied: Set<string>) {
  return SPACES.filter((s) => s.timeline === timeline && !occupied.has(s.id) && spaceGates(state, s).includes(gate));
}

/** Moves available to `playerIndex` given the current board, ignoring turn phase. */
export function computeMoves(state: GameState, playerIndex: number): MoveOption[] {
  const { config } = state;
  const player = state.players[playerIndex] as PlayerState;
  const occupied = occupiedSpaces(state);
  const gateTile = selectedGate(player);
  // Professions allowed to move under the restriction: the selected one, plus any 'alsoAllow'
  // Enhancement on the selected Profession sector (RD-35).
  const allowed = new Set([
    selectedProfession(state, playerIndex),
    ...(selectedSymbols(state, playerIndex, 'profession') as Profession[]), // RD-62: multi-profession tile
    ...selectedEffects(state, playerIndex, 'alsoAllow').map((e) => e.profession),
  ]);
  // An 'adjacentGates' Enhancement on the selected Gate sector also opens the two neighbouring Gates.
  const wideGate = selectedEffects(state, playerIndex, 'adjacentGates').length > 0;
  // The active column(s): the selected Gate (plus neighbours with that Enhancement); Origin = all or none.
  let columns: Set<number> | 'all';
  const gateSymbols = selectedSymbols(state, playerIndex, 'gate');
  // RD-91: a tile showing ⊙ also works as Origin (returns), wherever it is installed.
  const originOpen = gateTile === 'origin' || gateSymbols.includes('origin');
  // Origin as a portal opens no column: it is the return sector (RD-50).
  if (gateTile === 'origin' && config.originGateDeployment === 'wild') columns = 'all';
  else {
    const g = GATE_IDS.indexOf(gateTile as (typeof GATE_IDS)[number]);
    columns = new Set(g < 0 ? [] : wideGate ? [g, (g + 1) % RING_POSITIONS, (g + RING_POSITIONS - 1) % RING_POSITIONS] : [g]);
    // RD-62: a multi-Gate tile lets the player use any of its Gates (RD-91: also on the Origin sector).
    for (const sym of gateSymbols) {
      const k = GATE_IDS.indexOf(sym as (typeof GATE_IDS)[number]);
      if (k >= 0) columns.add(k);
    }
  }
  const inColumn = (gate: number) => columns === 'all' || columns.has(gate);
  /** RD-48: a worker already on the board may only move if it stands in the active column. */
  const mayLeave = (gate: number) => config.movementColumn === 'any' || inColumn(gate);
  const options: MoveOption[] = [];

  const boardOption = (w: Worker, kind: MoveKind, spaceId: string): MoveOption => {
    const space = getSpace(spaceId);
    return {
      workerId: w.id,
      kind,
      from: w.location,
      to: { zone: 'board', spaceId },
      specialization: specializationOf(space, w.profession),
      spaceTf: space.tf,
      qualifiesForFuture: kind === 'advance-future',
    };
  };

  // RD-75: the return track works like a stack — workers come home to its lowest free spot and are deployed
  // from its last occupied spot, so only that worker of each profession may go to the Past.
  const topSpot = new Map<string, number>();
  for (const w of state.workers) {
    if (w.owner !== playerIndex || w.location.zone !== 'lab-return') continue;
    topSpot.set(w.profession, Math.max(topSpot.get(w.profession) ?? -1, w.location.spot));
  }

  for (const w of state.workers) {
    if (w.owner !== playerIndex) continue;
    if (w.location.zone === 'lab-return' && w.location.spot !== topSpot.get(w.profession)) continue;
    const tl = workerTimeline(w);
    const restricted =
      config.professionRestriction === 'allMoves' ||
      (config.professionRestriction === 'deployOnly' && tl === 'lab');
    if (restricted && !allowed.has(w.profession)) continue;

    if (tl === 'lab') {
      const candidates = SPACES.filter((s) => s.timeline === 'past' && !occupied.has(s.id) && spaceGates(state, s).some(inColumn));
      for (const s of candidates) if (spaceAllows(config, s, w.profession)) options.push(boardOption(w, 'deploy', s.id));
    } else if (tl === 'past' || tl === 'present') {
      const loc = w.location as Extract<WorkerLocation, { zone: 'board' }>;
      // RD-77: a worker on a double sector stands in both of its columns.
      const gates = spaceGates(state, loc.spaceId).filter(mayLeave);
      if (!gates.length) continue;
      const nextTl: Timeline = tl === 'past' ? 'present' : 'future';
      const kind: MoveKind = tl === 'past' ? 'advance-present' : 'advance-future';
      const seenTargets = new Set<string>();
      for (const gate of gates) {
        for (const s of freeSpacesAtGate(state, nextTl, gate, occupied)) {
          if (seenTargets.has(s.id) || !spaceAllows(config, s, w.profession)) continue;
          seenTargets.add(s.id);
          options.push(boardOption(w, kind, s.id));
        }
      }
    } else if (tl === 'future') {
      if (config.returnRequiresOriginSelected && !originOpen) continue;
      if (config.originGateDeployment === 'portal') {
        // RD-50: returns happen only through the Origin sector — from any Future space.
        if (!originOpen) continue;
      } else if (!spaceGates(state, (w.location as Extract<WorkerLocation, { zone: 'board' }>).spaceId).some(mayLeave)) continue;
      options.push(...returnOptions(state, playerIndex, w));
    }
  }
  // RD-60: a worker may only go where it can carry out the action.
  return options.filter((m) => m.to.zone !== 'board' || actionPossible(state, getSpace(m.to.spaceId), m.specialization ?? 'neutral'));
}

/** Return moves of a worker: its return track, or a Lab card spot it can afford (RD-25). */
export function returnOptions(state: GameState, playerIndex: number, w: Worker): MoveOption[] {
  const player = state.players[playerIndex] as PlayerState;
  const options: MoveOption[] = [];
  {
    {
      options.push({
        workerId: w.id,
        kind: 'return',
        from: w.location,
        to: { zone: 'lab-return' },
        spaceTf: 0,
        qualifiesForFuture: true,
      });
      // Card worker spots (RD-25). Paid after this move's collections, so count those as available.
      const available = addPiles(player.inventory, returnCollectionPreview(state, playerIndex));
      for (const spot of cardSpotsFor(state, w)) {
        if (!canAfford(available, spot.cost)) continue;
        options.push({
          workerId: w.id,
          kind: 'return',
          from: w.location,
          to: { zone: 'lab-card', cardId: spot.cardId, mode: spot.mode, ...(spot.sector !== undefined ? { sector: spot.sector } : {}), ...(spot.discard ? { discard: spot.discard } : {}) },
          spaceTf: 0,
          qualifiesForFuture: true,
          cardLabel: spot.label,
          cardCost: spot.cost,
        });
      }
    }
  }
  return options;
}

/** Legal moves for the active player in the current turn phase. */
export function getLegalMoves(state: GameState): MoveOption[] {
  // RD-76: with free rotation a worker may move straight from the 'rotate' phase (turning a wheel is optional).
  if (state.turn.phase !== 'move' && !(state.config.freeRotation && state.turn.phase === 'rotate')) return [];
  // RD-60: after landing on a quick Origin spot, only that worker's return is left.
  if (state.turn.quickReturn) {
    const w = state.workers.find((x) => x.id === state.turn.quickReturn);
    return w ? returnOptions(state, state.currentPlayer, w) : [];
  }
  const moves = computeMoves(state, state.currentPlayer);
  return state.turn.mustQualify ? moves.filter((m) => m.qualifiesForFuture) : moves;
}

export function sameTarget(a: MoveTarget, b: MoveTarget): boolean {
  if (a.zone === 'lab-return') return b.zone === 'lab-return';
  if (a.zone === 'board') return b.zone === 'board' && a.spaceId === b.spaceId;
  return b.zone === 'lab-card' && a.cardId === b.cardId && a.mode === b.mode && (a.sector ?? null) === (b.sector ?? null) && (a.discard ?? null) === (b.discard ?? null);
}

const PROF_NAME: Record<Profession, string> = {
  explorer: 'Explorer', engineer: 'Engineer', scientist: 'Scientist', architect: 'Architect', chronomancer: 'Chronomancer',
};
const GATE_LABEL: Record<string, string> = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', origin: '⊙ Origin' };

const TIMELINE_NAME: Record<Timeline, string> = { past: 'Past', present: 'Present', future: 'Future' };

function actionName(segmentId: string, spaces: WorkerSpaceDef[]): string {
  const seg = SEGMENT_BY_ID.get(segmentId)!;
  if (seg.timeline === 'future' && spaces[0]?.discipline) return `${PROJECT_DECK_OF[spaces[0].discipline].toUpperCase()} PROJECT`;
  return seg.name.toUpperCase();
}

/**
 * Why the active player has no legal move in `state` (e.g. after a refused rotation), per action in
 * the selected Gate column: which action, on which Gate, and what is missing. Mirrors getLegalMoves.
 */
export function noMoveReason(state: GameState): string {
  const { config } = state;
  const pi = state.currentPlayer;
  const player = state.players[pi]!;
  const gate = selectedGate(player);
  const prof = selectedProfession(state, pi);
  const mine = state.workers.filter((w) => w.owner === pi);
  const restrictedFor = (from: Timeline | 'lab') =>
    config.professionRestriction === 'allMoves' || (config.professionRestriction === 'deployOnly' && from === 'lab');
  const plural = (from: Timeline | 'lab') => (restrictedFor(from) ? `${PROF_NAME[prof]}s` : 'workers');

  if (gate === 'origin' && config.originGateDeployment === 'portal') {
    return `No worker could move after this rotation: ⊙ Origin would be selected, where only ${plural('future')} in the Future can move (back to the Lab), and none of yours is there.`;
  }
  const g = GATE_IDS.indexOf(gate as (typeof GATE_IDS)[number]);
  const glyph = GATE_LABEL[gate] ?? gate;
  const occupied = occupiedSpaces(state);
  const lines: string[] = [];
  const steps: [Timeline, Timeline | 'lab'][] = [['past', 'lab'], ['present', 'past'], ['future', 'present']];
  for (const [tl, from] of steps) {
    const column = SPACES.filter((sp) => sp.timeline === tl && spaceGates(state, sp).includes(g));
    const bySegment = new Map<string, WorkerSpaceDef[]>();
    for (const sp of column) {
      const key = tl === 'future' ? `${sp.segmentId}|${sp.discipline}` : sp.segmentId;
      bySegment.set(key, [...(bySegment.get(key) ?? []), sp]);
    }
    const sources = mine.filter(
      (w) =>
        (!restrictedFor(from) || w.profession === prof) &&
        (from === 'lab'
          ? workerTimeline(w) === 'lab'
          : w.location.zone === 'board' && w.location.timeline === from && spaceGates(state, w.location.spaceId).includes(g)),
    );
    for (const [key, spaces] of bySegment) {
      const name = actionName(key.split('|')[0]!, spaces);
      const free = spaces.filter((sp) => !occupied.has(sp.id));
      let why: string;
      if (sources.length === 0) {
        why =
          from === 'lab'
            ? `none of your ${plural(from)} is available in the Lab`
            : `none of your ${plural(from)} stands in the ${TIMELINE_NAME[from]} under Gate ${glyph}`;
      } else if (free.length === 0) {
        why = 'all its spots are taken';
      } else if (!sources.some((w) => free.some((sp) => spaceAllows(config, sp, w.profession)))) {
        const marks = [...new Set(free.flatMap((sp) => [sp.preferred, sp.secondary].filter(Boolean) as Profession[]))];
        why = `its free spots are only for ${marks.map((m) => PROF_NAME[m]).join(' / ')}`;
      } else {
        why = 'no move found';
      }
      lines.push(`• Action ${name} (${TIMELINE_NAME[tl]}) cannot be used on Gate ${glyph}: ${why}.`);
    }
  }
  const sel = config.professionRestriction === 'none' ? `Gate ${glyph}` : `Gate ${glyph} and ${PROF_NAME[prof]}`;
  return [`No worker could move after this rotation (${sel} selected):`, ...lines].join('\n');
}

/** RD-63: one way to Recalibrate — which worker comes home, and through which wheel's selection. */
export interface RecalibrateOption {
  workerId: string;
  via: 'gate' | 'profession';
}

/**
 * RD-63: Recalibrate options for the active player before rotating: board workers standing in the selected
 * Gate's column(s) (not with ⊙ selected), or of the selected profession(s), Enhancement tiles included.
 */
export function recalibrateOptions(state: GameState): RecalibrateOption[] {
  if (!state.config.recalibrate || state.turn.phase !== 'rotate') return [];
  const pi = state.currentPlayer;
  const player = state.players[pi] as PlayerState;
  const gate = selectedGate(player);
  const columns = new Set<number>();
  if (gate !== 'origin') columns.add(GATE_IDS.indexOf(gate));
  // RD-62 / RD-91: every Gate on the selected tile, also on the Origin sector.
  for (const sym of selectedSymbols(state, pi, 'gate')) {
    const k = GATE_IDS.indexOf(sym as (typeof GATE_IDS)[number]);
    if (k >= 0) columns.add(k);
  }
  const professions = new Set<string>([selectedProfession(state, pi), ...selectedSymbols(state, pi, 'profession')]);
  const out: RecalibrateOption[] = [];
  for (const w of state.workers) {
    if (w.owner !== pi || w.location.zone !== 'board') continue;
    if (spaceGates(state, w.location.spaceId).some((g) => columns.has(g))) out.push({ workerId: w.id, via: 'gate' });
    if (professions.has(w.profession)) out.push({ workerId: w.id, via: 'profession' });
  }
  return out;
}
