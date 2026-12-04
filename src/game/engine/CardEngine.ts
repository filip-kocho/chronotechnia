import { PROJECT_TYPES, type ProjectType } from '../types/cards';
import { ACHIEVEMENTS, AGENDAS, ARTIFACTS, ENHANCEMENTS, FACILITIES, MASTERIES, PROJECTS, TECHNOLOGIES } from '../data/cards';
import type { RuleConfig } from '../rules/config';
import type { AchievementState, CardSupply, PlayerAssets } from '../types/cards';
import type { GameState } from '../types/game';
import { shuffle } from '../utils/random';

export const emptyAssets = (): PlayerAssets => ({
  artifacts: [],
  technologies: [],
  facilities: [],
  projects: [],
  masteries: [],
  agendas: [],
  hand: [],
});

type SupplyConfig = Pick<RuleConfig, 'marketSize' | 'enhancementMarketSize'>;

/** Shuffle every deck and deal the face-up markets. Deterministic for a given RNG state. */
export function createSupply(rngState: number, config: SupplyConfig): { supply: CardSupply; rngState: number } {
  let rng = rngState;
  const deck = (ids: string[]) => {
    const r = shuffle(ids, rng);
    rng = r.state;
    return r.result;
  };
  const artifactDeck = deck(ARTIFACTS.map((c) => c.id));
  const technologyDeck = deck(TECHNOLOGIES.map((c) => c.id));
  const facilityDeck = deck(FACILITIES.map((c) => c.id));
  const projectDecks = {} as Record<ProjectType, string[]>;
  for (const t of PROJECT_TYPES) projectDecks[t] = deck(PROJECTS.filter((p) => p.type === t).map((p) => p.id));
  const phase4 = createPhase4Decks(rng, config);
  rng = phase4.rngState;
  const supply: CardSupply = {
    artifactDeck,
    technologyDeck,
    technologyMarket: technologyDeck.splice(0, config.marketSize),
    facilityDeck,
    facilityMarket: facilityDeck.splice(0, config.marketSize),
    projectDecks,
    ...phase4.decks,
  };
  return { supply, rngState: rng };
}

/** Mastery, Agenda and Enhancement decks (also used to migrate pre-Phase-4 saves). */
export function createPhase4Decks(rngState: number, config: SupplyConfig) {
  let rng = rngState;
  const deck = (ids: string[]) => {
    const r = shuffle(ids, rng);
    rng = r.state;
    return r.result;
  };
  const masteryDeck = deck(MASTERIES.map((c) => c.id));
  const agendaDeck = deck(AGENDAS.map((c) => c.id));
  const enhancementDeck = deck(ENHANCEMENTS.map((c) => c.id));
  return {
    decks: {
      masteryDeck,
      agendaDeck,
      enhancementDeck,
      enhancementMarket: enhancementDeck.splice(0, config.enhancementMarketSize),
    },
    rngState: rng,
  };
}

/**
 * Reveal public Achievements. RD-56 open cards: shuffle all into a deck and show the display size.
 * Fixed tiers (RD-32): 2 accessible, 2 intermediate, 1 ambitious for the whole game.
 */
export function revealAchievements(
  rngState: number,
  config: Pick<RuleConfig, 'achievementReveal' | 'achievementMode' | 'achievementDisplaySize'>,
): { achievements: AchievementState; rngState: number } {
  let rng = rngState;
  if (config.achievementMode === 'openCards') {
    const r = shuffle(ACHIEVEMENTS.map((a) => a.id), rng);
    const deck = r.result;
    return { achievements: { revealed: deck.splice(0, config.achievementDisplaySize), claims: {}, deck }, rngState: r.state };
  }
  const revealed: string[] = [];
  for (const tier of ['accessible', 'intermediate', 'ambitious'] as const) {
    const r = shuffle(ACHIEVEMENTS.filter((a) => a.type === tier).map((a) => a.id), rng);
    rng = r.state;
    revealed.push(...r.result.slice(0, config.achievementReveal[tier]));
  }
  return { achievements: { revealed, claims: {} }, rngState: rng };
}

/** Take up to n cards from the top of a deck (mutates). */
export function drawCards(deck: string[], n: number): string[] {
  return deck.splice(0, Math.max(0, n));
}

/**
 * RD-43 market rotation (optional): the oldest card of each market goes to the bottom of its deck and
 * the market refills. Called at the end of each full round. Returns true if anything changed.
 */
export function rotateMarkets(draft: GameState): boolean {
  const { supply } = draft;
  let changed = false;
  const pairs: [keyof typeof supply, keyof typeof supply][] = [
    ['technologyMarket', 'technologyDeck'],
    ['facilityMarket', 'facilityDeck'],
    ['enhancementMarket', 'enhancementDeck'],
  ];
  for (const [m, d] of pairs) {
    const market = supply[m] as string[];
    const deck = supply[d] as string[];
    if (market.length && deck.length) {
      deck.push(market.shift()!);
      changed = true;
    }
  }
  refillMarkets(draft);
  return changed;
}

/**
 * RD-55 (paid refresh): the cards left in a market go to the bottom of their deck and the same number
 * of new cards is drawn. Empty places stay empty until the round-start refill. Returns the count.
 */
export function replaceMarket(draft: GameState, market: MarketId): number {
  const { supply } = draft;
  const [m, d] = MARKETS[market];
  const open = supply[m] as string[];
  const deck = supply[d] as string[];
  const old = open.splice(0);
  for (let i = 0; i < old.length && deck.length; i++) open.push(deck.shift()!);
  deck.push(...old);
  return old.length;
}

/** RD-55 / RD-56: fill every market and the Achievement display up to its size; returns how many cards were added (round start). */
export function refillAtRoundStart(draft: GameState): number {
  const { supply, achievements, config } = draft;
  const before = supply.technologyMarket.length + supply.facilityMarket.length + supply.enhancementMarket.length + achievements.revealed.length;
  refillMarkets(draft);
  if (config.achievementMode === 'openCards') {
    const deck = (achievements.deck ??= []);
    while (achievements.revealed.length < config.achievementDisplaySize && deck.length) achievements.revealed.push(deck.shift()!);
  }
  return supply.technologyMarket.length + supply.facilityMarket.length + supply.enhancementMarket.length + achievements.revealed.length - before;
}

export type MarketId = 'technology' | 'facility' | 'enhancement';
export const MARKET_IDS: MarketId[] = ['technology', 'facility', 'enhancement'];
const MARKETS = {
  technology: ['technologyMarket', 'technologyDeck'],
  facility: ['facilityMarket', 'facilityDeck'],
  enhancement: ['enhancementMarket', 'enhancementDeck'],
} as const;

/** Refill every market up to its configured size (mutates the draft). */
export function refillMarkets(draft: GameState): void {
  const { supply, config } = draft;
  while (supply.technologyMarket.length < config.marketSize && supply.technologyDeck.length) {
    supply.technologyMarket.push(supply.technologyDeck.shift()!);
  }
  while (supply.facilityMarket.length < config.marketSize && supply.facilityDeck.length) {
    supply.facilityMarket.push(supply.facilityDeck.shift()!);
  }
  while (supply.enhancementMarket.length < config.enhancementMarketSize && supply.enhancementDeck.length) {
    supply.enhancementMarket.push(supply.enhancementDeck.shift()!);
  }
}
