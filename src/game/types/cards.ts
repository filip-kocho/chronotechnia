import type { ActionId, Discipline, Mechanism, Profession } from './board';
import type { Pile, ResourceType } from './resources';

/** RD-90: five types of every science deck (5 × 6 = 30 cards each) — Maps removed. */
export const ARTIFACT_TYPES = ['records', 'tools', 'samples', 'anomalies', 'relics'] as const;
export type ArtifactType = (typeof ARTIFACT_TYPES)[number];

export const TECHNOLOGY_TYPES = ['energy', 'computation', 'fabrication', 'medicine', 'chronometry'] as const;
export type TechnologyType = (typeof TECHNOLOGY_TYPES)[number];

export const FACILITY_TYPES = ['production', 'research', 'power', 'engineering', 'institutional'] as const;
export type FacilityType = (typeof FACILITY_TYPES)[number];

/** RD-90: five Project types, each with its own Future action and deck. */
export const PROJECT_TYPES = ['mechanical', 'quantum', 'temporal', 'biological', 'structural'] as const;
export type ProjectType = (typeof PROJECT_TYPES)[number];

/** Which Project deck each Future action draws from — its own type since RD-68. */
export const PROJECT_DECK_OF: Record<Discipline, ProjectType> = {
  mechanical: 'mechanical',
  quantum: 'quantum',
  temporal: 'temporal',
  biological: 'biological',
  structural: 'structural',
};

export type CardCategory = 'artifact' | 'technology' | 'facility' | 'project';
export const CARD_CATEGORIES: readonly CardCategory[] = ['artifact', 'technology', 'facility', 'project'];

/** Partial pile used in card data; missing keys are 0. */
export type PileSpec = Partial<Pile>;

/**
 * Immediate effects. Each `op` has an explicit handler in engine/EffectEngine.ts —
 * card text is generated from this data, never evaluated.
 */
export type Effect =
  /** Gain resources and/or personal TF (tf > 0 means gaining Fractures). */
  | { op: 'gain'; pile: PileSpec }
  /** Remove personal TF (up to what the player has). */
  | { op: 'removeTf'; amount: number }
  /** Remove machine TF from the player's own wheel sectors (settled first). */
  | { op: 'cleanseWheels'; amount: number }
  | { op: 'lp'; amount: number }
  | { op: 'tr'; amount: number }
  /** Gain `pile` for each owned asset of a category (up to `max` times when given). */
  | { op: 'gainPer'; pile: PileSpec; per: CardCategory; max?: number }
  /** RD-100: add `amount` charges to each of the player's other Temporal Masteries (up to their capacity). */
  | { op: 'rechargeMastery'; amount: number }
  /** RD-101: discard up to `max` TF from your supply and gain 1 LP for each. */
  | { op: 'tfToLp'; max: number };

/**
 * Ongoing modifiers. Handled in engine/PassiveEngine.ts.
 * RD-100 themes: Technologies work on the player's own board (wheels, exchange, return track, card spots);
 * Facilities on the main board's actions (action bonuses, build discounts); Temporal Masteries on time (rings,
 * Fractures, returns, other Masteries — see MasteryHook).
 */
export type Passive =
  /** Extra reward whenever the owner resolves a timeline action. */
  | { kind: 'actionBonus'; action: ActionId; pile: PileSpec }
  /** Extra reward when a worker of `profession` returns to its profession track. */
  | { kind: 'returnBonus'; profession: Profession; pile: PileSpec }
  /** The first paid notch of each manipulation of `mechanism` costs nothing. */
  | { kind: 'freeNotch'; mechanism: Mechanism }
  /** Reduces resource costs of researching / building / developing by `amount`. */
  | { kind: 'discount'; category: 'technology' | 'facility' | 'project'; amount: number }
  /** Ignore Temporal Fractures printed on crowded worker spaces. */
  | { kind: 'tfShield' }
  /** RD-101: a personal free exchange — 1 `give` → 1 `get` (improves or adds to the board's exchanges). */
  | { kind: 'exchange'; give: ExchangeResource; get: ExchangeResource }
  /** RD-100: extra reward when one of your `profession` workers takes a card spot in your laboratory. */
  | { kind: 'cardSpotBonus'; profession: Profession; pile: PileSpec }
  /** RD-101: card-spot operations in your laboratory cost `amount` resource less. */
  | { kind: 'cardSpotDiscount'; amount: number }
  /** RD-101: collecting your selected sector of this wheel also gains `pile`. */
  | { kind: 'collectBonus'; mechanism: 'gate' | 'profession'; pile: PileSpec }
  /** RD-101: collecting your selected sector of this wheel also collects the next sector (clockwise). */
  | { kind: 'collectNext'; mechanism: 'gate' | 'profession' }
  /** RD-101: a worker leaving your return track for the Past gains `pile`. */
  | { kind: 'deployBonus'; pile: PileSpec }
  /** RD-101: card capacity — hand cards, Agendas, Mastery charges, or one more card seen when drawing. */
  | { kind: 'capacity'; what: 'hand' | 'agendas' | 'masteryCharges' | 'artifactDraw' | 'masteryDraw' | 'projectDraw'; amount: number };

