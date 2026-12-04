import { getCard } from '../data/cards';
import { createGame } from '../engine/GameEngine';
import { gameStats, type GameStats } from '../engine/StatsEngine';
import { rankPlayers } from '../engine/EndgameEngine';
import type { RuleConfig } from '../rules/config';
import type { ActionId } from '../types/board';
import type { GameState, Standing } from '../types/game';
import { playBotTurn, type BotWeights, DEFAULT_WEIGHTS } from './Bot';

/** Headless bot-vs-bot games for playtesting and balancing (Phase 6). */

export interface SimOptions {
  games: number;
  players: number;
  seed: string;
  config?: Partial<RuleConfig>;
  /** Safety stop: a game that has not ended after this many turns counts as a timeout. */
  maxTurns?: number;
  weights?: BotWeights;
}

export interface GameResult {
  seed: string;
  turns: number;
  rounds: number;
  endReason: 'tr' | 'roundLimit' | 'timeout';
  tr: number;
  standings: Standing[];
  stats: GameStats;
  ms: number;
}

export function simulateGame(seed: string, players: number, config: Partial<RuleConfig> = {}, maxTurns = 400, weights = DEFAULT_WEIGHTS): GameResult {
  const t0 = Date.now();
  let s: GameState = createGame({
    seed,
    players: Array.from({ length: players }, (_, i) => ({ name: `Bot ${i + 1}`, color: '#888' })),
    config,
  });
  while (s.status !== 'finished' && s.turnNumber <= maxTurns) s = playBotTurn(s, weights);
  const finished = s.status === 'finished';
  return {
    seed,
    turns: s.turnNumber - 1,
    rounds: Math.ceil((s.turnNumber - 1) / players),
    endReason: !finished ? 'timeout' : s.finalRoundFrom !== null ? 'tr' : 'roundLimit',
    tr: s.temporalRestoration,
    // Timed-out games are ranked on their final position so their scores still count.
    standings: s.standings ?? rankPlayers(s),
    stats: gameStats(s),
    ms: Date.now() - t0,
  };
}

export function* simulateMany(opts: SimOptions): Generator<GameResult> {
  for (let g = 0; g < opts.games; g++) yield simulateGame(`${opts.seed}-${g}`, opts.players, opts.config, opts.maxTurns, opts.weights);
}

// ── Aggregation ────────────────────────────────────────────────────────────
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const round1 = (x: number) => Math.round(x * 10) / 10;

export interface SimSummary {
  games: number;
  players: number;
  avgTurns: number;
  avgRounds: number;
  endReasons: Record<GameResult['endReason'], number>;
  /** Share of games won (rank 1, ties count for each) by seat. */
  seatWinRate: number[];
  avgScore: { projects: number; achievements: number; agendas: number; other: number; tfPenalty: number; total: number };
  winnerAvgTotal: number;
  avgFinalTf: number;
  avgCompletedProjects: number;
  avgPassesPerPlayer: number;
  avgWorkers: number;
  /** Share of all board moves by action. */
  actionShare: Partial<Record<ActionId, number>>;
  /** Cards taken per game, by category, with the most/least popular ids. */
  cardsTaken: { id: string; name: string; category: string; perGame: number }[];
  projectCompletions: { id: string; name: string; perGame: number }[];
  /** Achievement id → claim rate per reveal (claimants / players). */
  achievements: { id: string; name: string; revealed: number; claimRate: number }[];
  agendas: { id: string; name: string; held: number; avgLp: number }[];
  avgMsPerGame: number;
}

