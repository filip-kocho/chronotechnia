import { SPACES } from '../data/board';
import { describe, expect, it } from 'vitest';
import {
  selectedGate,
  selectedGateSector,
  selectedProfession,
  spaceGate,
} from '../engine/RotationEngine';
import { applyCommand, applyAll, validateRotation } from '../engine/TurnEngine';
import { emptyPile } from '../engine/ResourceEngine';
import { P, placeWorker, setupGame } from './helpers';

const rotate = (mechanism: 'gate' | 'profession' | 'future', direction: 'cw' | 'ccw', notches: number) =>
  ({ type: 'ROTATE', mechanism, direction, notches }) as const;

describe('Gate wheel → Past ring gearing', () => {
  it('one clockwise notch is free, turns only the acting wheel, and steps the Past ring 90° (RD-69: four Gates)', () => {
    const s = applyAll(setupGame(), [rotate('gate', 'cw', 1)]);
    expect(P(s, 0).gateWheel.rotation).toBe(1);
    expect(P(s, 1).gateWheel.rotation).toBe(0);
    expect(s.board.pastSteps).toBe(1);
    expect(s.board.presentSteps).toBe(0);
    expect(s.board.futureSteps).toBe(0);
    expect(selectedGateSector(P(s, 0))).toBe(4);
    expect(selectedGate(P(s, 0))).toBe('beta');
    expect(P(s, 0).inventory).toMatchObject({ energy: 2, knowledge: 2 });
    // P1 (base α) is now aligned with β.
    expect(spaceGate(s, 'P1.1')).toBe(1);
    expect(spaceGate(s, 'P5.1')).toBe(0);
  });

  it('additional clockwise notches cost 1 Energy each, deposited on the skipped sectors', () => {
    const s = applyAll(setupGame(), [rotate('gate', 'cw', 3)]);
    expect(P(s, 0).inventory.energy).toBe(0);
    const sectors = P(s, 0).gateWheel.sectors;
    // Pointer path (five sectors): 0 → 4 → 3 → 2. Notch 1 (leaving 0) free; notch 2 leaves 4; notch 3 leaves 3.
    expect(sectors[4]!.fresh.energy).toBe(1);
    expect(sectors[3]!.fresh.energy).toBe(1);
    expect(sectors[0]!.fresh.energy).toBe(0);
    expect(sectors[2]!.fresh.energy).toBe(0); // the landing sector never receives payment
    expect(s.board.pastSteps).toBe(3);
  });

  it('every counter-clockwise notch costs 1 Knowledge, including the first', () => {
    const s = applyAll(setupGame(), [rotate('gate', 'ccw', 2)]);
    expect(P(s, 0).inventory.knowledge).toBe(0);
    expect(P(s, 0).inventory.energy).toBe(2);
    const sectors = P(s, 0).gateWheel.sectors;
    // Pointer path: 0 → 1 → 2. Notch 1 leaves 0, notch 2 leaves 1.
    expect(sectors[0]!.fresh.knowledge).toBe(1);
    expect(sectors[1]!.fresh.knowledge).toBe(1);
    expect(s.board.pastSteps).toBe(-2);
    expect(selectedGateSector(P(s, 0))).toBe(2);
  });

  it('five-position wheel drives a four-position ring (selection and alignment drift, RD-69)', () => {
    let s = setupGame();
    s.players[0]!.inventory.energy = 10;
    // P0 turns 4, P1 turns 1 (its own wheel), P0 turns 1 more.
    s = applyAll(s, [rotate('gate', 'cw', 4), { type: 'PASS_MOVEMENT' }, rotate('gate', 'cw', 1), { type: 'PASS_MOVEMENT' }, rotate('gate', 'cw', 1)]);
    // P0's five notches = one full wheel revolution, but the Past ring advanced 6 steps ≡ 2 steps.
    expect(selectedGateSector(P(s, 0))).toBe(0);
    expect(s.board.pastSteps % 4).not.toBe(0);
  });
});

