import { getCard } from '../data/cards';
import type { Profession } from '../types/board';
import type { GameState, PlayerState } from '../types/game';
import { RuleError } from './EffectEngine';
import { occupiedCards } from './LabCardEngine';

/**
 * RD-90 (designer ruling 2026-12-05): card limits.
 *  • A player owns at most ONE card of each type of Artifact, Technology, Facility and Project.
 *  • A player owns no more Technologies than Engineers, Facilities than Architects, Projects (finished or not)
 *    than Scientists, Masteries than Chronomancers, and installed Wheel Enhancements than Explorers.
 *  • To take a card beyond a limit the player gives up one they own — the card of the same type if there is one,
 *    otherwise one of their choice. The given-up card goes to the bottom of its deck. A card with a worker on it
 *    cannot be given up. The hand (5 cards, RD-58) is not limited by type.
 */
export type LimitedCategory = 'artifact' | 'technology' | 'facility' | 'project' | 'mastery';

export const LIMIT_PROFESSION: Record<Exclude<LimitedCategory, 'artifact'>, Profession> = {
  technology: 'engineer',
  facility: 'architect',
  project: 'scientist',
  mastery: 'chronomancer',
};

const LIMITED = new Set<string>(['artifact', 'technology', 'facility', 'project', 'mastery']);

export const workerCount = (state: GameState, pi: number, profession: Profession) =>
  state.workers.filter((w) => w.owner === pi && w.profession === profession).length;

/** Card ids the player owns in a category. */
export function ownedOf(player: PlayerState, category: LimitedCategory): string[] {
  const a = player.assets;
  switch (category) {
    case 'artifact':
      return [...a.artifacts];
    case 'technology':
      return [...a.technologies];
    case 'facility':
      return a.facilities.map((f) => f.id);
    case 'project':
      return a.projects.map((p) => p.id);
    case 'mastery':
      return a.masteries.map((m) => m.id);
  }
}

/** How many cards of a category the player may own (Artifacts: one per type only). */
export function cardCap(state: GameState, pi: number, category: LimitedCategory): number {
  return category === 'artifact' ? Infinity : workerCount(state, pi, LIMIT_PROFESSION[category]);
}

/** Installed Wheel Enhancements (RD-90: no more than Explorers). */
export function installedEnhancements(player: PlayerState): number {
  return [...player.gateWheel.enhancements, ...player.professionWheel.enhancements].filter(Boolean).length;
}

export interface Room {
  ok: boolean;
  /** Cards one of which must be given up to take this one (empty: no room needed). */
  replace: string[];
  reason: string | null;
}

const OK: Room = { ok: true, replace: [], reason: null };

/** Can the player take `cardId` into their laboratory, and what must they give up for it? */
export function roomFor(state: GameState, pi: number, cardId: string): Room {
  if (!state.config.cardLimits) return OK;
  const card = getCard(cardId);
  if (!LIMITED.has(card.category)) return OK;
  const category = card.category as LimitedCategory;
  const player = state.players[pi] as PlayerState;
  const owned = ownedOf(player, category).filter((id) => id !== cardId);
  const sameType = category === 'mastery' ? [] : owned.filter((id) => (getCard(id) as { type: string }).type === (card as { type: string }).type);
  const cap = cardCap(state, pi, category);
  let candidates: string[];
  if (sameType.length) candidates = sameType;
  else if (owned.length >= cap) candidates = owned;
  else return OK;
  const busy = occupiedCards(state);
  const free = candidates.filter((id) => !busy.has(id));
  if (free.length) return { ok: true, replace: free, reason: null };
  const noun = category === 'mastery' ? 'Masteries' : `${category === 'technology' ? 'Technologie' : category[0]!.toUpperCase() + category.slice(1)}s`;
  if (sameType.length) return { ok: false, replace: [], reason: `You own ${getCard(sameType[0]!).name} of this type and a worker is on it` };
  if (cap === 0) return { ok: false, replace: [], reason: `No ${LIMIT_PROFESSION[category as keyof typeof LIMIT_PROFESSION]}: you cannot own ${noun}` };
  return { ok: false, replace: [], reason: `${noun} limit ${cap} reached and workers are on all of them` };
}

