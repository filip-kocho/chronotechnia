import { getMastery } from '../data/cards';
import { playBotTurn } from '../ai/Bot';
import { describe, expect, it } from 'vitest';
import { createGame } from '../engine/GameEngine';
import { computeMoves, getLegalMoves, occupiedSpaces, recalibrateOptions } from '../engine/MovementEngine';
import { RESOURCE_TYPES } from '../types/resources';
import { applyAll, applyCommand } from '../engine/TurnEngine';
import { finalScore } from '../engine/ScoringEngine';
import { selectedGateSector, selectedProfessionSector } from '../engine/RotationEngine';
import { decisionOptions } from '../engine/DecisionEngine';
import { deserializeGame, serializeGame } from '../utils/serialization';
import type { Command, GameState } from '../types/game';
import { P, placeWorker, setupGame } from './helpers';

const gate = (direction: 'cw' | 'ccw', notches: number): Command => ({ type: 'ROTATE', mechanism: 'gate', direction, notches });
const prof = (direction: 'cw' | 'ccw', notches: number): Command => ({ type: 'ROTATE', mechanism: 'profession', direction, notches });
const pass: Command = { type: 'PASS_MOVEMENT' };

describe('deposits and collection', () => {
  it('paid deposits are collected later when the player lands on that sector and moves', () => {
    // Five-sector Gate wheel (RD-69). T1 P0: Gate CW 3 (pointer 0→4→3→2) pays 1E onto sectors 4 and 3, then passes.
    // T2 P1 turns and passes. T3 P0: Gate CCW 1 (1K, leaves 2) lands on sector 3 (holding 1E, settled).
    const s0 = setupGame();
    s0.players[0]!.gateWheel.tiles = ['alpha', 'beta', 'gamma', 'origin', 'delta']; // sector 3 = ⊙ (wild)
    let s = applyAll(s0, [gate('cw', 3), pass, gate('cw', 1), pass, gate('ccw', 1)]);
    expect(P(s, 0).gateWheel.rotation).toBe(2);
    expect(P(s, 0).inventory.energy).toBe(0);
    expect(P(s, 0).gateWheel.sectors[2]!.fresh.knowledge).toBe(1); // just paid — not collectable
    s = applyAll(s, [{ type: 'MOVE_WORKER', workerId: 'p0-explorer-1', to: { zone: 'board', spaceId: 'P3.3' } }]);
    expect(P(s, 0).inventory.energy).toBe(1);
    expect(P(s, 0).gateWheel.sectors[3]!.settled.energy).toBe(0);
    expect(P(s, 0).gateWheel.sectors[4]!.settled.energy).toBe(1); // untouched
  });

  it('collects the selected Gate sector contents (settled) on a move', () => {
    // Same turn twice — with and without deposits — so the kept Mastery's own effect cancels out.
    const play = (deposit: boolean) => {
      const s0 = setupGame();
      if (deposit) s0.players[0]!.gateWheel.sectors[4]!.settled = { materials: 1, knowledge: 0, credits: 0, energy: 2, tf: 1 };
      const s = applyAll(s0, [gate('cw', 1), { type: 'MOVE_WORKER', workerId: 'p0-explorer-1', to: { zone: 'board', spaceId: 'P2.2' } }]);
      // P2 reveals a Temporal Mastery; collection happens once the decision is made.
      // Keep a Mastery that does not touch collected Fractures (absorbCollectedTf would hide the TF).
      const keep = s.turn.pending!.options.find((id) => getMastery(id).hook?.kind !== 'absorbCollectedTf')!;
      return applyAll(s, [{ type: 'DECIDE', cardId: keep }]);
    };
    const withDeposit = P(play(true), 0);
    const without = P(play(false), 0);
    expect(withDeposit.inventory.materials - without.inventory.materials).toBe(1);
    expect(withDeposit.inventory.energy - without.inventory.energy).toBe(2);
    expect(withDeposit.inventory.tf - without.inventory.tf).toBe(1);
    expect(withDeposit.gateWheel.sectors[4]!.settled.energy).toBe(0);
  });

  it('only the active player collects from their own Profession wheel', () => {
    const s0 = setupGame();
    s0.players[0]!.professionWheel.sectors[1]!.settled.credits = 3;
    s0.players[1]!.professionWheel.sectors[1]!.settled.credits = 5;
    placeWorker(s0, 'p0-engineer-1', 'F1.1'); // returning worker = a legal move regardless of profession
    const s = applyAll(s0, [prof('ccw', 1), { type: 'MOVE_WORKER', workerId: 'p0-engineer-1', to: { zone: 'lab-return' } }]);
    expect(P(s, 0).inventory.credits).toBe(2 + 3);
    expect(P(s, 1).inventory.credits).toBe(2);
    expect(P(s, 1).professionWheel.sectors[1]!.settled.credits).toBe(5);
  });

  it('no same-turn recovery: Future payment cannot be refunded by the same return', () => {
    const s0 = setupGame();
    placeWorker(s0, 'p0-explorer-1', 'F2.1');
    s0.board.portal.settled.knowledge = 2; // earlier deposits are collectable
    const s = applyAll(s0, [
      { type: 'ROTATE', mechanism: 'future', direction: 'cw', notches: 1 },
      { type: 'MOVE_WORKER', workerId: 'p0-explorer-1', to: { zone: 'lab-return' } },
    ]);
    // Paid 1 M, got back 0 M from portal (+1 M explorer return bonus), took the 2 old K.
    expect(P(s, 0).inventory.materials).toBe(2 - 1 + 1);
    expect(P(s, 0).inventory.knowledge).toBe(2 + 2);
    expect(s.board.portal.settled.materials).toBe(1); // settled at end of turn for others
  });
});