describe('Profession wheels → Present ring gearing', () => {
  it('rotating one Profession wheel turns every player\'s wheel and the Present ring', () => {
    const s = applyAll(setupGame(), [rotate('profession', 'ccw', 1)]);
    expect(s.board.professionRotation).toBe(-1);
    expect(s.board.presentSteps).toBe(-1);
    expect(s.board.pastSteps).toBe(0);
    // Shared index → sector 1 for both, but different arrangements give different professions.
    expect(selectedProfession(s, 0)).toBe('engineer');
    expect(selectedProfession(s, 1)).toBe('explorer');
    expect(spaceGate(s, 'M1.1')).toBe(3);
    expect(P(s, 0).inventory.credits).toBe(2); // first CCW notch free
  });

  it('extra counter-clockwise notches cost 1 Credit each onto the active player\'s own wheel', () => {
    const s = applyAll(setupGame(), [rotate('profession', 'ccw', 3)]);
    expect(P(s, 0).inventory.credits).toBe(0);
    // Path 0 → 1 → 2 → 3. Notches 2, 3 leave sectors 1, 2.
    expect(P(s, 0).professionWheel.sectors[1]!.fresh.credits).toBe(1);
    expect(P(s, 0).professionWheel.sectors[2]!.fresh.credits).toBe(1);
    expect(P(s, 1).professionWheel.sectors.every((x) => x.fresh.credits === 0)).toBe(true);
  });

  it('every clockwise notch costs 1 Knowledge', () => {
    const s = applyAll(setupGame(), [rotate('profession', 'cw', 2)]);
    expect(P(s, 0).inventory.knowledge).toBe(0);
    expect(P(s, 0).inventory.credits).toBe(2);
    expect(s.board.presentSteps).toBe(2);
  });
});

describe('Future ring', () => {
  it('cannot be rotated without a qualifying movement', () => {
    const r = applyCommand(setupGame(), rotate('future', 'cw', 1));
    expect(r.ok).toBe(false);
  });

  it('has no free notch: clockwise costs Materials, deposited in the portal', () => {
    const s0 = setupGame();
    placeWorker(s0, 'p0-engineer-1', 'M2.1'); // M2 at Gate β; after the Future notch F1.3 (Mechanical, Engineer, RD-97) is in β
    const s = applyAll(s0, [rotate('future', 'cw', 1)]);
    expect(P(s, 0).inventory.materials).toBe(1);
    expect(s.board.portal.fresh.materials).toBe(1);
    expect(s.board.futureSteps).toBe(1);
    expect(s.turn.mustQualify).toBe(true);
  });

  it('three clockwise notches cost three Materials; two CCW cost two Knowledge', () => {
    const s0 = setupGame();
    s0.players[0]!.inventory.materials = 3;
    placeWorker(s0, 'p0-engineer-1', 'F2.1'); // a returning worker qualifies
    const a = applyAll(s0, [rotate('future', 'cw', 3)]);
    expect(P(a, 0).inventory.materials).toBe(0);
    expect(a.board.portal.fresh.materials).toBe(3);
    const b = applyAll(s0, [rotate('future', 'ccw', 2)]);
    expect(P(b, 0).inventory.knowledge).toBe(0);
    expect(b.board.portal.fresh.knowledge).toBe(2);
  });

  it('forbids passing and non-qualifying moves after Future rotation', () => {
    const s0 = setupGame();
    placeWorker(s0, 'p0-engineer-1', 'F2.1');
    const s = applyAll(s0, [rotate('future', 'cw', 1)]);
    expect(applyCommand(s, { type: 'PASS_MOVEMENT' }).ok).toBe(false);
    const deploy = applyCommand(s, { type: 'MOVE_WORKER', workerId: 'p0-explorer-1', to: { zone: 'board', spaceId: 'P1.1' } });
    expect(deploy.ok).toBe(false);
    const ret = applyCommand(s, { type: 'MOVE_WORKER', workerId: 'p0-engineer-1', to: { zone: 'lab-return' } });
    expect(ret.ok).toBe(true);
  });

  it('is rejected when the rotation would leave no qualifying move', () => {
    const s0 = setupGame();
    // Present worker at Gate β (M2) — F1b target occupied by an opponent after 0 steps.
    placeWorker(s0, 'p0-engineer-1', 'M2.1');
    // Fill every Future space so nothing can advance (15 spaces since RD-59).
    SPACES.filter((sp) => sp.timeline === 'future').forEach((sp, i) =>
      s0.workers.push({ id: `p1-filler-${i}`, owner: 1, profession: 'explorer', location: { zone: 'board', timeline: 'future', spaceId: sp.id } }),
    );
    expect(validateRotation(s0, 'future', 'cw', 1).ok).toBe(false);
  });
});

describe('rotation constraints', () => {
  it('rejects zero notches, too many notches, unaffordable rotation, and a second rotation in one turn', () => {
    const s = setupGame();
    expect(applyCommand(s, rotate('gate', 'cw', 0)).ok).toBe(false);
    expect(applyCommand(s, rotate('gate', 'cw', 6)).ok).toBe(false);
    expect(applyCommand(s, rotate('gate', 'ccw', 3)).ok).toBe(false); // needs 3 K, has 2
    const once = applyAll(s, [rotate('gate', 'cw', 1)]);
    expect(applyCommand(once, rotate('profession', 'ccw', 1)).ok).toBe(false);
  });

  it('cost preview equals the cost actually paid', () => {
    const s = setupGame();
    const check = validateRotation(s, 'gate', 'cw', 3);
    expect(check.ok && check.plan.cost).toEqual({ ...emptyPile(), energy: 2 });
  });
});
