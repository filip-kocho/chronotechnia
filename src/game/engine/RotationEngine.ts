import { GATE_RESOURCE, SEGMENT_BY_ID, getSpace } from '../data/board';
import { GATE_TILES, RING_POSITIONS, RING_STEP_DEG, type Direction, type GateTile, type Mechanism, type Profession, type Timeline, type WorkerSpaceDef } from '../types/board';
import type { GameState, PlayerState } from '../types/game';
import type { Pile } from '../types/resources';
import { mod } from '../utils/math';
import { addPiles, depositFresh, emptyPile, pileIsEmpty, pileOf, subtractResources } from './ResourceEngine';
import { freeNotches } from './PassiveEngine';
import { chargedWithHook, spendCharge } from './MasteryEngine';
import { sectorEnhancement } from './EnhancementEngine';

/**
 * Wheel/ring gearing (GAME_SPEC §3).
 *
 * Wheels: sectors are numbered clockwise from the top at rotation 0. The pointer is fixed at the
 * top, so the selected sector is `(−rotation) mod size`.
 * Rings: a space with base Gate b sits at Gate `(b + steps) mod RING_POSITIONS` (4 Gates since RD-69).
 */
export { RING_POSITIONS, RING_STEP_DEG } from '../types/board';
export const GATE_WHEEL_SIZE = GATE_TILES.length; // 4 Gates + Origin
export const PROFESSION_WHEEL_SIZE = 5;
export const GATE_NOTCH_DEG = 360 / GATE_WHEEL_SIZE;
export const PROFESSION_NOTCH_DEG = 360 / PROFESSION_WHEEL_SIZE;

export const NATURAL_DIRECTION: Record<Mechanism, Direction> = {
  gate: 'cw',
  profession: 'ccw',
  future: 'cw',
};

export const dirSign = (d: Direction): 1 | -1 => (d === 'cw' ? 1 : -1);

// ── Selection queries ──────────────────────────────────────────────────────
export const gateSectorAt = (rotation: number): number => mod(-rotation, GATE_WHEEL_SIZE);
export const professionSectorAt = (rotation: number): number => mod(-rotation, PROFESSION_WHEEL_SIZE);

export function selectedGateSector(player: PlayerState): number {
  return gateSectorAt(player.gateWheel.rotation);
}
export function selectedGate(player: PlayerState): GateTile {
  return player.gateWheel.tiles[selectedGateSector(player)] as GateTile;
}
export function selectedProfessionSector(state: GameState): number {
  return professionSectorAt(state.board.professionRotation);
}
export function selectedProfession(state: GameState, playerIndex: number): Profession {
  const p = state.players[playerIndex] as PlayerState;
  return p.professionWheel.tiles[selectedProfessionSector(state)] as Profession;
}

export function ringSteps(state: GameState, timeline: Timeline): number {
  if (timeline === 'past') return state.board.pastSteps;
  if (timeline === 'present') return state.board.presentSteps;
  return state.board.futureSteps;
}

/**
 * RD-77: every Gate column a space's action sector covers. A double sector (e.g. Temporal Project, 180°) is one
 * action stretched across two Gates, so all its spots are in both columns; other spots are in one column.
 */
export function spaceGates(state: GameState, space: WorkerSpaceDef | string): number[] {
  const s = typeof space === 'string' ? getSpace(space) : space;
  const seg = SEGMENT_BY_ID.get(s.segmentId)!;
  if (seg.widthDeg <= RING_STEP_DEG || s.ownColumn) return [spaceGate(state, s)];
  const steps = ringSteps(state, s.timeline);
  const out: number[] = [];
  for (let g = 0; g < RING_POSITIONS; g++) {
    // Gate g's centre (g × step), shifted into the sector's angular range.
    let c = g * RING_STEP_DEG;
    while (c < seg.startDeg) c += 360;
    if (c < seg.startDeg + seg.widthDeg) out.push(mod(g + steps, RING_POSITIONS));
  }
  return out.length ? out : [spaceGate(state, s)];
}

/** Gate index (0..4) a board space is currently aligned with. */
export function spaceGate(state: GameState, space: WorkerSpaceDef | string): number {
  const s = typeof space === 'string' ? getSpace(space) : space;
  return mod(s.baseGate + ringSteps(state, s.timeline), RING_POSITIONS);
}

// ── Costs ──────────────────────────────────────────────────────────────────
/**
 * Cost of notch j (1-based) of a manipulation. The first `freeNatural` notches in a wheel's natural
 * direction are free (rules: 1; `config.freeNaturalNotches` is a balance lever, UR-39).
 */
