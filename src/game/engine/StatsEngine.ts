import { SEGMENT_BY_ID, getSpace } from '../data/board';
import { getAgenda, getCard } from '../data/cards';
import type { ActionId, Mechanism } from '../types/board';
import type { GameState } from '../types/game';
import { agendaScore } from './ObjectiveEngine';

export interface PlayerStats {
  player: number;
  turns: number;
  rotations: Record<Mechanism, number>;
  notches: number;
  moves: { deploy: number; advance: number; returnTrack: number; returnCard: number };
  passes: number;
  actions: Partial<Record<ActionId, number>>;
  cardsTaken: number;
  masteriesInvoked: number;
  projectsCompleted: number;
  achievementsClaimed: number;
  finalTf: number;
  workers: number;
}

export interface GameStats {
  players: PlayerStats[];
  /** Cards acquired by anyone (id → count), from card decisions. */
  cardsTaken: Record<string, number>;
  /** Completed Projects by id. */
  projectsCompleted: Record<string, number>;
  /** Revealed Achievement id → number of claimants. */
  achievementClaims: Record<string, number>;
  /** Agenda id → final LP for its holder. */
  agendaScores: Record<string, number>;
}

/** Statistics for a game, derived from its command history and final state. */
export function gameStats(state: GameState): GameStats {
  const players: PlayerStats[] = state.players.map((p) => ({
    player: p.index,
    turns: 0,
    rotations: { gate: 0, profession: 0, future: 0 },
    notches: 0,
    moves: { deploy: 0, advance: 0, returnTrack: 0, returnCard: 0 },
    passes: 0,
    actions: {},
    cardsTaken: 0,
    masteriesInvoked: 0,
    projectsCompleted: p.assets.projects.filter((x) => x.stage === 4).length,
    achievementsClaimed: Object.values(state.achievements.claims).filter((c) => c.includes(p.index)).length,
    finalTf: p.inventory.tf,
    workers: state.workers.filter((w) => w.owner === p.index).length,
  }));
  const cardsTaken: Record<string, number> = {};
  const projectsCompleted: Record<string, number> = {};
  const achievementClaims: Record<string, number> = {};
  const agendaScores: Record<string, number> = {};

  let lastTurn = -1;
  for (const h of state.history) {
    const ps = players[h.player]!;
    if (h.turn !== lastTurn) {
      ps.turns++;
      lastTurn = h.turn;
    }
    const c = h.command;
    switch (c.type) {
      case 'ROTATE':
        ps.rotations[c.mechanism]++;
        ps.notches += c.notches;
        break;
      case 'PASS_MOVEMENT':
        ps.passes++;
        break;
      case 'USE_MASTERY':
        ps.masteriesInvoked++;
        break;
      case 'DECIDE':
        if (c.cardId) {
          ps.cardsTaken++;
          cardsTaken[c.cardId] = (cardsTaken[c.cardId] ?? 0) + 1;
        }
        break;
      case 'MOVE_WORKER':
        if (c.to.zone === 'board') {
          const space = getSpace(c.to.spaceId);
          const action = SEGMENT_BY_ID.get(space.segmentId)!.actionId;
          ps.actions[action] = (ps.actions[action] ?? 0) + 1;
          if (space.timeline === 'past') ps.moves.deploy++;
          else ps.moves.advance++;
        } else if (c.to.zone === 'lab-return') ps.moves.returnTrack++;
        else ps.moves.returnCard++;
        break;
    }
  }
  // Deploys from the Lab vs. advances: a Past destination is always a deployment (RD-04).
  for (const p of state.players) {
    for (const x of p.assets.projects) if (x.stage === 4) projectsCompleted[x.id] = (projectsCompleted[x.id] ?? 0) + 1;
    for (const id of p.assets.agendas) agendaScores[id] = agendaScore(state, p.index, getAgenda(id));
  }
  for (const id of new Set([...state.achievements.revealed, ...Object.keys(state.achievements.claims)])) achievementClaims[id] = state.achievements.claims[id]?.length ?? 0;
  return { players, cardsTaken, projectsCompleted, achievementClaims, agendaScores };
}

export const cardName = (id: string) => getCard(id).name;
