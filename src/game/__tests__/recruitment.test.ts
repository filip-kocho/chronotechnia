import { describe, expect, it } from 'vitest';
import { recruitOffer } from '../engine/ActionEngine';
import { getLegalMoves } from '../engine/MovementEngine';
import { applyAll, applyCommand } from '../engine/TurnEngine';
import type { ActionChoice, Command, GameState } from '../types/game';
import type { Profession } from '../types/board';
import { createGame } from '../engine/GameEngine';
import { deserializeGame, serializeGame } from '../utils/serialization';
import { P, placeWorker, setupGame } from './helpers';

/**
 * RD-69: recruiting happens at M5 Scientific Council (instead of its Agenda draw). M5 (base δ) sits at δ at
 * step 0; P4 (base γ) sits at δ after one Gate CW notch, so a worker on P4.x advances to M5 after the free notch.
 */
function atCouncil(prof: Profession): GameState {
  const s = setupGame();
  placeWorker(s, `p0-${prof}-1`, 'P4.2');
  s.players[0]!.inventory.credits = 10;
  return applyAll(s, [{ type: 'ROTATE', mechanism: 'gate', direction: 'cw', notches: 1 }]);
}

const toM5 = (prof: Profession, space: string, choice?: ActionChoice): Command => ({
  type: 'MOVE_WORKER',
  workerId: `p0-${prof}-1`,
  to: { zone: 'board', spaceId: space },
  choice,
});

const recruit = (...professions: Profession[]): ActionChoice => ({ kind: 'recruit', professions });
const count = (s: GameState, owner: number) => s.workers.filter((w) => w.owner === owner).length;