describe('Temporal Fractures', () => {
  it('pass contaminates selected Gate sector, selected Profession sector and the portal', () => {
    const s = applyAll(setupGame(), [gate('cw', 1), pass]);
    expect(P(s, 0).gateWheel.sectors[4]!.settled.tf).toBe(1);
    expect(P(s, 0).professionWheel.sectors[0]!.settled.tf).toBe(1);
    expect(s.board.portal.settled.tf).toBe(1);
    expect(P(s, 0).inventory.tf).toBe(0); // machine fractures, not personal
  });

  it('collecting a contaminated sector moves its TF into the personal supply', () => {
    // T1 P0 CW1 → sector 4, pass (TF on 4). T2 P1 turns, passes. T3 P0 CW1 → sector 3, pass. T4 P1 turns, passes.
    // T5 P0 CCW1 (1K) → back on sector 4 (β): deploy explorer and collect the machine Fracture.
    let s = applyAll(setupGame(), [gate('cw', 1), pass, gate('cw', 1), pass, gate('cw', 1), pass, gate('cw', 1), pass, gate('ccw', 1)]);
    expect(P(s, 0).gateWheel.sectors[4]!.settled.tf).toBe(1);
    const profTf = P(s, 0).professionWheel.sectors[selectedProfessionSector(s)]!.settled.tf;
    const m = getLegalMoves(s).find((x) => x.spaceTf === 0)!;
    s = applyAll(s, [{ type: 'MOVE_WORKER', workerId: m.workerId, to: m.to }]);
    // Collection follows the move — RD-95: both selected sectors (Gate and Profession).
    expect(P(s, 0).inventory.tf).toBe(1 + profTf);
    expect(P(s, 0).gateWheel.sectors[4]!.settled.tf).toBe(0);
    expect(P(s, 0).professionWheel.sectors[selectedProfessionSector(s)]!.settled.tf).toBe(0);
  });

  it('crowded neutral spots add personal TF: P3.4 +1, P3.5 +2, P3.3 none (RD-52)', () => {
    for (const [spaceId, tf] of [['P3.3', 0], ['P3.4', 1], ['P3.5', 2]] as const) {
      const s0 = setupGame();
      s0.board.pastSteps = -1; // after Gate CW 1 the Past ring is back at 0: P3 sits under β
      const s = applyAll(s0, [gate('cw', 1), { type: 'MOVE_WORKER', workerId: 'p0-explorer-1', to: { zone: 'board', spaceId } }]);
      expect(P(s, 0).inventory.tf, spaceId).toBe(tf);
    }
  });

  it('final score subtracts the configured TF penalty', () => {
    const s = setupGame();
    s.players[0]!.inventory.tf = 3;
    expect(finalScore(s, P(s, 0))).toBe(-3); // RD-55: 1 LP per Fracture
  });
});

