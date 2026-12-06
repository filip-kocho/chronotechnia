import type { Specialization } from '../types/board';
import type { Pile } from '../types/resources';

/** RD-18: terms of one M4 Recruitment Academy action, by specialization of the space used. */
export interface RecruitTerms {
  /** Maximum workers recruited by this action. */
  count: number;
  /** Paid once per recruitment action (not per worker). */
  cost: Pile;
}

/**
 * Every prototype assumption that changes gameplay is a switch here.
 * IDs refer to docs/RULES_DECISIONS.md (RD-xx) and docs/UNRESOLVED_RULES.md (UR-xx).
 */
export interface RuleConfig {
  playerCount: number;
  /** RD-12 / UR-06 */
  startingResources: Pile;
  /** RD-03 */
  maxNotches: { gate: number; profession: number; future: number };
  /**
   * What a selected Origin (⊙) tile on the Gate wheel allows.
   *  'portal' (RD-50, designer ruling 2026-11-26): only Future → Origin → Lab returns, from any Future space.
   *  'wild' / 'blocked': older prototypes (every column / nothing).
   */
  originGateDeployment: 'portal' | 'wild' | 'blocked';
  /** RD-48 (designer ruling): every move needs worker profession = selected profession ('allMoves'). */
  professionRestriction: 'deployOnly' | 'allMoves' | 'none';
  /**
   * RD-48 (designer ruling): 'selectedGate' — a worker on the board may only move if it stands in
   * the selected Gate's column. 'any' — the older prototype (advance from any column).
   */
  movementColumn: 'selectedGate' | 'any';
  /** RD-49 (designer ruling): starting workers begin on spot 1 of their profession return tracks. */
  startingWorkerSpot: 'returnTrack' | 'labEntrance';
  /** UR-01: require the Origin tile to be selected on the Gate wheel to return Future→Lab. */
  returnRequiresOriginSelected: boolean;
  /** RD-10 */
  returnSpotRule: 'lowestAvailable';
  /** RD-11 / UR-05 */
  chronomancerFallback: 'removeAvailable';
  /**
   * RD-51 (designer ruling 2026-11-26): 'insteadOfRotation' — a turn is either ONE wheel rotation
   * followed by a worker move, or no rotation and a pass. 'afterRotation' — the older prototype
   * (rotate first, then move or pass).
   */
  passRule: 'insteadOfRotation' | 'afterRotation';
  /** RD-51: personal Temporal Fractures the passing player receives. */
  passPersonalTf: number;
  /** UR-39 balance lever: resources the passing player gains (default none). */
  passIncome: Pile;
  /** UR-39 balance lever: free notches in a wheel's natural direction per manipulation (RD-76: 0). */
  freeNaturalNotches: number;
  /**
   * RD-76 (designer ruling 2026-12-02): turning wheels is optional and always paid; a player may turn any wheels,
   * any number of notches they can pay for, before moving a worker (or Recalibrating). Natural notches cost
   * Materials on the Gate wheel and Energy on the Future ring. Off = RD-51: exactly one wheel, then a move.
   */
  freeRotation: boolean;
  /** RD-08: pass also puts machine Fractures on the selected sectors and the Portal. */
  passContamination: boolean;
  /** UR-10 */
  tfPenaltyPerFracture: number;
  /** UR-08 */
  trTarget: number;
  /** RD-105: completed Projects of one player that also start the final round (0 = off). */
  endProjects?: number;
  /** UR-09 */
  maxActiveAgendas: number;
  /** UR-07 */
  projectCompletion: 'lab' | 'future';
  /** UR-04: only the baseline is implemented. */
  boardLayout: 'baseline-25-15-5';
  startingWorkersPerProfession: number;
  maxWorkersPerProfession: number;
  maxWorkersTotal: number;
  /** RD-18 / UR-18 */
  recruitment: Record<Specialization, RecruitTerms>;
  /** RD-19: recruit any profession, or only the one selected on the recruiter's Profession wheel. */
  recruitProfession: 'any' | 'selected';
  /** RD-22: face-up Technology and Facility market size. */
  marketSize: number;
  /** RD-23: cost reduction at M1 Research Institute / M2 Construction Complex by specialization. */
  marketDiscount: Record<Specialization, number>;
  /** RD-32 / UR-11: Achievements revealed at setup by tier, and the first-claimant bonus. */
  achievementReveal: { accessible: number; intermediate: number; ambitious: number };
  achievementFirstBonus: number;
  /**
   * RD-56 (designer rule): 'openCards' — public Achievements are open cards: players + 1 on display, a claimed one is
   * taken by its claimant and its place refills at the next round start. 'fixedTiers' — the older rule (RD-32): 5 by
   * tier for the whole game, each player may claim each once.
   */
  achievementMode: 'openCards' | 'fixedTiers';
  /** RD-56: public Achievements on display (openCards mode). */
  achievementDisplaySize: number;
  /** RD-94: the most Achievements one player may score (scored cards sit in their area under the Agendas). */
  maxAchievements: number;
  /**
   * RD-57 / RD-58 (designer ruling): at M1 / M2 a player researches / builds a market card now (with the spot
   * discount), builds one from their hand (full cost), or reserves a market card into the hand. A Future
   * Project starts at once if its Facilities are owned, otherwise it goes into the hand.
   */
  cardHand: boolean;
  /**
   * RD-79 (designer ruling): a hand card whose requirements (and, for a Technology / Facility, full cost) are met
   * may be played into the field at any time on your turn, as many as you can — no worker action needed.
   */
  freeHandPlay: boolean;
  /**
   * RD-81 (designer ruling): at Research Institute / Construction Complex a player may instead take a License
   * (Technology type) / Contract (Facility type) token for 2/3/4/5 Credits by spot (RD-84) and +1 TF.
   * Tokens stay in the supply until spent as one missing type when building a Facility / starting a Project.
   */
  typeTokens: boolean;
  /**
   * RD-81 / RD-84 / RD-85: base Credit price of each type token before the spot adjustment (−2/−1/0/+1):
   * Examination 3 → 1/2/3/4, License 4 → 2/3/4/5, Contract 5 → 3/4/5/6.
   */
  typeTokenCosts: { examine: number; license: number; contract: number };
  /** RD-58: most cards a hand may hold. */
  handLimit: number;
  /**
   * RD-90 / RD-99: one card per type of Artifact / Technology / Facility / Project. (RD-99 removed the limits tied to
   * the number of workers.)
   */
  cardLimits: boolean;
  /** RD-102: most Temporal Masteries a player may hold (part of the card limits). */
  maxMasteries?: number;
  /**
   * RD-60 (designer ruling): every action is mandatory — a worker may only move to a spot whose action it can
   * carry out, and must carry it out (recruit, exchange, take a card). Off = the older optional actions.
   */
  mandatoryActions: boolean;
  /**
   * Setup option (designer test, 2026-11-29): 'random' — each player's wheel tiles are shuffled (RD-04);
   * 'ordered' — turning a wheel in its natural direction meets ⊙ α β γ δ ε (Gate) and Explorer, Engineer,
   * Scientist, Architect, Chronomancer (Profession) in that order.
   */
  wheelLayout: 'random' | 'ordered';
  /**
   * RD-63 (designer ruling): instead of rotating, a player may Recalibrate — bring one of their board workers
   * home (selected Gate column or selected profession; with ⊙ selected, selected profession only) to its
   * lowest free return-track spot, take that spot's reward, and put 1 TF on the selected sector of the wheel
   * used. Passing is allowed only when no Recalibrate is possible.
   */
  recalibrate: boolean;
  /** RD-33: Research Agendas dealt to each player at setup. */
  startingAgendas: number;
  /** RD-35: face-up Wheel Enhancement market size. */
  enhancementMarketSize: number;
  /** RD-40: hard stop after this many full rounds (0 = no limit). */
  roundLimit: number;
  /** RD-43 (balance option, off by default): at the end of each round the oldest card of each market leaves. */
  marketRotation: boolean;
  /**
   * RD-55 (designer rule): 'roundStart' — a card taken from a market leaves its place empty; every market
   * is refilled up to its size at the start of each round. 'immediate' — the older prototype (refill at once).
   */
  marketRefill: 'roundStart' | 'immediate';
  /** RD-55: Credits per card left in a market to replace those cards with new ones on your turn (0 = not allowed). */
  marketRefreshCostPerCard: number;
  /**
   * RD-44 (designer ruling 2026-11-25): a worker may only occupy a space marked with its own
   * profession or an unmarked ("any") space. 'any' restores the old behaviour (marks only change rewards).
   */
  spotRestriction: 'profession' | 'any';
}

