import { getAchievement, getAgenda } from '../data/cards';
import type { AgendaCard } from '../types/cards';
import type { GameState, PlayerState } from '../types/game';
import { allMet, metricValue } from './MetricEngine';

/**
 * Public Scientific Achievements are checked automatically for the active player at the end of each
 * of their turns (no worker needed). RD-56 open cards: the claimant takes the card (it leaves the display
 * until the round-start refill). Fixed tiers (RD-32): each player may claim each revealed Achievement once.
 * The first claimant gains config.achievementFirstBonus. Returns log lines. Mutates the draft.
 */
export function claimAchievements(draft: GameState, playerIndex: number): string[] {
  const lines: string[] = [];
  for (const id of claimableAchievements(draft, playerIndex)) {
    if (achievementsOf(draft, playerIndex).length >= draft.config.maxAchievements) break; // RD-94
    lines.push(claimAchievement(draft, playerIndex, id));
  }
  return lines;
}

/** RD-87: the revealed Achievements this player meets right now and has not claimed yet. */
/** RD-94: the Achievements this player has scored, in order. */
export function achievementsOf(state: GameState, playerIndex: number): string[] {
  return Object.entries(state.achievements.claims).filter(([, c]) => c.includes(playerIndex)).map(([id]) => id);
}

export function claimableAchievements(state: GameState, playerIndex: number): string[] {
  // RD-94: a player who has scored the maximum (5) scores no more.
  if (achievementsOf(state, playerIndex).length >= (state.config.maxAchievements ?? Infinity)) return [];
  return state.achievements.revealed.filter(
    (id) => !(state.achievements.claims[id] ?? []).includes(playerIndex) && allMet(state, playerIndex, getAchievement(id).requires),
  );
}

/** Claim one Achievement the player meets (checked by the caller). Mutates the draft; returns the log line. */
export function claimAchievement(draft: GameState, playerIndex: number, id: string): string {
  const player = draft.players[playerIndex] as PlayerState;
  const taken = draft.config.achievementMode === 'openCards';
  const claims = (draft.achievements.claims[id] ??= []);
  const card = getAchievement(id);
  const first = claims.length === 0;
  const lp = card.lp + (first ? draft.config.achievementFirstBonus : 0);
  claims.push(playerIndex);
  player.legacyPoints += lp;
  if (taken) draft.achievements.revealed = draft.achievements.revealed.filter((x) => x !== id);
  const bonus = first && draft.config.achievementFirstBonus ? ' (first claimant)' : '';
  return `Achievement ${card.name} claimed: +${lp} LP${bonus}${taken ? ' — card taken, its place refills next round' : ''}`;
}

/** LP this player has earned from Achievements so far. */
export function achievementLp(state: GameState, playerIndex: number): number {
  let total = 0;
  for (const [id, claims] of Object.entries(state.achievements.claims)) {
    const pos = claims.indexOf(playerIndex);
    if (pos < 0) continue;
    total += getAchievement(id).lp + (pos === 0 ? state.config.achievementFirstBonus : 0);
  }
  return total;
}

/** LP a Research Agenda would score if the game ended now. */
export function agendaScore(state: GameState, playerIndex: number, card: AgendaCard): number {
  const s = card.scoring;
  if (s.kind === 'threshold') return allMet(state, playerIndex, s.requires) ? s.lp : 0;
  const lp = metricValue(state, playerIndex, s.metric) * s.lpEach;
  return s.max !== undefined ? Math.min(s.max, lp) : lp; // RD-100: no maximum unless the card sets one (RD-108)
}

export function agendasScore(state: GameState, playerIndex: number): number {
  const p = state.players[playerIndex] as PlayerState;
  return p.assets.agendas.reduce((sum, id) => sum + agendaScore(state, playerIndex, getAgenda(id)), 0);
}