describe('setup, determinism and persistence', () => {
  const opts = { seed: 'chrono', players: [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }] };

  it('same seed → identical setup; different seed → different wheels', () => {
    expect(createGame(opts)).toEqual(createGame(opts));
    const other = createGame({ ...opts, seed: 'other' });
    expect(other.players.map((p) => p.gateWheel.tiles)).not.toEqual(createGame(opts).players.map((p) => p.gateWheel.tiles));
  });

  it('wheels contain each tile exactly once; each player starts with one worker per profession', () => {
    const s = createGame({ ...opts, players: [...opts.players, { name: 'C', color: '#f00' }, { name: 'D', color: '#0f0' }] });
    for (const p of s.players) {
      expect(new Set(p.gateWheel.tiles).size).toBe(5); // RD-69: α β γ δ + Origin
      expect(new Set(p.professionWheel.tiles).size).toBe(5);
      expect(s.workers.filter((w) => w.owner === p.index)).toHaveLength(5);
    }
  });

  it('rejects player counts outside 2–4', () => {
    expect(() => createGame({ ...opts, players: [opts.players[0]!] })).toThrow();
  });

  it('save/load round-trips and play continues identically', () => {
    const s = applyAll(setupGame(), [gate('cw', 2), pass, prof('ccw', 2)]);
    const loaded = deserializeGame(serializeGame(s));
    expect(loaded).toEqual(s);
    expect(() => deserializeGame('{"schemaVersion":99}')).toThrow();
  });
});