/** RD-65 (designer default 2026-12-02): Temporal Restoration target = 6 × players (was 8 × players, RD-55). */
export function defaultTrTarget(playerCount: number): number {
  return 5 * playerCount; // RD-100: 5 per player (each player can start up to 5 Projects, each worth at least 1 TR)
}

/** RD-55 (designer default): Technology / Facility market size and max active Agendas = players + 1. */
export function defaultPerPlayerPlusOne(playerCount: number): number {
  return playerCount + 1;
}

/** Designer ruling 2026-11-25: 2–4 players. */
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;

/** Designer ruling 2026-11-25: each player's workers share one colour — red, blue, green, yellow by seat. */
export const PLAYER_COLORS = ['#d9473f', '#3f7fd9', '#3fa864', '#e3bf2f'] as const;
export const PLAYER_COLOR_NAMES = ['Red', 'Blue', 'Green', 'Yellow'] as const;

const credits = (n: number): Pile => ({ materials: 0, knowledge: 0, credits: n, energy: 0, tf: 0 });

export const DEFAULT_CONFIG: RuleConfig = {
  playerCount: 2,
  // RD-49 (designer ruling 2026-11-26): one of each resource — the value of the first track spot.
  startingResources: { materials: 1, knowledge: 1, credits: 1, energy: 1, tf: 0 },
  maxNotches: { gate: 5, profession: 4, future: 4 },
  originGateDeployment: 'portal',
  professionRestriction: 'allMoves',
  movementColumn: 'selectedGate',
  startingWorkerSpot: 'returnTrack',
  returnRequiresOriginSelected: false,
  returnSpotRule: 'lowestAvailable',
  chronomancerFallback: 'removeAvailable',
  passRule: 'insteadOfRotation',
  passPersonalTf: 1,
  passIncome: { materials: 0, knowledge: 0, credits: 0, energy: 0, tf: 0 },
  freeNaturalNotches: 0, // RD-76: no free notches
  freeRotation: true,
  // RD-55 (designer): a pass also puts machine Fractures on the selected sectors and the Portal (RD-08 is part of the rules).
  passContamination: true,
  // RD-55: 1 LP lost per personal Fracture.
  tfPenaltyPerFracture: 1,
  trTarget: 10, // 5 × players (RD-100; set by makeConfig)
  endProjects: 5, // RD-105
  maxActiveAgendas: 5, // RD-94: at most 5 private Agendas (a new one replaces the oldest)
  maxAchievements: 5, // RD-94
  projectCompletion: 'lab',
  boardLayout: 'baseline-25-15-5',
  startingWorkersPerProfession: 1,
  maxWorkersPerProfession: 5,
  maxWorkersTotal: 15,
  // RD-53: one worker of any of the five professions for 3 / 4 / 5 Credits (preferred / secondary / neutral).
  recruitment: {
    neutral: { count: 1, cost: credits(5) },
    secondary: { count: 1, cost: credits(4) },
    preferred: { count: 1, cost: credits(3) },
  },
  recruitProfession: 'any',
  marketSize: 3, // players + 1 (set by makeConfig)
  marketDiscount: { neutral: 0, secondary: 1, preferred: 2 },
  achievementReveal: { accessible: 2, intermediate: 2, ambitious: 1 },
  achievementFirstBonus: 0, // RD-55: no first-claimant bonus
  achievementMode: 'openCards',
  achievementDisplaySize: 3, // players + 1 (set by makeConfig)
  cardHand: true,
  freeHandPlay: true, // RD-79
  typeTokens: true, // RD-81
  typeTokenCosts: { examine: 3, license: 4, contract: 5 }, // RD-85: 1/2/3/4, 2/3/4/5, 3/4/5/6 Credits by spot
  handLimit: 3, // RD-103 (was 5, RD-58)
  cardLimits: true, // RD-90
  maxMasteries: 5, // RD-102
  mandatoryActions: true,
  wheelLayout: 'random',
  recalibrate: true,
  startingAgendas: 1,
  enhancementMarketSize: 3, // players + 1 (set by makeConfig)
  roundLimit: 0,
  marketRotation: false,
  marketRefill: 'roundStart',
  marketRefreshCostPerCard: 1,
  spotRestriction: 'profession',
};