/** Give up an owned card: it leaves the laboratory for the bottom of its deck. Returns a log fragment. */
export function giveUpCard(draft: GameState, pi: number, cardId: string): string {
  const player = draft.players[pi] as PlayerState;
  const card = getCard(cardId);
  const a = player.assets;
  const { supply } = draft;
  switch (card.category) {
    case 'artifact':
      a.artifacts = a.artifacts.filter((id) => id !== cardId);
      supply.artifactDeck.push(cardId);
      break;
    case 'technology':
      a.technologies = a.technologies.filter((id) => id !== cardId);
      supply.technologyDeck.push(cardId);
      break;
    case 'facility':
      a.facilities = a.facilities.filter((f) => f.id !== cardId);
      supply.facilityDeck.push(cardId);
      break;
    case 'project':
      a.projects = a.projects.filter((p) => p.id !== cardId);
      supply.projectDecks[(card as { type: keyof typeof supply.projectDecks }).type].push(cardId);
      break;
    case 'mastery':
      a.masteries = a.masteries.filter((m) => m.id !== cardId);
      supply.masteryDeck.push(cardId);
      break;
    default:
      throw new Error(`Cannot give up a ${card.category}`);
  }
  return `gave up ${card.name}`;
}

/**
 * Make room for `cardId` before it is taken (mutates the draft). `choice` names the card to give up — required
 * whenever a card must go (RD-96), even when there is only one candidate. Returns a log suffix ('' when nothing was given up). Throws when there is no room.
 */
export function makeRoom(draft: GameState, pi: number, cardId: string, choice?: string): string {
  const room = roomFor(draft, pi, cardId);
  if (!room.ok) throw new RuleError(room.reason ?? 'No room for that card.');
  if (!room.replace.length) return '';
  // RD-96: the player always decides — even a forced same-type swap is never made for them.
  const pick = choice && room.replace.includes(choice) ? choice : null;
  if (!pick) throw new RuleError(`Choose which card to give up (or do not take it): ${room.replace.map((id) => getCard(id).name).join(', ')}`);
  return ` (${giveUpCard(draft, pi, pick)})`;
}

/** RD-96: a hand card the player chose to discard goes to the bottom of its deck. Returns a log fragment. */
export function discardHandCard(draft: GameState, pi: number, cardId: string): string {
  const hand = (draft.players[pi] as PlayerState).assets.hand ?? [];
  const at = hand.findIndex((h) => h.id === cardId);
  if (at < 0) throw new RuleError('That card is not in your hand.');
  hand.splice(at, 1);
  const card = getCard(cardId);
  const { supply } = draft;
  if (card.category === 'technology') supply.technologyDeck.push(cardId);
  else if (card.category === 'facility') supply.facilityDeck.push(cardId);
  else supply.projectDecks[(card as { type: keyof typeof supply.projectDecks }).type].push(cardId);
  return `discarded ${card.name} from hand (to the bottom of its deck)`;
}

/**
 * RD-96: the workers a player may choose to discard (an Enhancement's DW cost) — one per profession, in the Lab,
 * never the paying Explorer, and never one whose loss would leave more cards than the RD-90 limits allow.
 */
export function workerDiscardOptions(state: GameState, pi: number, exceptId: string): string[] {
  const player = state.players[pi] as PlayerState;
  const out: string[] = [];
  const seen = new Set<Profession>();
  for (const w of state.workers) {
    if (w.owner !== pi || w.id === exceptId || seen.has(w.profession)) continue;
    if (w.location.zone !== 'lab-start' && w.location.zone !== 'lab-return') continue;
    if (state.config.cardLimits) {
      const left = workerCount(state, pi, w.profession) - 1;
      const cat = (Object.keys(LIMIT_PROFESSION) as (keyof typeof LIMIT_PROFESSION)[]).find((c) => LIMIT_PROFESSION[c] === w.profession);
      const owned = cat ? ownedOf(player, cat).length : installedEnhancements(player) + 1; // explorer: the new tile counts
      if (owned > left) continue;
    }
    seen.add(w.profession);
    out.push(w.id);
  }
  return out;
}