export function notchCost(mechanism: Mechanism, direction: Direction, j: number, freeNatural = 1, swapNatural = false): Pile {
  switch (mechanism) {
    case 'gate':
      // RD-76: a natural Gate notch costs Materials (it was Energy).
      if (direction === 'cw') return j <= freeNatural ? emptyPile() : pileOf(swapNatural ? 'materials' : 'energy', 1);
      return pileOf('knowledge', 1);
    case 'profession':
      if (direction === 'ccw') return j <= freeNatural ? emptyPile() : pileOf('credits', 1);
      return pileOf('knowledge', 1);
    case 'future':
      // Finalized: no free Future notch in either direction.
      // RD-76: a natural Future notch costs Energy (it was Materials).
      return direction === 'cw' ? pileOf(swapNatural ? 'energy' : 'materials', 1) : pileOf('knowledge', 1);
  }
}

export interface DepositInstruction {
  target: 'gate' | 'profession' | 'portal';
  /** Sector index on the acting player's wheel; null for the portal. */
  sector: number | null;
  pile: Pile;
  notch: number;
}

export interface RotationPlan {
  mechanism: Mechanism;
  direction: Direction;
  notches: number;
  cost: Pile;
  deposits: DepositInstruction[];
  /** Masteries whose 'freeNotch' charge this manipulation spends. */
  masteryUses: string[];
}

/** Compute cost and deposit destinations. Pure; does not validate affordability. */
export function planRotation(
  state: GameState,
  mechanism: Mechanism,
  direction: Direction,
  notches: number,
): RotationPlan {
  const player = state.players[state.currentPlayer] as PlayerState;
  const d = dirSign(direction);
  let cost = emptyPile();
  const deposits: DepositInstruction[] = [];
  // Waivers, in order: an Enhancement with 'freeLeave' on the sector being left; then card 'freeNotch'
  // passives (unlimited); then charged 'freeNotch' Masteries (each waives one notch, spending a charge).
  // "First paid notch each turn": a wheel already turned this turn gets no more passive waivers.
  let waivers = state.turn.rotated?.[mechanism] ? 0 : freeNotches(state, state.currentPlayer, mechanism);
  const masteryWaivers = chargedWithHook(player, 'freeNotch', (h) => h.mechanism === mechanism).map((x) => x.owned.id);
  const masteryUses: string[] = [];
  for (let j = 1; j <= notches; j++) {
    let c = notchCost(mechanism, direction, j, state.config.freeNaturalNotches, state.config.freeRotation);
    // RD-02: payment lands on the sector the pointer leaves during this notch.
    const leaving =
      mechanism === 'gate'
        ? gateSectorAt(player.gateWheel.rotation + d * (j - 1))
        : mechanism === 'profession'
          ? professionSectorAt(state.board.professionRotation + d * (j - 1))
          : null;
    if (!pileIsEmpty(c)) {
      const enh = leaving === null ? null : sectorEnhancement(player, mechanism as 'gate' | 'profession', leaving);
      if (enh?.effect.kind === 'freeLeave') c = emptyPile();
      else if (waivers > 0) {
        waivers--;
        c = emptyPile();
      } else if (masteryWaivers.length) {
        masteryUses.push(masteryWaivers.shift()!);
        c = emptyPile();
      }
    }
    cost = addPiles(cost, c);
    if (pileIsEmpty(c)) continue;
    if (mechanism === 'future') deposits.push({ target: 'portal', sector: null, pile: c, notch: j });
    else deposits.push({ target: mechanism, sector: leaving, pile: c, notch: j });
  }
  return { mechanism, direction, notches, cost, deposits, masteryUses };
}

/** Apply a plan to a draft state (mutates). Payment → deposits, then gearing. */
export function applyRotationPlan(draft: GameState, plan: RotationPlan): void {
  const player = draft.players[draft.currentPlayer] as PlayerState;
  player.inventory = subtractResources(player.inventory, plan.cost);
  for (const id of plan.masteryUses) spendCharge(player, id);
  for (const dep of plan.deposits) {
    if (dep.target === 'gate') depositFresh(player.gateWheel.sectors[dep.sector as number]!, dep.pile);
    else if (dep.target === 'profession') depositFresh(player.professionWheel.sectors[dep.sector as number]!, dep.pile);
    else depositFresh(draft.board.portal, dep.pile);
  }
  const delta = dirSign(plan.direction) * plan.notches;
  switch (plan.mechanism) {
    case 'gate':
      // Only the acting player's Gate wheel turns; it drives the shared Past ring (RD-13).
      player.gateWheel.rotation += delta;
      draft.board.pastSteps += delta;
      // RD-72: the Gate it stops on adds its resource to the Outpost basin.
      {
        const key = GATE_RESOURCE[selectedGate(player)];
        draft.board.outpost = { ...(draft.board.outpost ?? emptyPile()), [key]: (draft.board.outpost?.[key] ?? 0) + 1 };
      }
      break;
    case 'profession':
      // All Profession wheels are geared together (shared index) and drive the Present ring.
      draft.board.professionRotation += delta;
      draft.board.presentSteps += delta;
      break;
    case 'future':
      draft.board.futureSteps += delta;
      break;
  }
}
