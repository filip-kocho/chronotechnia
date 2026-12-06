import type { RuleConfig } from '../rules/config';
import type { ActionId, Direction, Discipline, GateTile, Mechanism, Profession, Timeline } from './board';
import type { AchievementState, CardSupply, PlayerAssets } from './cards';
import type { DepositSlot, Pile, ResourceType } from './resources';

export type WorkerLocation =
  | { zone: 'lab-start' }
  /** Spot index 0..4 on the worker's own profession return track. */
  | { zone: 'lab-return'; spot: number }
  /** The worker spot printed on an owned Technology, Facility or Project. */
  | { zone: 'lab-card'; cardId: string }
  | { zone: 'board'; timeline: Timeline; spaceId: string };

export interface Worker {
  id: string;
  owner: number;
  profession: Profession;
  location: WorkerLocation;
}

export interface GateWheelState {
  /** Tiles in sector order 0..5, sector 0 at the top at rotation 0, numbered clockwise. */
  tiles: GateTile[];
  /** Unbounded notch count, clockwise positive. */
  rotation: number;
  sectors: DepositSlot[];
  /** Installed Wheel Enhancement id per sector (Phase 4). */
  enhancements: (string | null)[];
}

export interface ProfessionWheelState {
  /** Tiles in sector order 0..4. The rotation index is shared (BoardState.professionRotation). */
  tiles: Profession[];
  sectors: DepositSlot[];
  enhancements: (string | null)[];
}

export interface PlayerState {
  index: number;
  name: string;
  color: string;
  /** Played by the computer: the game takes its turns automatically. */
  bot?: boolean;
  /** Inventory; `tf` is the personal Temporal Fracture supply. */
  inventory: Pile;
  gateWheel: GateWheelState;
  professionWheel: ProfessionWheelState;
  legacyPoints: number;
  assets: PlayerAssets;
}

export interface BoardState {
  pastSteps: number;
  presentSteps: number;
  futureSteps: number;
  /** Shared by every player's Profession wheel. Unbounded, clockwise positive. */
  professionRotation: number;
  portal: DepositSlot;
  /**
   * RD-72: the Lost Outpost basin. Every Gate wheel rotation adds 1 resource of the newly selected Gate
   * (α Materials, β Knowledge, γ Credits, δ Energy, ⊙ a Fracture); Lost Outpost takes it all.
   */
  outpost: Pile;
  /** RD-73: single-resource basins — Material Recovery (P3, Materials) and Ancient Archives (P4, Knowledge). */
  basins: { P3: number; P4: number };
}

export interface RotationRecord {
  mechanism: Mechanism;
  direction: Direction;
  notches: number;
  cost: Pile;
}

export type DecisionKind = 'keepArtifact' | 'researchTechnology' | 'buildFacility' | 'keepProject' | 'keepMastery' | 'keepAgenda' | 'keepBonus';

/** A card choice that pauses the turn after a worker arrives on a card action (Phase 3). */
export interface PendingDecision {
  kind: DecisionKind;
  /** Absent for an RD-96 bonus-card choice. */
  source?: ActionId;
  /** Card ids offered. */
  options: string[];
  /** True when the options were drawn face-down from a deck (unchosen cards go to the deck bottom). */
  fromDeck: boolean;
  /** Extra cost reduction from the action space's specialization. */
  discount: number;
  /** RD-52: the discount reduces only this resource (absent: largest components first, RD-24). */
  discountResource?: ResourceType;
  /** Whether the player may take nothing. */
  optional: boolean;
  discipline?: Discipline;
}

export interface TurnState {
  phase: 'rotate' | 'move' | 'decide';
  rotation: RotationRecord | null;
  /** True after a Future rotation: the next movement must qualify and passing is forbidden. */
  mustQualify: boolean;
  pending: PendingDecision | null;
  /** RD-60: a worker that landed on a quick Origin spot and must now return to the Lab. */
  quickReturn?: string;
  /** RD-78: the direction each wheel has turned this turn — a wheel turns one way only per turn. */
  rotated?: Partial<Record<Mechanism, Direction>>;
  /** RD-88: an Instant Mastery has been invoked this turn (only one per turn). */
  masteryUsed?: boolean;
  /** RD-95: the selected sectors of both wheels have been collected this turn. */
  collected?: boolean;
  /**
   * RD-96: bonus Artifacts / Masteries (spot or tile rewards) that need the player to give up a card. Each becomes a
   * 'keepBonus' decision (give a card up, or leave the bonus card) once no other decision is open.
   */
  bonusQueue?: string[];
}

export interface LogEntry {
  turn: number;
  player: number;
  kind: 'rotate' | 'move' | 'pass' | 'collect' | 'tf' | 'action' | 'system' | 'card' | 'achievement' | 'complete' | 'endgame';
  text: string;
}

export type GameStatus = 'playing' | 'finalRound' | 'finished';

export interface Standing {
  player: number;
  rank: number;
  projects: number;
  achievements: number;
  agendas: number;
  other: number;
  tfPenalty: number;
  total: number;
  tf: number;
  completedProjects: number;
}

/** Everything needed to rebuild the game from scratch (deterministic replay). */
export interface GameOrigin {
  seed: number;
  players: { name: string; color: string }[];
  config: RuleConfig;
}