describe('M5 Scientific Council — recruit instead of an Agenda (RD-69)', () => {
  it('is reachable by radial advance and previews its terms per specialization', () => {
    const s = atCouncil('explorer');
    const targets = getLegalMoves(s).map((m) => (m.to as { spaceId: string }).spaceId);
    expect(targets).toEqual(['M5.3']); // RD-70: the Explorer's (secondary) spot; the others are marked for other professions
    expect(recruitOffer(s, 0, 'neutral')).toMatchObject({ count: 1, cost: { credits: 5 } });
    expect(recruitOffer(s, 0, 'secondary')).toMatchObject({ count: 1, cost: { credits: 4 } });
    expect(recruitOffer(s, 0, 'preferred')).toMatchObject({ count: 1, cost: { credits: 3 } }); // RD-53: 3/4/5 Credits
  });

  it('secondary Architect space: pays 4 Credits for one worker (RD-70, RD-80)', () => {
    const s = applyAll(atCouncil('architect'), [toM5('architect', 'M5.4', recruit('scientist'))]);
    expect(P(s, 0).inventory.credits).toBe(10 - 4);
    expect(count(s, 0)).toBe(6);
    expect(s.workers.find((x) => x.id === 'p0-scientist-2')!.location).toEqual({ zone: 'lab-start' });
    expect(s.turn.pending).toBeNull(); // no Agenda when recruiting
  });

  it('preferred Scientist space recruits one worker for 3 Credits', () => {
    const s = applyAll(atCouncil('scientist'), [toM5('scientist', 'M5.1', recruit('architect'))]);
    expect(count(s, 0)).toBe(6);
    expect(s.workers.filter((w) => w.owner === 0 && w.profession === 'architect')).toHaveLength(2);
    expect(P(s, 0).inventory.credits).toBe(7);
    expect(applyCommand(atCouncil('scientist'), toM5('scientist', 'M5.1', recruit('architect', 'architect'))).ok).toBe(false);
  });

  it('secondary Explorer space recruits one worker for 4 Credits', () => {
    const s = applyAll(atCouncil('explorer'), [toM5('explorer', 'M5.3', recruit('engineer'))]);
    expect(P(s, 0).inventory.credits).toBe(6);
    expect(count(s, 0)).toBe(6);
  });

  it('no recruits (or no choice) = the Agenda draw instead; nobody recruited, nothing paid', () => {
    const a = applyAll(atCouncil('explorer'), [toM5('explorer', 'M5.3', recruit())]);
    const b = applyAll(atCouncil('explorer'), [toM5('explorer', 'M5.3')]);
    for (const s of [a, b]) {
      expect(count(s, 0)).toBe(5);
      expect(P(s, 0).inventory.credits).toBe(10);
      expect(s.turn.pending?.kind).toBe('keepAgenda');
    }
  });

  it('rejects too many recruits, unaffordable recruitment and choices of the wrong kind', () => {
    const s = atCouncil('explorer');
    expect(applyCommand(s, toM5('explorer', 'M5.3', recruit('engineer', 'scientist'))).ok).toBe(false);
    const poor = structuredClone(s);
    poor.players[0]!.inventory.credits = 3;
    expect(applyCommand(poor, toM5('explorer', 'M5.3', recruit('engineer'))).ok).toBe(false);
    expect(applyCommand(poor, toM5('explorer', 'M5.3', recruit())).ok).toBe(true);
    expect(applyCommand(s, toM5('explorer', 'M5.3', { kind: 'expedition', option: 'materials' })).ok).toBe(false);
  });

  it('enforces the 5-per-profession cap', () => {
    const s = atCouncil('scientist');
    for (let n = 2; n <= 5; n++) s.workers.push({ id: `p0-architect-${n}`, owner: 0, profession: 'architect', location: { zone: 'lab-start' } });
    expect(recruitOffer(s, 0, 'preferred').eligible).not.toContain('architect');
    expect(applyCommand(s, toM5('scientist', 'M5.1', recruit('architect'))).ok).toBe(false);
    const s4 = atCouncil('scientist');
    for (let n = 2; n <= 4; n++) s4.workers.push({ id: `p0-architect-${n}`, owner: 0, profession: 'architect', location: { zone: 'lab-start' } });
    expect(applyCommand(s4, toM5('scientist', 'M5.1', recruit('architect'))).ok).toBe(true);
  });

  it('enforces the 15-worker workforce cap', () => {
    const s = atCouncil('scientist');
    const profs: Profession[] = ['engineer', 'explorer', 'architect', 'chronomancer'];
    let i = 0;
    while (count(s, 0) < 14) {
      const p = profs[i++ % 4]!;
      s.workers.push({ id: `p0-${p}-x${i}`, owner: 0, profession: p, location: { zone: 'lab-start' } });
    }
    expect(recruitOffer(s, 0, 'preferred').count).toBe(1);
    const r = applyCommand(s, toM5('scientist', 'M5.1', recruit('explorer')));
    expect(r.ok && count(r.state, 0)).toBe(15);
  });

  it('recruitProfession="selected" limits recruits to the recruiter\'s selected profession', () => {
    const s = atCouncil('explorer');
    s.config.recruitProfession = 'selected'; // P0 selects explorer
    expect(recruitOffer(s, 0, 'neutral').eligible).toEqual(['explorer']);
    expect(applyCommand(s, toM5('explorer', 'M5.3', recruit('scientist'))).ok).toBe(false);
  });

  it('recruits are deployable on a later turn', () => {
    let s = applyAll(atCouncil('explorer'), [toM5('explorer', 'M5.3', recruit('explorer'))]);
    s = applyAll(s, [{ type: 'ROTATE', mechanism: 'gate', direction: 'cw', notches: 1 }, { type: 'PASS_MOVEMENT' }]);
    s = applyAll(s, [{ type: 'ROTATE', mechanism: 'gate', direction: 'cw', notches: 1 }]);
    expect(getLegalMoves(s).some((m) => m.workerId === 'p0-explorer-2')).toBe(true);
  });
});

describe('save compatibility', () => {
  it('fills rule settings missing from older saves with defaults', () => {
    const s = createGame({ seed: 1, players: [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }] });
    const old = JSON.parse(serializeGame(s));
    delete old.config.recruitment;
    delete old.config.maxWorkersTotal;
    const loaded = deserializeGame(JSON.stringify(old));
    expect(loaded.config.maxWorkersTotal).toBe(15);
    expect(loaded.config.recruitment.neutral.count).toBe(1);
  });
});

