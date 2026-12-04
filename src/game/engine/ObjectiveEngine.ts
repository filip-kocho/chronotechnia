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
  const player = draft.players[playerIndex] as PlayerState;
  const lines: string[] = [];
  const taken = draft.config.achievementMode === 'openCards';
  for (const id of [...draft.achievements.revealed]) {
    const claims = (draft.achievements.claims[id] ??= []);
    if (claims.includes(playerIndex)) continue;
    const card = getAchievement(id);
    if (!allMet(draft, playerIndex, card.requires)) continue;
    const first = claims.length === 0;
    const lp = card.lp + (first ? draft.config.achievementFirstBonus : 0);
    claims.push(playerIndex);
    player.legacyPoints += lp;
    if (taken) draft.achievements.revealed = draft.achievements.revealed.filter((x) => x !== id);
    const bonus = first && draft.config.achievementFirstBonus ? ' (first claimant)' : '';
    lines.push(`Achievement ${card.name} claimed: +${lp} LP${bonus}${taken ? ' — card taken, its place refills next round' : ''}`);
  }
  return lines;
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
  return Math.min(s.max, metricValue(state, playerIndex, s.metric) * s.lpEach);
}

export function agendasScore(state: GameState, playerIndex: number): number {
  const p = state.players[playerIndex] as PlayerState;
  return p.assets.agendas.reduce((sum, id) => sum + agendaScore(state, playerIndex, getAgenda(id)), 0);
}
