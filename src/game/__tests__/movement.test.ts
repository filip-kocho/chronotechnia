import { describe, expect, it } from 'vitest';
import { getSpace } from '../data/board';
import { getLegalMoves } from '../engine/MovementEngine';
import { spaceGate } from '../engine/RotationEngine';
import { applyAll, applyCommand } from '../engine/TurnEngine';
import type { Command } from '../types/game';
import { P, placeWorker, setupGame } from './helpers';

const gateCw1: Command = { type: 'ROTATE', mechanism: 'gate', direction: 'cw', notches: 1 };
const move = (workerId: string, spaceId?: string): Command => ({
  type: 'MOVE_WORKER',
  workerId,
  to: spaceId ? { zone: 'board', spaceId } : { zone: 'lab-return' },
});

describe('worker journey LAB → PAST → PRESENT → FUTURE → ORIGIN → LAB', () => {
  it('deploys only the selected profession, only into Past segments aligned with the selected Gate', () => {
    const s = applyAll(setupGame(), [gateCw1]); // selected β, profession explorer; P1/P2 now at β
    const moves = getLegalMoves(s);
    expect(new Set(moves.map((m) => m.workerId))).toEqual(new Set(['p0-explorer-1']));
    // RD-44: only spaces marked Explorer (P1.1 preferred, P2.2 secondary) or unmarked (P1.3).
    // P1.2 (Scientist) and P2.1 (Chronomancer) are closed to the Explorer.
    expect(moves.map((m) => (m.to as { spaceId: string }).spaceId).sort()).toEqual(['P1.1', 'P1.3', 'P2.2']);
    expect(moves.every((m) => m.kind === 'deploy')).toBe(true);
    expect(applyCommand(s, move('p0-explorer-1', 'P2.1')).ok).toBe(false);
  });

  it('with spotRestriction "any", marks only change rewards (old behaviour)', () => {
    const s0 = setupGame();
    s0.config.spotRestriction = 'any';
    const moves = getLegalMoves(applyAll(s0, [gateCw1]));
    expect(moves).toHaveLength(5);
  });

  it('rejects skipping a timeline (Lab → Present) and moving another profession', () => {
    const s = applyAll(setupGame(), [gateCw1]);
    expect(applyCommand(s, move('p0-explorer-1', 'M1.1')).ok).toBe(false);
    expect(applyCommand(s, move('p0-engineer-1', 'P1.1')).ok).toBe(false);
    expect(applyCommand(s, move('p0-explorer-1')).ok).toBe(false); // cannot return from Lab
  });

  it('advances radially Past → Present → Future within the current Gate region', () => {
    const s0 = setupGame();
    placeWorker(s0, 'p0-engineer-1', 'P4.3'); // P4 base γ
    placeWorker(s0, 'p0-chronomancer-1', 'M5.1'); // M5 base ε
    placeWorker(s0, 'p0-scientist-1', 'M5.2');
    const s = applyAll(s0, [gateCw1]); // Past ring +1: P4 now at δ
    const moves = getLegalMoves(s);
    const eng = moves.filter((m) => m.workerId === 'p0-engineer-1');
    expect(eng.every((m) => m.kind === 'advance-present')).toBe(true);
    // M5 (at δ) has only profession spots since RD-70 (Scientist, Chronomancer, Explorer, Chronomancer) → no place for the Engineer.
    expect(eng.map((m) => (m.to as { spaceId: string }).spaceId)).toEqual([]);
    for (const m of eng) expect(spaceGate(s, getSpace((m.to as { spaceId: string }).spaceId))).toBe(spaceGate(s, 'P4.3'));
    // RD-90 / RD-92: the δ quarter of the Future holds Biological (Explorer) and Structural (Architect), each with a neutral spot.
    const chr = moves.filter((m) => m.workerId === 'p0-chronomancer-1');
    expect(chr.map((m) => (m.to as { spaceId: string }).spaceId)).toEqual(['F4.2', 'F5.2']);
    expect(moves.filter((m) => m.workerId === 'p0-scientist-1').map((m) => (m.to as { spaceId: string }).spaceId)).toEqual(['F4.2', 'F5.2']);
  });

  it('enforces occupancy: occupied spaces are never offered and cannot be taken', () => {
    const s0 = setupGame();
    placeWorker(s0, 'p1-explorer-1', 'P1.1');
    const s = applyAll(s0, [gateCw1]);
    const targets = getLegalMoves(s).map((m) => (m.to as { spaceId: string }).spaceId);
    expect(targets).not.toContain('P1.1');
    expect(applyCommand(s, move('p0-explorer-1', 'P1.1')).ok).toBe(false);
  });

  it('workers stay attached to their spaces while rings rotate', () => {
    const s0 = applyAll(setupGame(), [gateCw1, move('p0-explorer-1', 'P2.2')]);
    const s = applyAll(s0, [{ type: 'DECIDE', cardId: s0.turn.pending!.options[0]! }]); // keep the revealed Mastery
    const before = spaceGate(s, 'P2.2');
    const after = applyAll(s, [{ type: 'ROTATE', mechanism: 'profession', direction: 'ccw', notches: 1 }]);
    expect(after.workers.find((w) => w.id === 'p0-explorer-1')!.location).toEqual({
      zone: 'board', timeline: 'past', spaceId: 'P2.2',
    });
    expect(spaceGate(after, 'P2.2')).toBe(before); // Past ring unaffected by Profession rotation
    const moved = applyAll(after, [{ type: 'PASS_MOVEMENT' }, gateCw1]);
    expect(spaceGate(moved, 'P2.2')).toBe((before + 1) % 5); // …and carried along by the Past ring
  });
});