describe('P5 Lost Outpost basin (RD-72)', () => {
  // RD-69: one free Gate notch selects α and steps the Past ring, putting P5 (base δ) under α.
  const gate = (direction: 'cw' | 'ccw', notches: number): Command => ({ type: 'ROTATE', mechanism: 'gate', direction, notches });
  const atOutpost = (basin?: Partial<Record<'materials' | 'knowledge' | 'credits' | 'energy' | 'tf', number>>) => {
    const s0 = setupGame();
    s0.players[0]!.gateWheel.tiles = ['beta', 'gamma', 'delta', 'origin', 'alpha'];
    if (basin) s0.board.outpost = { materials: 0, knowledge: 0, credits: 0, energy: 0, tf: 0, ...basin };
    return applyAll(s0, [gate('cw', 1)]);
  };
  const to = (spaceId: string, choice?: ActionChoice): Command => ({ type: 'MOVE_WORKER', workerId: 'p0-explorer-1', to: { zone: 'board', spaceId }, choice });

  it('each Gate wheel rotation adds 1 resource of the Gate it stops on (α M, β K, γ C, δ E, ⊙ TF)', () => {
    const s = atOutpost(); // stops on α
    expect(s.board.outpost).toMatchObject({ materials: 1, knowledge: 0, credits: 0, energy: 0, tf: 0 });
    const s0 = setupGame();
    s0.players[0]!.gateWheel.tiles = ['beta', 'gamma', 'delta', 'alpha', 'origin'];
    expect(applyAll(s0, [gate('cw', 1)]).board.outpost.tf).toBe(1); // stops on ⊙ → a Fracture
    expect(applyAll(setupGame(), [gate('ccw', 1)]).board.outpost.credits).toBe(1); // sector 1 = γ
  });

  it('Lost Outpost takes everything in the basin; its Fractures become personal', () => {
    const s = atOutpost({ knowledge: 2, energy: 3, tf: 1 }); // + 1 Materials from this rotation
    const before = P(s, 0).inventory;
    const r = applyAll(s, [to('P5.3', { kind: 'recruit', professions: [] })]);
    const inv = P(r, 0).inventory;
    expect([inv.materials - before.materials, inv.knowledge - before.knowledge, inv.energy - before.energy, inv.tf - before.tf]).toEqual([1, 2, 3, 1]);
    expect(r.board.outpost).toEqual({ materials: 0, knowledge: 0, credits: 0, energy: 0, tf: 0 });
  });

  it('the middle neutral spot also gives a free worker of the player\'s choice', () => {
    const s = atOutpost();
    const workers = s.workers.filter((w) => w.owner === 0).length;
    const r = applyAll(s, [to('P5.3', { kind: 'recruit', professions: ['scientist'] })]);
    expect(r.workers.filter((w) => w.owner === 0)).toHaveLength(workers + 1);
    expect(P(r, 0).inventory.credits).toBe(P(s, 0).inventory.credits); // free
    expect(applyCommand(s, to('P5.3', { kind: 'recruit', professions: ['scientist', 'engineer'] })).ok).toBe(false); // one worker
  });

  it('RD-83: the last spot also takes the whole basin, and still gives its Artifact and Mastery', () => {
    const s = atOutpost({ energy: 4 });
    const r = applyAll(s, [to('P5.5')]);
    expect(r.board.outpost.energy).toBe(0);
    expect(P(r, 0).inventory.energy).toBeGreaterThanOrEqual(P(s, 0).inventory.energy + 4);
    expect(P(r, 0).assets.artifacts).toHaveLength(1);
    expect(P(r, 0).assets.masteries).toHaveLength(1);
  });
});

describe('RD-74 recruited workers join the return track', () => {
  it('a new worker takes the lowest free spot of its track and gives that spot\'s reward', async () => {
    const { recruitWorker } = await import('../engine/ActionEngine');
    const s = createGame({ seed: 'rt', players: [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }] });
    const knowledge = s.players[0]!.inventory.knowledge;
    const line = recruitWorker(s, 0, 'scientist'); // the starting Scientist stands on spot 1
    const w = s.workers.find((x) => x.id === 'p0-scientist-2')!;
    expect(w.location).toEqual({ zone: 'lab-return', spot: 1 });
    expect(s.players[0]!.inventory.knowledge).toBe(knowledge + 2);
    expect(line).toContain('Lab spot 2');
    s.players[0]!.inventory.tf = 3;
    recruitWorker(s, 0, 'chronomancer');
    expect(s.players[0]!.inventory.tf).toBe(1); // spot 2 removes 2 Fractures
    expect(s.workers.some((x) => x.location.zone === 'lab-start')).toBe(false);
  });
});