export function summarize(results: GameResult[], players: number): SimSummary {
  const n = results.length;
  const all = results.flatMap((r) => r.standings);
  const playerStats = results.flatMap((r) => r.stats.players);
  const wins = Array.from({ length: players }, (_, seat) => results.filter((r) => r.standings.some((s) => s.player === seat && s.rank === 1)).length / Math.max(1, n));

  const actionCounts: Partial<Record<ActionId, number>> = {};
  for (const ps of playerStats) for (const [a, c] of Object.entries(ps.actions)) actionCounts[a as ActionId] = (actionCounts[a as ActionId] ?? 0) + c;
  const totalActions = Object.values(actionCounts).reduce((a, b) => a + (b ?? 0), 0) || 1;
  const actionShare = Object.fromEntries(Object.entries(actionCounts).map(([a, c]) => [a, round1((100 * (c ?? 0)) / totalActions)]));

  const tally = (pick: (r: GameResult) => Record<string, number>) => {
    const t: Record<string, number> = {};
    for (const r of results) for (const [id, c] of Object.entries(pick(r))) t[id] = (t[id] ?? 0) + c;
    return t;
  };
  const taken = tally((r) => r.stats.cardsTaken);
  const completed = tally((r) => r.stats.projectsCompleted);

  const achRevealed: Record<string, number> = {};
  const achClaims: Record<string, number> = {};
  for (const r of results) {
    for (const [id, c] of Object.entries(r.stats.achievementClaims)) {
      achRevealed[id] = (achRevealed[id] ?? 0) + 1;
      achClaims[id] = (achClaims[id] ?? 0) + c;
    }
  }
  const agHeld: Record<string, number[]> = {};
  for (const r of results) for (const [id, lp] of Object.entries(r.stats.agendaScores)) (agHeld[id] ??= []).push(lp);

  return {
    games: n,
    players,
    avgTurns: round1(mean(results.map((r) => r.turns))),
    avgRounds: round1(mean(results.map((r) => r.rounds))),
    endReasons: {
      tr: results.filter((r) => r.endReason === 'tr').length,
      roundLimit: results.filter((r) => r.endReason === 'roundLimit').length,
      timeout: results.filter((r) => r.endReason === 'timeout').length,
    },
    seatWinRate: wins.map((x) => round1(100 * x)),
    avgScore: {
      projects: round1(mean(all.map((s) => s.projects))),
      achievements: round1(mean(all.map((s) => s.achievements))),
      agendas: round1(mean(all.map((s) => s.agendas))),
      other: round1(mean(all.map((s) => s.other))),
      tfPenalty: round1(mean(all.map((s) => s.tfPenalty))),
      total: round1(mean(all.map((s) => s.total))),
    },
    winnerAvgTotal: round1(mean(results.map((r) => r.standings[0]?.total ?? 0))),
    avgFinalTf: round1(mean(playerStats.map((p) => p.finalTf))),
    avgCompletedProjects: round1(mean(playerStats.map((p) => p.projectsCompleted))),
    avgPassesPerPlayer: round1(mean(playerStats.map((p) => p.passes))),
    avgWorkers: round1(mean(playerStats.map((p) => p.workers))),
    actionShare,
    cardsTaken: Object.entries(taken)
      .map(([id, c]) => ({ id, name: getCard(id).name, category: getCard(id).category, perGame: round1(c / n) }))
      .sort((a, b) => b.perGame - a.perGame),
    projectCompletions: Object.entries(completed)
      .map(([id, c]) => ({ id, name: getCard(id).name, perGame: round1(c / n) }))
      .sort((a, b) => b.perGame - a.perGame),
    achievements: Object.keys(achRevealed)
      .map((id) => ({ id, name: getCard(id).name, revealed: achRevealed[id]!, claimRate: round1((100 * achClaims[id]!) / (achRevealed[id]! * players)) }))
      .sort((a, b) => b.claimRate - a.claimRate),
    agendas: Object.entries(agHeld)
      .map(([id, lps]) => ({ id, name: getCard(id).name, held: lps.length, avgLp: round1(mean(lps)) }))
      .sort((a, b) => b.avgLp - a.avgLp),
    avgMsPerGame: Math.round(mean(results.map((r) => r.ms))),
  };
}