export type ExchangeResource = 'materials' | 'knowledge' | 'credits' | 'energy';

export interface Operation {
  cost: PileSpec;
  effects: Effect[];
}

interface CardBase {
  id: string;
  name: string;
  flavor: string;
}

export interface ArtifactCard extends CardBase {
  category: 'artifact';
  type: ArtifactType;
  discovery: Effect[];
}

export interface TechnologyCard extends CardBase {
  category: 'technology';
  type: TechnologyType;
  requires: ArtifactType[];
  cost: PileSpec;
  /** Active as soon as the Technology is researched. */
  learned: Passive;
  /** Resolved when a returning Engineer takes the card's worker spot. */
  activation: Operation;
}

export interface FacilityCard extends CardBase {
  category: 'facility';
  type: FacilityType;
  /** Technologies only (no Artifact requirements). */
  requires: TechnologyType[];
  cost: PileSpec;
  level1: Operation;
  upgradeCost: PileSpec;
  /** RD-100: resolved when the Facility is upgraded to Level II. */
  upgradeEffects: Effect[];
  level2: Operation;
  /** Active only while the Facility is at Level II. */
  advanced: Passive;
}

export type ProjectStageName = 'research' | 'implementation' | 'completion';
export const PROJECT_STAGES: readonly ProjectStageName[] = ['research', 'implementation', 'completion'];

export interface ProjectCard extends CardBase {
  category: 'project';
  type: ProjectType;
  requires: FacilityType[];
  /** Initiation effects (on acquisition). */
  initiation: Effect[];
  /** RD-100: each development stage pays its cost and gains its Legacy Points (effects); no other stage gains. */
  stages: Record<ProjectStageName, Operation>;
  /** Total LP over the three stages (RD-100: earned stage by stage, not at completion). */
  lp: number;
  tr: number;
}

// ── Phase 4: Temporal Masteries ─────────────────────────────────────────────
export const MASTERY_TYPES = ['permanent', 'instant', 'triggered'] as const;
export type MasteryAbility = (typeof MASTERY_TYPES)[number];

/**
 * Charge-consuming ability hooks. Permanent = ongoing modifier, Triggered = reaction to an event;
 * both fire automatically while the Mastery has charges, spending one each time (MasteryEngine).
 */
export type MasteryHook =
  // Permanent modifiers
  | { kind: 'freeNotch'; mechanism: Mechanism }
  | { kind: 'actionBonus'; action: ActionId; pile: PileSpec }
  | { kind: 'returnBonus'; profession: Profession; pile: PileSpec }
  // Triggered reactions
  | { kind: 'shieldSpaceTf' }
  | { kind: 'absorbCollectedTf'; amount: number }
  | { kind: 'onProjectComplete'; effects: Effect[] }
  | { kind: 'onPass'; effects: Effect[] }
  | { kind: 'onDeploy'; effects: Effect[] }
  /** RD-100: a worker comes home to its return track (from the Future). */
  | { kind: 'onReturn'; effects: Effect[] };

export interface MasteryCard extends CardBase {
  category: 'mastery';
  type: MasteryAbility;
  capacity: number;
  /** Permanent / Triggered. */
  hook?: MasteryHook;
  /** Instant: resolved when the owner invokes the Mastery. */
  effects?: Effect[];
  /** Returning Chronomancer: pay `cost`, refill charges, resolve `effects`. */
  recharge: Operation;
}

// ── Phase 4: Objectives ─────────────────────────────────────────────────────
/** Measurable quantities of one player's position (engine/MetricEngine.ts). */
export type Metric =
  | { m: 'owned'; category: CardCategory | 'mastery' | 'enhancement' }
  | { m: 'distinctTypes'; category: 'artifact' | 'technology' | 'facility' }
  | { m: 'ofType'; category: 'artifact' | 'technology' | 'facility'; type: string }
  | { m: 'facilitiesLevel2' }
  | { m: 'projectsCompleted' }
  | { m: 'projectsAtStage'; stage: 2 | 3 }
  | { m: 'completedOfDiscipline'; discipline: ProjectType }
  | { m: 'completedDisciplines' }
  | { m: 'workers' }
  | { m: 'maxOfProfession' }
  | { m: 'tf' }
  | { m: 'resources' }
  | { m: 'chargedMasteries' }
  | { m: 'cardSpotsOccupied' };

export interface Condition {
  metric: Metric;
  op: '>=' | '<=';
  value: number;
}

export const ACHIEVEMENT_TIERS = ['accessible', 'intermediate', 'ambitious'] as const;
export type AchievementTier = (typeof ACHIEVEMENT_TIERS)[number];

export interface AchievementCard extends CardBase {
  category: 'achievement';
  type: AchievementTier;
  /** All must hold. */
  requires: Condition[];
  lp: number;
}

