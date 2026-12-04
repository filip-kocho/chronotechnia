import { getArtifact, getFacility, getMastery, getProject, getTechnology } from '../data/cards';
import { PROFESSIONS } from '../types/board';
import type { Condition, Metric } from '../types/cards';
import type { GameState, PlayerState } from '../types/game';
import { RESOURCE_TYPES } from '../types/resources';

/** Value of a metric for one player (used by Achievements and Agendas). */
export function metricValue(state: GameState, playerIndex: number, metric: Metric): number {
  const p = state.players[playerIndex] as PlayerState;
  const a = p.assets;
  const completed = a.projects.filter((x) => x.stage === 4);
  switch (metric.m) {
    case 'owned':
      switch (metric.category) {
        case 'artifact':
          return a.artifacts.length;
        case 'technology':
          return a.technologies.length;
        case 'facility':
          return a.facilities.length;
        case 'project':
          return a.projects.length;
        case 'mastery':
          return a.masteries.length;
        case 'enhancement':
          return [...p.gateWheel.enhancements, ...p.professionWheel.enhancements].filter(Boolean).length;
      }
      return 0;
    case 'distinctTypes':
      if (metric.category === 'artifact') return new Set(a.artifacts.map((id) => getArtifact(id).type)).size;
      if (metric.category === 'technology') return new Set(a.technologies.map((id) => getTechnology(id).type)).size;
      return new Set(a.facilities.map((f) => getFacility(f.id).type)).size;
    case 'ofType':
      if (metric.category === 'artifact') return a.artifacts.filter((id) => getArtifact(id).type === metric.type).length;
      if (metric.category === 'technology') return a.technologies.filter((id) => getTechnology(id).type === metric.type).length;
      return a.facilities.filter((f) => getFacility(f.id).type === metric.type).length;
    case 'facilitiesLevel2':
      return a.facilities.filter((f) => f.level === 2).length;
    case 'projectsCompleted':
      return completed.length;
    case 'projectsAtStage':
      return a.projects.filter((x) => x.stage >= metric.stage).length;
    case 'completedOfDiscipline':
      return completed.filter((x) => getProject(x.id).type === metric.discipline).length;
    case 'completedDisciplines':
      return new Set(completed.map((x) => getProject(x.id).type)).size;
    case 'workers':
      return state.workers.filter((w) => w.owner === playerIndex).length;
    case 'maxOfProfession':
      return Math.max(...PROFESSIONS.map((pr) => state.workers.filter((w) => w.owner === playerIndex && w.profession === pr).length));
    case 'tf':
      return p.inventory.tf;
    case 'resources':
      return RESOURCE_TYPES.reduce((s, k) => s + p.inventory[k], 0);
    case 'chargedMasteries':
      return a.masteries.filter((m) => m.charges > 0 && getMastery(m.id)).length;
    case 'cardSpotsOccupied':
      return state.workers.filter((w) => w.owner === playerIndex && w.location.zone === 'lab-card').length;
  }
}

export function conditionMet(state: GameState, playerIndex: number, c: Condition): boolean {
  const v = metricValue(state, playerIndex, c.metric);
  return c.op === '>=' ? v >= c.value : v <= c.value;
}

export const allMet = (state: GameState, playerIndex: number, conditions: Condition[]) =>
  conditions.every((c) => conditionMet(state, playerIndex, c));
