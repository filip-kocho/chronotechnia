import { getProject } from '../data/cards';
import type { GameState, PlayerState } from '../types/game';
import { achievementLp, agendasScore } from './ObjectiveEngine';

export interface ScoreBreakdown {
  projects: number;
  achievements: number;
  /** Projected: private Agendas are scored at game end. */
  agendas: number;
  /** Artifacts, Masteries and other card effects. */
  other: number;
  tfPenalty: number;
  total: number;
}

/** Final LP = Project LP + Achievement LP + Agenda LP + other LP − TF penalty (spec §23). */
export function scoreBreakdown(state: GameState, playerIndex: number): ScoreBreakdown {
  const p = state.players[playerIndex] as PlayerState;
  const projects = p.assets.projects.filter((x) => x.stage === 4).reduce((s, x) => s + getProject(x.id).lp, 0);
  const achievements = achievementLp(state, playerIndex);
  const agendas = agendasScore(state, playerIndex);
  const other = p.legacyPoints - projects - achievements;
  const tfPenalty = p.inventory.tf * state.config.tfPenaltyPerFracture;
  return { projects, achievements, agendas, other, tfPenalty, total: p.legacyPoints + agendas - tfPenalty };
}

/** Score if the game ended now, including the projected Agenda score. */
export function finalScore(state: GameState, player: PlayerState): number {
  return scoreBreakdown(state, player.index).total;
}