export const AGENDA_THEMES = ['specialization', 'diversification', 'reconstruction', 'industry', 'workforce', 'fractures'] as const;
export type AgendaTheme = (typeof AGENDA_THEMES)[number];

export type AgendaScoring =
  | { kind: 'threshold'; requires: Condition[]; lp: number }
  /** RD-100: no "max" — every counted item scores. */
  | { kind: 'per'; metric: Metric; lpEach: number; /** RD-108: most LP it can score (none = no maximum, RD-100). */ max?: number };

export interface AgendaCard extends CardBase {
  category: 'agenda';
  type: AgendaTheme;
  scoring: AgendaScoring;
}

// ── Phase 4: Wheel Enhancements ─────────────────────────────────────────────
export const ENHANCEMENT_TYPES = ['gate', 'profession'] as const;
export type EnhancementWheel = (typeof ENHANCEMENT_TYPES)[number];

/** Active while the enhanced sector is the selected one (EnhancementEngine). */
export type EnhancementEffect =
  | { kind: 'adjacentGates' }
  | { kind: 'alsoAllow'; profession: Profession }
  | { kind: 'collectBonus'; pile: PileSpec }
  | { kind: 'freeLeave' }
  | { kind: 'tfGuard' }
  | { kind: 'scienceDiscount'; amount: number }
  | { kind: 'deployBonus'; pile: PileSpec }
  | { kind: 'actionBonus'; action: ActionId; pile: PileSpec }
  /**
   * RD-62 (designer Enhancement table): a sector tile. While its sector is selected, the player may use any of
   * its symbols (Gates or professions) and, after moving a worker, gains its reward.
   */
  | { kind: 'tile'; symbols: string[]; gain?: TileGain };

/** RD-62: reward of a Level I / II tile. */
export interface TileGain {
  pile?: PileSpec;
  /** Personal Fractures removed. */
  removeTf?: number;
  /** α: one Artifact or one Mastery (deck top); any: one resource of the player's choice. */
  choice?: 'artifactOrMastery' | 'anyResource';
}

export interface EnhancementCard extends CardBase {
  category: 'enhancement';
  type: EnhancementWheel;
  /** RD-62: Level I (one symbol + reward), II (two symbols + any resource), III (three symbols). */
  level?: 1 | 2 | 3;
  /** Resources paid; `tf` here means Fractures the installer TAKES (RD-62 cost legend). */
  cost: PileSpec;
  /** RD-62: DC = discard 1 card, DW = discard 1 worker. */
  discard?: 'card' | 'worker';
  effect: EnhancementEffect;
}

export type Card = ArtifactCard | TechnologyCard | FacilityCard | ProjectCard | MasteryCard | AchievementCard | AgendaCard | EnhancementCard;
export type AnyCategory = Card['category'];

export interface OwnedMastery {
  id: string;
  charges: number;
}

export interface AchievementState {
  revealed: string[];
  /** RD-56 open cards: face-down Achievements that refill the display at round start (empty in fixed-tier games). */
  deck?: string[];
  /** Achievement id → player indices in claim order (first = first claimant). */
  claims: Record<string, number[]>;
}

// ── Ownership state ─────────────────────────────────────────────────────────
/** 1 Initiated · 2 Researched · 3 Implemented · 4 Completed */
export type ProjectStage = 1 | 2 | 3 | 4;

export interface OwnedFacility {
  id: string;
  level: 1 | 2;
}

export interface OwnedProject {
  id: string;
  stage: ProjectStage;
}

export interface PlayerAssets {
  artifacts: string[];
  technologies: string[];
  facilities: OwnedFacility[];
  projects: OwnedProject[];
  masteries: OwnedMastery[];
  /** Private Research Agendas. */
  agendas: string[];
  /**
   * RD-57: Technologies, Facilities and Projects taken but not yet played. Each keeps the discount of
   * the spot it was taken on, applied when the card is played. Optional for older saves.
   */
  hand?: HandCard[];
  /** RD-82: Examinations — one-time Artifact-type tokens, spent to meet a Technology's requirement. */
  examinations?: ArtifactType[];
  /** RD-81: Licenses — one-time Technology-type tokens, spent to meet a Facility's requirement. */
  licenses?: TechnologyType[];
  /** RD-81: Contracts — one-time Facility-type tokens, spent to meet a Project's requirement. */
  contracts?: FacilityType[];
}

export interface HandCard {
  id: string;
  /** Discount points from the action spot (M1 any resource, M2 Materials). */
  discount: number;
  discountResource?: ResourceType;
}

export interface CardSupply {
  artifactDeck: string[];
  technologyDeck: string[];
  technologyMarket: string[];
  facilityDeck: string[];
  facilityMarket: string[];
  projectDecks: Record<ProjectType, string[]>;
  masteryDeck: string[];
  agendaDeck: string[];
  enhancementDeck: string[];
  enhancementMarket: string[];
}
