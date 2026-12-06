import { getArtifact, getFacility, getTechnology } from '../data/cards';
import type { FacilityCard, PileSpec, ProjectCard, ProjectStageName, TechnologyCard } from '../types/cards';
import type { GameState, PlayerState } from '../types/game';
import { RESOURCE_TYPES, type Pile, type ResourceType } from '../types/resources';
import { toPile } from './EffectEngine';
import { passiveDiscount } from './PassiveEngine';

/**
 * ARTIFACTS → TECHNOLOGIES → FACILITIES → PROJECTS.
 * Requirements are satisfied by OWNING at least one asset of each required type; nothing is consumed.
 */
export function ownedTypes(player: PlayerState, category: 'artifact' | 'technology' | 'facility'): Set<string> {
  if (category === 'artifact') return new Set(player.assets.artifacts.map((id) => getArtifact(id).type));
  if (category === 'technology') return new Set(player.assets.technologies.map((id) => getTechnology(id).type));
  return new Set(player.assets.facilities.map((f) => getFacility(f.id).type));
}

const predecessorCategory = { technology: 'artifact', facility: 'technology', project: 'facility' } as const;

/** Required types the player does not own (before any License / Contract tokens). */
export function unownedRequirements(player: PlayerState, card: TechnologyCard | FacilityCard | ProjectCard): string[] {
  const owned = ownedTypes(player, predecessorCategory[card.category]);
  return [...new Set(card.requires as string[])].filter((t) => !owned.has(t));
}

/** RD-81 / RD-82: the token pool that can stand in for this card's requirements (Examinations for Technologies, Licenses for Facilities, Contracts for Projects). */
function tokenPool(player: PlayerState, card: TechnologyCard | FacilityCard | ProjectCard): string[] {
  if (card.category === 'technology') return player.assets.examinations ?? [];
  if (card.category === 'facility') return player.assets.licenses ?? [];
  if (card.category === 'project') return player.assets.contracts ?? [];
  return [];
}

/** RD-81: the tokens that would be spent to cover the unowned required types (one token per type). */
export function tokensToSpend(player: PlayerState, card: TechnologyCard | FacilityCard | ProjectCard): string[] {
  const pool = tokenPool(player, card);
  return unownedRequirements(player, card).filter((t) => pool.includes(t));
}

/** Required types neither owned nor covered by a token. Empty ⇒ requirements met. */
export function missingRequirements(player: PlayerState, card: TechnologyCard | FacilityCard | ProjectCard): string[] {
  const pool = tokenPool(player, card);
  return unownedRequirements(player, card).filter((t) => !pool.includes(t));
}

/** RD-81: spend the tokens covering this card's unowned types (call when the card is built / started). */
export function spendTokens(player: PlayerState, card: TechnologyCard | FacilityCard | ProjectCard): string[] {
  const spent = tokensToSpend(player, card);
  const key = card.category === 'technology' ? 'examinations' : card.category === 'facility' ? 'licenses' : 'contracts';
  for (const t of spent) {
    const pool = player.assets[key] as string[];
    pool.splice(pool.indexOf(t), 1);
  }
  return spent;
}

/**
 * RD-103: a type token is discarded as soon as its holder owns a card of that type — an Artifact (Examination),
 * Technology (License) or Facility (Contract). Returns a log line per discarded token.
 */
export function discardRedundantTokens(player: PlayerState): string[] {
  const out: string[] = [];
  const pools = [
    ['examinations', 'artifact', 'Examination'],
    ['licenses', 'technology', 'License'],
    ['contracts', 'facility', 'Contract'],
  ] as const;
  for (const [key, category, name] of pools) {
    const pool = player.assets[key] as string[] | undefined;
    if (!pool?.length) continue;
    const owned = ownedTypes(player, category);
    // RD-106: one token per type — a second of the same type (possible in games saved under RD-104) goes too.
    const gone = pool.filter((t, i) => owned.has(t) || pool.indexOf(t) !== i);
    if (!gone.length) continue;
    player.assets[key] = pool.filter((t, i) => !owned.has(t) && pool.indexOf(t) === i) as never;
    out.push(`${name}${gone.length > 1 ? 's' : ''} discarded (${gone.join(', ')}): a card of that type is in play, or a token of it is already held`);
  }
  return out;
}

export const meetsRequirements = (player: PlayerState, card: TechnologyCard | FacilityCard | ProjectCard) =>
  missingRequirements(player, card).length === 0;

/**
 * Reduce a resource cost by `amount` points, one point at a time from the largest component
 * (ties broken in Materials, Knowledge, Credits, Energy order). Never below zero. (RD-24)
 */
export function discountedCost(cost: PileSpec, amount: number): Pile {
  const p = toPile(cost);
  for (let i = 0; i < amount; i++) {
    let best: (typeof RESOURCE_TYPES)[number] | null = null;
    for (const k of RESOURCE_TYPES) if (p[k] > 0 && (best === null || p[k] > p[best])) best = k;
    if (!best) break;
    p[best] -= 1;
  }
  return p;
}

/** Passive discount (largest components first), then an action discount on one resource only (RD-52). */
function withActionDiscount(cost: PileSpec, passive: number, extra: number, resource?: ResourceType): Pile {
  if (!resource) return discountedCost(cost, passive + extra);
  const p = discountedCost(cost, passive);
  p[resource] = Math.max(0, p[resource] - extra);
  return p;
}

export function researchCost(state: GameState, playerIndex: number, tech: TechnologyCard, extra = 0, resource?: ResourceType): Pile {
  return withActionDiscount(tech.cost, passiveDiscount(state, playerIndex, 'technology'), extra, resource);
}

export function buildCost(state: GameState, playerIndex: number, facility: FacilityCard, extra = 0, resource?: ResourceType): Pile {
  return withActionDiscount(facility.cost, passiveDiscount(state, playerIndex, 'facility'), extra, resource);
}

export function stageCost(state: GameState, playerIndex: number, project: ProjectCard, stage: ProjectStageName): Pile {
  return discountedCost(project.stages[stage].cost, passiveDiscount(state, playerIndex, 'project'));
}

/** Stage reached by the next development step from `current` (1 Initiated → research, …). */
export function nextStageName(current: number): ProjectStageName | null {
  return current === 1 ? 'research' : current === 2 ? 'implementation' : current === 3 ? 'completion' : null;
}