export interface HistoryEntry {
  turn: number;
  player: number;
  command: Command;
}

export interface GameState {
  schemaVersion: 4;
  /** Phase 5: endgame state. */
  status: GameStatus;
  /** Turn on which the Temporal Restoration target was reached. */
  finalRoundFrom: number | null;
  /** Final ranking, set when the game finishes. */
  standings: Standing[] | null;
  /** Rebuild data; null for games migrated from older saves (replay unavailable). */
  origin: GameOrigin | null;
  /** Every successfully applied command, in order. */
  history: HistoryEntry[];
  /** Public Scientific Achievements (Phase 4). */
  achievements: AchievementState;
  seed: number;
  rngState: number;
  config: RuleConfig;
  players: PlayerState[];
  workers: Worker[];
  board: BoardState;
  supply: CardSupply;
  currentPlayer: number;
  /** 1-based global turn counter. */
  turnNumber: number;
  turn: TurnState;
  temporalRestoration: number;
  log: LogEntry[];
}

export type P6Choice = 'materials' | 'knowledge' | 'mixed';

/** RD-62: what an Enhancement tile reward gives — a resource (any-resource tiles) or Artifact / Mastery (α). */
export type TilePick = 'materials' | 'knowledge' | 'credits' | 'energy' | 'artifact' | 'mastery';
/** The player's picks for the rewards of the selected Gate / Profession tiles, made with the move. */
export type TilePicks = Partial<Record<'gate' | 'profession', TilePick>>;

/** Player decision attached to a move whose destination action needs one. */
export type ActionChoice =
  | { kind: 'expedition'; option: P6Choice }
  /** Professions to recruit; an empty list declines the recruitment. */
  | { kind: 'recruit'; professions: Profession[] }
  /** RD-53 (P5 Lost Outpost): each Energy or Credit paid gives `rate` Materials or Knowledge, split as chosen. Paying nothing declines. */
  | { kind: 'exchange'; pay: { energy: number; credits: number }; gain: { materials: number; knowledge: number } }
  /** RD-85 (P4 Ancient Archives, spots 1–4): take an Examination of this Artifact type instead of the Knowledge. */
  | { kind: 'examine'; type: string }
  /**
   * RD-86 (P3 Material Recovery, spots 1–4): Acquisition instead of the Materials — give up a Technology /
   * Facility / Project (display or hand) for an Examination / License / Contract of every type it requires that
   * the player neither owns nor holds, plus 3/2/1/0 Credits by spot.
   */
  | { kind: 'acquire'; cardId: string; from: 'display' | 'hand' };

/**
 * What a returning worker does on a card: operate it (activate / operate / develop / recharge),
 * upgrade a Level I Facility, or (Explorer) install a Wheel Enhancement from the market on a sector.
 */
export type CardMode = 'operate' | 'upgrade' | 'install';

export type MoveTarget =
  | { zone: 'board'; spaceId: string }
  | { zone: 'lab-return' }
  | { zone: 'lab-card'; cardId: string; mode: CardMode; sector?: number; discard?: string };

export type Command =
  | { type: 'ROTATE'; mechanism: Mechanism; direction: Direction; notches: number }
  | { type: 'MOVE_WORKER'; workerId: string; to: MoveTarget; choice?: ActionChoice; tilePicks?: TilePicks }
  | { type: 'PASS_MOVEMENT' }
  /** Resolve the pending card decision: a card id from the options, or null to take nothing. */
  | {
      type: 'DECIDE';
      cardId: string | null;
      /** RD-58: build from the market, reserve into the hand, use a hand card, or start a drawn Project. */
      how?: 'take' | 'build' | 'reserve' | 'fromHand' | 'start' | 'license' | 'contract' | 'examine';
      /** RD-90: the owned card to give up when a card limit is reached and there is a choice. */
      replace?: string;
    }
  /** Invoke an Instant Temporal Mastery (spends a charge). Allowed before or after rotating. */
  | { type: 'USE_MASTERY'; cardId: string }
  /** RD-63: instead of rotating, bring a board worker home through the selected Gate column or profession. */
  | { type: 'RECALIBRATE'; workerId: string; via: 'gate' | 'profession' }
  /** RD-55: pay 1 Credit per open card to replace a whole market (any time on your turn). */
  | { type: 'REFRESH_MARKET'; market: 'technology' | 'facility' | 'enhancement' }
  /** RD-76: free exchange — 2 Materials / 2 Knowledge → 1 Credit, 1 Credit → 1 Materials / 1 Knowledge. */
  | { type: 'EXCHANGE'; give: 'materials' | 'knowledge' | 'credits' | 'energy'; get: 'materials' | 'knowledge' | 'credits' | 'energy' }
  /** RD-79: play a hand card into your field at any time on your turn (full cost / Project requirements). */
  | { type: 'PLAY_FROM_HAND'; cardId: string; replace?: string }
  /** RD-87: score a revealed Achievement the player meets right now (any time on their turn). */
  | { type: 'CLAIM_ACHIEVEMENT'; achievementId: string };

export type CommandResult =
  | { ok: true; state: GameState }
  | { ok: false; error: string };

export type { ResourceType };