export function makeConfig(overrides: Partial<RuleConfig> = {}): RuleConfig {
  const config: RuleConfig = {
    ...DEFAULT_CONFIG,
    ...overrides,
    startingResources: { ...DEFAULT_CONFIG.startingResources, ...overrides.startingResources },
    passIncome: { ...DEFAULT_CONFIG.passIncome, ...overrides.passIncome },
    maxNotches: { ...DEFAULT_CONFIG.maxNotches, ...overrides.maxNotches },
    recruitment: { ...DEFAULT_CONFIG.recruitment, ...overrides.recruitment },
    marketDiscount: { ...DEFAULT_CONFIG.marketDiscount, ...overrides.marketDiscount },
    achievementReveal: { ...DEFAULT_CONFIG.achievementReveal, ...overrides.achievementReveal },
  };
  if (overrides.trTarget === undefined) config.trTarget = defaultTrTarget(config.playerCount);
  if (overrides.marketSize === undefined) config.marketSize = defaultPerPlayerPlusOne(config.playerCount);
  if (overrides.enhancementMarketSize === undefined) config.enhancementMarketSize = defaultPerPlayerPlusOne(config.playerCount);
  if (overrides.achievementDisplaySize === undefined) config.achievementDisplaySize = defaultPerPlayerPlusOne(config.playerCount);
  if (!Number.isInteger(config.playerCount) || config.playerCount < MIN_PLAYERS || config.playerCount > MAX_PLAYERS) {
    throw new Error(`playerCount must be ${MIN_PLAYERS}–${MAX_PLAYERS}, got ${config.playerCount}`);
  }
  return config;
}
