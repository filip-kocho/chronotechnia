export type Timeline = 'past' | 'present' | 'future';

/** RD-69: four Gates (Epsilon removed). */
export const GATE_IDS = ['alpha', 'beta', 'gamma', 'delta'] as const;
/** Ring positions = Gates; each ring notch turns one Gate (90°). */
export const RING_POSITIONS = GATE_IDS.length;
export const RING_STEP_DEG = 360 / RING_POSITIONS;
export type GateId = (typeof GATE_IDS)[number];
/** Tile on a personal Gate wheel: one of the five external Gates, or Origin. */
export type GateTile = GateId | 'origin';
export const GATE_TILES: readonly GateTile[] = [...GATE_IDS, 'origin'];

export const PROFESSIONS = ['explorer', 'engineer', 'scientist', 'architect', 'chronomancer'] as const;
export type Profession = (typeof PROFESSIONS)[number];

/** RD-68: the Future's three actions — one per Project type. */
export const DISCIPLINES = ['mechanical', 'quantum', 'temporal', 'biological', 'structural'] as const;
export type Discipline = (typeof DISCIPLINES)[number];

export type Specialization = 'preferred' | 'secondary' | 'neutral';

export type ActionId =
  | 'P1' | 'P2' | 'P3' | 'P4' | 'P5'
  | 'M1' | 'M2' | 'M3' | 'M5'
  | 'F';

/** A single worker space attached to a rotating ring. */
export interface WorkerSpaceDef {
  id: string;
  timeline: Timeline;
  segmentId: string;
  /** 1-based physical index within its segment. */
  index: number;
  /** Gate index (0..4) the space is aligned with when its ring is at step 0. */
  baseGate: number;
  /** Absolute angle (deg, clockwise from top) of the space centre at ring step 0. */
  baseAngle: number;
  preferred?: Profession;
  secondary?: Profession;
  /** Temporal Fractures gained by the worker's owner when occupying this space. */
  tf: number;
  /** Future only. */
  discipline?: Discipline;
  /** RD-97: the spot sits in one Gate column of its own, even inside a wide sector. */
  ownColumn?: boolean;
  /**
   * RD-59: this spot's own counter, overriding the action's value for its specialization — amount gained,
   * cards drawn, exchange rate, recruit price in Credits, or market discount (negative = pay extra).
   * 0 on a gain / draw / exchange spot means the action is forfeit there.
   */
  value?: number;
  /** RD-60: extra rewards of this spot itself (gained on occupying it, before its action). */
  bonus?: SpotBonus;
  /** RD-60: quick Origin spot — after landing, the worker immediately returns to the Lab. */
  quickReturn?: boolean;
  /** RD-73: the hand spot of Material Recovery / Ancient Archives — takes that sector's basin. */
  takeBasin?: boolean;
}

/** RD-60: what a spot gives (or removes) on top of its action. Artifacts / Masteries come from the deck top. */
export interface SpotBonus {
  materials?: number;
  knowledge?: number;
  credits?: number;
  energy?: number;
  artifact?: number;
  mastery?: number;
  /** Free workers of the player's choice (RD-72: Lost Outpost's middle neutral spot). */
  worker?: number;
  /** Personal Temporal Fractures removed. */
  removeTf?: number;
}

export interface SegmentDef {
  id: string;
  timeline: Timeline;
  actionId: ActionId;
  name: string;
  /** Angular span at ring step 0. */
  startDeg: number;
  widthDeg: number;
  spaceIds: string[];
  /** RD-72: the Outpost basin — the part of the sector (at ring step 0) not used by its spots. */
  basin?: { startDeg: number; widthDeg: number };
}

export type Mechanism = 'gate' | 'profession' | 'future';
export type Direction = 'cw' | 'ccw';
