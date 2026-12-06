import { getProject } from '../data/cards';
import { PROJECT_STAGES } from '../types/cards';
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

/** LP a Project has earned so far: the 'lp' effects of the stages it has passed. */
export function projectLpEarned(projectId: string, stage: number): number {
  const card = getProject(projectId);
  return PROJECT_STAGES.slice(0, Math.max(0, stage - 1)).reduce(
    (s, name) => s + card.stages[name].effects.reduce((n, e) => n + (e.op === 'lp' ? e.amount : 0), 0),
    0,
  );
}

/** Final LP = Project LP + Achievement LP + Agenda LP + other LP − TF penalty (spec §23). */
export function scoreBreakdown(state: GameState, playerIndex: number): ScoreBreakdown {
  const p = state.players[playerIndex] as PlayerState;
  // RD-100: Project LP are earned stage by stage (stage 2 = researched … 4 = completed).
  const projects = p.assets.projects.reduce((s, x) => s + projectLpEarned(x.id, x.stage), 0);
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
