import { emptyPile } from './ResourceEngine';
import { makeConfig, PLAYER_COLORS, type RuleConfig } from '../rules/config';
import { GATE_TILES, PROFESSIONS } from '../types/board';
import type { GameState, PlayerState, Worker } from '../types/game';
import { normalizeSeed, shuffle } from '../utils/random';
import { emptySlot } from './ResourceEngine';
import { createSupply, emptyAssets, revealAchievements } from './CardEngine';
import { applyCommand } from './TurnEngine';
import { GATE_WHEEL_SIZE, PROFESSION_WHEEL_SIZE } from './RotationEngine';

/**
 * Ordered wheels (setup option): tiles are listed by sector, clockwise from the top. The Gate wheel turns
 * clockwise naturally, so the next selected sectors are 5, 4, 3…: ⊙ then α β γ δ ε. The Profession wheel turns
 * counter-clockwise naturally, so sectors 1, 2, 3… follow Explorer: Engineer, Scientist, Architect, Chronomancer.
 * (The shuffles still run, so both layouts deal the same cards for a seed.)
 */
const ORDERED_GATE_TILES = ['origin', 'delta', 'gamma', 'beta', 'alpha'] as const;
const ORDERED_PROFESSION_TILES = ['explorer', 'engineer', 'scientist', 'architect', 'chronomancer'] as const;

export interface PlayerSetup {
  name: string;
  color: string;
  /** Played by the computer (designer request 2026-12-04). */
  bot?: boolean;
}

export interface NewGameOptions {
  seed: number | string;
  players: PlayerSetup[];
  config?: Partial<RuleConfig>;
}

export const DEFAULT_PLAYER_COLORS: string[] = [...PLAYER_COLORS];

/**
 * Player colours are always red / blue / green / yellow (designer ruling). A requested palette colour
 * is honoured if still free; anything else gets the first free palette colour.
 */
export function assignPlayerColors(requested: (string | undefined)[]): string[] {
  const free: string[] = [...PLAYER_COLORS];
  const out: (string | null)[] = requested.map((c) => {
    const i = c ? free.indexOf(c.toLowerCase()) : -1;
    return i >= 0 ? free.splice(i, 1)[0]! : null;
  });
  return out.map((c) => c ?? free.shift()!);
}

/** Deterministic seeded setup (RD-15). */
export function createGame(opts: NewGameOptions): GameState {
  const config = makeConfig({ ...opts.config, playerCount: opts.players.length });
  const seed = normalizeSeed(opts.seed);
  let rng = seed;
  const colors = assignPlayerColors(opts.players.map((p) => p.color));

  const players: PlayerState[] = opts.players.map((p, index) => {
    const g = shuffle(GATE_TILES, rng);
    rng = g.state;
    const pr = shuffle(PROFESSIONS, rng);
    rng = pr.state;
    return {
      index,
      name: p.name,
      color: colors[index]!,
      ...(p.bot ? { bot: true } : {}),
      inventory: { ...config.startingResources },
      gateWheel: {
        tiles: config.wheelLayout === 'ordered' ? [...ORDERED_GATE_TILES] : g.result,
        rotation: 0,
        sectors: Array.from({ length: GATE_WHEEL_SIZE }, emptySlot),
        enhancements: Array.from({ length: GATE_WHEEL_SIZE }, () => null),
      },
      professionWheel: {
        tiles: config.wheelLayout === 'ordered' ? [...ORDERED_PROFESSION_TILES] : pr.result,
        sectors: Array.from({ length: PROFESSION_WHEEL_SIZE }, emptySlot),
        enhancements: Array.from({ length: PROFESSION_WHEEL_SIZE }, () => null),
      },
      legacyPoints: 0,
      assets: emptyAssets(),
    };
  });

  const workers: Worker[] = [];
  players.forEach((p) => {
    for (const profession of PROFESSIONS) {
      for (let n = 1; n <= config.startingWorkersPerProfession; n++) {
        // RD-49: starting workers stand on their return track, filling spots 1, 2, … (n − 1 is the spot index).
        const location: Worker['location'] =
          config.startingWorkerSpot === 'returnTrack' && n <= 5 ? { zone: 'lab-return', spot: n - 1 } : { zone: 'lab-start' };
        workers.push({ id: `p${p.index}-${profession}-${n}`, owner: p.index, profession, location });
      }
    }
  });

  const dealt = createSupply(rng, config);
  rng = dealt.rngState;
  const revealed = revealAchievements(rng, config);
  rng = revealed.rngState;
  // RD-33: each player starts with private Research Agendas from the shuffled deck.
  for (const p of players) p.assets.agendas = dealt.supply.agendaDeck.splice(0, config.startingAgendas);

  return {
    schemaVersion: 4,
    status: 'playing',
    finalRoundFrom: null,
    standings: null,
    origin: { seed, players: opts.players.map((p, i) => ({ name: p.name, color: colors[i]! })), config: structuredClone(config) },
    history: [],
    achievements: revealed.achievements,
    seed,
    rngState: rng,
    config,
    players,
    workers,
    board: { pastSteps: 0, presentSteps: 0, futureSteps: 0, professionRotation: 0, portal: emptySlot(), outpost: emptyPile(), basins: { P3: 0, P4: 0 } },
    supply: dealt.supply,
    currentPlayer: 0,
    turnNumber: 1,
    turn: { phase: 'rotate', rotation: null, mustQualify: false, pending: null },
    temporalRestoration: 0,
    log: [{ turn: 1, player: 0, kind: 'system', text: `New game, seed ${seed}` }],
  };
}

/**
 * Deterministic replay (Phase 5): rebuild the state after the first `count` recorded commands.
 * Returns null when the game has no origin (migrated from a save older than schema 4).
 */
export function replayGame(state: GameState, count: number = state.history.length): GameState | null {
  if (!state.origin) return null;
  let s = createGame({ seed: state.origin.seed, players: state.origin.players, config: state.origin.config });
  for (const entry of state.history.slice(0, count)) {
    const r = applyCommand(s, entry.command);
    if (!r.ok) throw new Error(`Replay diverged at turn ${entry.turn}: ${r.error}`);
    s = r.state;
  }
  return s;
}

/** Index into `history` of the first command of each turn, for stepping through a game turn by turn. */
export function turnBoundaries(state: GameState): { turn: number; player: number; start: number; end: number }[] {
  const out: { turn: number; player: number; start: number; end: number }[] = [];
  state.history.forEach((h, i) => {
    const last = out[out.length - 1];
    if (!last || last.turn !== h.turn) out.push({ turn: h.turn, player: h.player, start: i, end: i + 1 });
    else last.end = i + 1;
  });
  return out;
}