describe('timeline actions and specialization', () => {
  it('Material Recovery pays 2/3/4 by neutral/secondary/preferred', () => {
    // Origin at sector 5 → one free CW notch selects ⊙ (wild deployment, RD-05).
    const s2 = setupGame();
    s2.players[0]!.gateWheel.tiles = ['alpha', 'beta', 'gamma', 'delta', 'origin'];
    s2.players[0]!.professionWheel.tiles = ['architect', 'engineer', 'scientist', 'explorer', 'chronomancer'];
    const pref = applyAll(s2, [gateCw1, move('p0-architect-1', 'P3.1')]);
    expect(P(pref, 0).inventory.materials).toBe(2 + 4);
    const neutral = applyAll(s2, [gateCw1, move('p0-architect-1', 'P3.3')]);
    expect(P(neutral, 0).inventory.materials).toBe(2 + 2);
  });

  it('M3 Research Grants: Explorer preferred 4 (RD-70), Chronomancer secondary 3 (RD-80), neutral 2', () => {
    for (const [prof, space, expected] of [
      ['explorer', 'M3.1', 4],
      ['chronomancer', 'M3.2', 3],
      ['architect', 'M3.3', 2],
    ] as const) {
      const s0 = setupGame();
      placeWorker(s0, `p0-${prof}-1`, 'P5.1'); // P5 base δ
      // Gate CW 1 moves the Past ring one step: P5 → α. Pre-turn the Present ring so M3 (base γ) sits at α.
      s0.board.presentSteps = 2;
      const s = applyAll(s0, [gateCw1]);
      const r = applyCommand(s, move(`p0-${prof}-1`, space));
      expect(r.ok, prof).toBe(true);
      if (r.ok) {
        expect(P(r.state, 0).inventory.credits - 2).toBe(expected);
        expect(P(r.state, 0).inventory.tf).toBe(0); // RD-52: Present neutral spots carry no Fracture
      }
    }
  });

});

describe('Origin and Lab return', () => {
  it('returns to the lowest free spot of the profession track and pays the spot bonus', () => {
    const s0 = setupGame();
    placeWorker(s0, 'p0-explorer-1', 'F2.1');
    const s = applyAll(s0, [gateCw1, move('p0-explorer-1')]);
    const w = s.workers.find((x) => x.id === 'p0-explorer-1')!;
    expect(w.location).toEqual({ zone: 'lab-return', spot: 0 });
    expect(P(s, 0).inventory.materials).toBe(2 + 1);
  });

  it('Chronomancer return removes TF, but never more than the player has (RD-11)', () => {
    const s0 = setupGame();
    placeWorker(s0, 'p0-chronomancer-1', 'F3.1');
    s0.players[0]!.inventory.tf = 0;
    const s = applyAll(s0, [gateCw1, move('p0-chronomancer-1')]);
    expect(P(s, 0).inventory.tf).toBe(0);
  });

  it('a redeployed worker frees its Lab return spot', () => {
    const s0 = setupGame();
    const w = s0.workers.find((x) => x.id === 'p0-explorer-1')!;
    w.location = { zone: 'lab-return', spot: 0 };
    const s = applyAll(s0, [gateCw1, move('p0-explorer-1', 'P2.2')]);
    expect(s.workers.filter((x) => x.location.zone === 'lab-return')).toHaveLength(0);
  });
});