describe('full multi-player sequences', () => {
  /** Simple deterministic bot: prefer returns, then deeper advances, else deploy, else pass. */
  function botTurn(s: GameState): GameState {
    const priority = { return: 0, 'advance-future': 1, 'advance-present': 2, deploy: 3 } as const;
    const candidates: Command[] = [
      { type: 'ROTATE', mechanism: 'future', direction: 'cw', notches: 1 },
      { type: 'ROTATE', mechanism: 'gate', direction: 'cw', notches: 1 },
      { type: 'ROTATE', mechanism: 'profession', direction: 'ccw', notches: 1 },
      { type: 'ROTATE', mechanism: 'gate', direction: 'ccw', notches: 1 },
      { type: 'ROTATE', mechanism: 'profession', direction: 'cw', notches: 1 },
      { type: 'ROTATE', mechanism: 'gate', direction: 'cw', notches: 2 },
      { type: 'ROTATE', mechanism: 'profession', direction: 'ccw', notches: 2 },
    ];
    const order = s.turnNumber % 2 ? [0, 1, 2, 3, 4, 5, 6] : [0, 2, 1, 4, 3, 6, 5];
    for (const i of order) {
      const r = applyCommand(s, candidates[i]!);
      if (!r.ok) continue;
      const moves = getLegalMoves(r.state).sort((a, b) => priority[a.kind] - priority[b.kind]);
      // Mandatory actions (RD-60) need a choice at M4 / P5: this scripted player skips those spots.
      let next = applyCommand(r.state, pass);
      for (const m of moves) {
        next = applyCommand(r.state, { type: 'MOVE_WORKER', workerId: m.workerId, to: m.to });
        if (next.ok) break;
      }
      // RD-60: a quick Origin spot sends the worker straight back to the Lab.
      if (next.ok && next.state.turn.quickReturn) {
        const back = getLegalMoves(next.state)[0]!;
        next = applyCommand(next.state, { type: 'MOVE_WORKER', workerId: back.workerId, to: back.to });
      }
      // RD-96: one decision may be followed by another (a bonus card waiting for a give-up choice).
      while (next.ok && next.state.turn.phase === 'decide') {
        const o = decisionOptions(next.state).find((x) => x.legal);
        const done = applyCommand(next.state, o ? { type: 'DECIDE', cardId: o.cardId, how: o.how, replace: o.replace?.[0] } : { type: 'DECIDE', cardId: null });
        if (!done.ok) throw new Error(done.error);
        next = done;
      }
      if (next.ok) return next.state;
    }
    // RD-63: no rotation leads to a move → Recalibrate if possible, else pass.
    const rc = recalibrateOptions(s)[0];
    if (rc) {
      const r = applyCommand(s, { type: 'RECALIBRATE', workerId: rc.workerId, via: rc.via });
      if (r.ok) return r.state;
    }
    const passed = applyCommand(s, pass);
    // RD-63: a pass is refused while some rotation the script did not try still leads to a move.
    if (!passed.ok) return playBotTurn(s);
    return passed.state;
  }

  function invariants(s: GameState) {
    const onBoard = s.workers.filter((w) => w.location.zone === 'board');
    expect(occupiedSpaces(s).size).toBe(onBoard.length); // never two workers on one space
    for (const p of s.players) {
      for (const k of RESOURCE_TYPES) expect(p.inventory[k]).toBeGreaterThanOrEqual(0);
      expect(p.inventory.tf).toBeGreaterThanOrEqual(0);
    }
    const futureMoves = computeMoves(s, s.currentPlayer);
    expect(Array.isArray(futureMoves)).toBe(true);
  }

  for (const players of [2, 3, 4]) {
    it(`${players} players complete 120 legal turns under the default rules; workers deploy onto the board`, () => {
      let s = createGame({
        seed: 77 + players,
        players: Array.from({ length: players }, (_, i) => ({ name: `P${i}`, color: '#888' })),
        config: { trTarget: 999, freeRotation: false, freeNaturalNotches: 1 }, // RD-51 mechanics soak test (RD-76 has its own); never reach the endgame
      });
      for (let t = 0; t < 120; t++) {
        s = botTurn(s);
        invariants(s);
      }
      expect(s.turnNumber).toBe(121);
      // RD-51: every pass is a turn without rotation and gives the passer a Fracture.
      const rotatedTurns = new Set(s.history.filter((h) => h.command.type === 'ROTATE').map((h) => h.turn));
      expect(s.history.filter((h) => h.command.type === 'PASS_MOVEMENT').every((h) => !rotatedTurns.has(h.turn))).toBe(true);
      expect(s.log.filter((e) => e.kind === 'pass').every((e) => e.text.includes('+1 TF'))).toBe(true);
      // Under RD-48/RD-50 a return needs Origin and the right profession at once — this scripted bot
      // does not plan for that, so only deployment is asserted here (returns: rulings.test.ts).
      expect(s.log.some((e) => e.kind === 'move' && / → P\d\.\d/.test(e.text))).toBe(true);
      expect(s.workers.some((w) => w.location.zone === 'board' && w.location.timeline === 'present')
        || s.log.some((e) => /→ M\d\.\d/.test(e.text))).toBe(true);
    });
  }
});

/** RD-95 (designer ruling 2026-12-05): a move collects both selected sectors, turned or not. */
describe('RD-95 collecting both selected wheel sectors', () => {
  it('a move collects the selected Profession sector too, though only the Gate wheel turned', () => {
    const s0 = applyAll(setupGame(), [gate('cw', 1)]);
    const p = P(s0, 0);
    const gs = selectedGateSector(p);
    const prof = selectedProfessionSector(s0);
    p.gateWheel.sectors[gs]!.settled.materials = 2;
    p.professionWheel.sectors[prof]!.settled.knowledge = 3;
    const m = getLegalMoves(s0).find((x) => x.spaceTf === 0)!;
    let r = applyCommand(s0, { type: 'MOVE_WORKER', workerId: m.workerId, to: m.to });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    if (r.state.turn.pending) {
      // The move paused for a card decision: collection follows it.
      const o = decisionOptions(r.state).find((x) => x.legal)!;
      r = applyCommand(r.state, { type: 'DECIDE', cardId: o.cardId, how: o.how, replace: o.replace?.[0] });
      expect(r.ok).toBe(true);
      if (!r.ok) return;
    }
    const log = r.state.log.map((l) => l.text).join(' | ');
    expect(log).toMatch(/from selected Gate sector/);
    expect(log).toMatch(/from selected Profession sector/);
    expect(P(r.state, 0).gateWheel.sectors[gs]!.settled.materials).toBe(0);
    expect(P(r.state, 0).professionWheel.sectors[prof]!.settled.knowledge).toBe(0);
  });
});
