import { createGame } from '../engine/GameEngine';
import type { GateTile, Profession } from '../types/board';
import type { GameState, WorkerLocation } from '../types/game';
import { getSpace } from '../data/board';

/**
 * Two-player game with fixed wheel arrangements so tests don't depend on shuffle results.
 * P0 Gate wheel: sector 5 = beta (one free CW notch selects β).
 * P0 Profession wheel: sector 0 explorer. P1 Profession wheel: sector 0 chronomancer.
 */
export function setupGame(): GameState {
  // Mechanics tests run on the earlier prototype movement model and starting position (deploy-only
  // profession check, advance from any column, workers at the Lab entrance, 2 of each resource) so
  // they keep isolating costs, deposits, cards and scoring. The designer rulings RD-48 / RD-49 are
  // tested on the real defaults in rulings.test.ts.
  const s = createGame({
    seed: 1234,
    players: [
      { name: 'Ada', color: '#d9a441' },
      { name: 'Brahe', color: '#4fb3d9' },
    ],
    config: {
      professionRestriction: 'deployOnly',
      movementColumn: 'any',
      originGateDeployment: 'wild',
      startingWorkerSpot: 'labEntrance',
      passRule: 'afterRotation',
      passPersonalTf: 0,
      passContamination: true,
      // Card mechanics tests play cards directly; the RD-57 hand is tested in hand.test.ts.
      cardHand: false,
      // Optional actions as before RD-60 (mandatory actions are tested in spots.test.ts).
      mandatoryActions: false,
      // One wheel then a move, with a free natural notch, as before RD-76 (RD-76 is tested in freerotation.test.ts).
      freeRotation: false,
      freeNaturalNotches: 1,
      // No License / Contract options at M1 / M2 (RD-81 is tested in tokens.test.ts).
      typeTokens: false,
      startingResources: { materials: 2, knowledge: 2, credits: 2, energy: 2, tf: 0 },
    },
  });
  setTiles(s, 0, ['alpha', 'gamma', 'delta', 'origin', 'beta'], [
    'explorer', 'engineer', 'scientist', 'architect', 'chronomancer',
  ]);
  setTiles(s, 1, ['gamma', 'alpha', 'beta', 'delta', 'origin'], [
    'chronomancer', 'explorer', 'engineer', 'scientist', 'architect',
  ]);
  // Isolate mechanics tests from random public Achievements (tested separately in phase4.test.ts).
  s.achievements.revealed = [];
  return s;
}

export function setTiles(s: GameState, p: number, gate: GateTile[], prof: Profession[]): void {
  s.players[p]!.gateWheel.tiles = gate;
  s.players[p]!.professionWheel.tiles = prof;
}

export function placeWorker(s: GameState, workerId: string, spaceId: string): void {
  const w = s.workers.find((x) => x.id === workerId)!;
  const space = getSpace(spaceId);
  w.location = { zone: 'board', timeline: space.timeline, spaceId } satisfies WorkerLocation;
}

export const P = (s: GameState, i: number) => s.players[i]!;
