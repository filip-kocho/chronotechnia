import { describe, expect, it } from 'vitest';
import { SPACES, getSpace } from '../data/board';
import { getLegalMoves, sameTarget, type MoveOption } from '../engine/MovementEngine';
import { applyCommand } from '../engine/TurnEngine';
import type { ActionChoice, Command, GameState } from '../types/game';
import type { Profession } from '../types/board';
import { P, placeWorker, setupGame } from './helpers';

/**
 * RD-60: spot bonuses (resources, random Artifacts / Masteries, free workers, removed Fractures), mandatory
 * actions and the quick Origin spots of the Future.
 */
const ROTATIONS: Command[] = (['gate', 'profession'] as const).flatMap((mechanism) =>
  (['cw', 'ccw'] as const).flatMap((direction) => [1, 2, 3].map((notches) => ({ type: 'ROTATE' as const, mechanism, direction, notches }))),
);
const rich = { materials: 20, knowledge: 20, credits: 20, energy: 20, tf: 0 };

/** A game where some rotation lets one of P0's workers move onto `spaceId`; returns that state and move. */
function reach(spaceId: string, setup?: (s: GameState) => void): { state: GameState; move: MoveOption } {
  const target = getSpace(spaceId);
  const profs: Profession[] = target.preferred ? [target.preferred] : ['explorer', 'engineer', 'scientist', 'architect', 'chronomancer'];
  const below = target.timeline === 'past' ? [null] : SPACES.filter((s) => s.timeline === (target.timeline === 'present' ? 'past' : 'present'));
  for (const prof of profs) {
    for (const from of below) {
      const s0 = setupGame();
      s0.config.mandatoryActions = true;
      s0.players[0]!.inventory = { ...rich };
      if (from) placeWorker(s0, `p0-${prof}-1`, from.id);
      setup?.(s0);
      for (const rot of ROTATIONS) {
        const r = applyCommand(s0, rot);
        if (!r.ok) continue;
        const move = getLegalMoves(r.state).find((m) => m.workerId === `p0-${prof}-1` && sameTarget(m.to, { zone: 'board', spaceId }));
        if (move) return { state: r.state, move };
      }
    }
  }
  throw new Error(`cannot reach ${spaceId}`);
}
const go = (r: { state: GameState; move: MoveOption }, choice?: ActionChoice) =>
  applyCommand(r.state, { type: 'MOVE_WORKER', workerId: r.move.workerId, to: r.move.to, choice });

describe('RD-60 spot bonuses', () => {
  it('Lost Outpost: +1 TF spot gives a random Artifact; the last spot an Artifact and a Mastery', () => {
    const one = reach('P5.4');
    const top = one.state.supply.artifactDeck[0]!;
    const r1 = go(one); // RD-72: take the basin
    expect(r1.ok).toBe(true);
    if (r1.ok) expect(P(r1.state, 0).assets.artifacts).toContain(top);
    const two = reach('P5.5');
    const r2 = go(two); // RD-83: takes the basin too
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    expect(P(r2.state, 0).assets.artifacts).toHaveLength(1);
    expect(P(r2.state, 0).assets.masteries).toHaveLength(1);
    expect(P(r2.state, 0).inventory.tf).toBeGreaterThanOrEqual(2); // +2 TF (an Artifact may add more)
  });

  it('Anomaly: the Chronomancer spot removes 2 personal TF, the Explorer spot 1', () => {
    const r = go(reach('P2.1', (s) => { s.players[0]!.inventory.tf = 3; }));
    expect(r.ok && P(r.state, 0).inventory.tf).toBe(1);
    expect(getSpace('P2.2').bonus).toEqual({ removeTf: 1 });
  });

  it('Excavation neutral spot gives 1 Materials; Research Grants neutral spots give Energy (+TF)', () => {
    expect(getSpace('P1.3').bonus).toEqual({ materials: 1 });
    expect([getSpace('M3.3').bonus, getSpace('M3.4').bonus, getSpace('M3.4').tf]).toEqual([{ energy: 1 }, { energy: 1 }, 1]);
    expect([getSpace('M5.3').bonus, getSpace('M5.4').bonus, getSpace('M5.4').tf]).toEqual([undefined, undefined, 0]); // RD-70: no Council spot bonuses
    const at = reach('M3.4');
    const before = P(at.state, 0).inventory;
    const r = go(at);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const inv = P(r.state, 0).inventory;
    expect([inv.energy - before.energy, inv.credits - before.credits, inv.tf - before.tf]).toEqual([1, 1, 1]);
  });
});

describe('RD-60 mandatory actions', () => {
  it('RD-69 / RD-70: Scientific Council draws Agendas (3 primary / 2 secondary) or recruits instead (3 / 4 Credits)', () => {
    const agenda = go(reach('M5.3')); // secondary Explorer spot
    expect(agenda.ok).toBe(true);
    if (agenda.ok) expect(agenda.state.turn.pending).toMatchObject({ kind: 'keepAgenda', options: [expect.any(String), expect.any(String)] });
    const recruit = go(reach('M5.3'), { kind: 'recruit', professions: ['scientist'] });
    expect(recruit.ok).toBe(true);
    if (!recruit.ok) return;
    expect(P(recruit.state, 0).inventory.credits).toBe(rich.credits - 4);
    expect(recruit.state.workers.filter((w) => w.owner === 0)).toHaveLength(6);
    expect(recruit.state.turn.pending).toBeNull();
    const primary = go(reach('M5.2'), { kind: 'recruit', professions: ['scientist'] }); // primary Chronomancer spot
    expect(primary.ok && P(primary.state, 0).inventory.credits).toBe(rich.credits - 3);
  });

  it('a spot whose action cannot be carried out is not a legal destination', () => {
    // M1 needs a Technology to research or reserve: with an empty market and a full hand none is possible.
    const s0 = setupGame();
    s0.config.mandatoryActions = true;
    s0.config.cardHand = true;
    s0.supply.technologyMarket = [];
    s0.players[0]!.assets.hand = [];
    for (const rot of ROTATIONS) {
      const r = applyCommand(s0, rot);
      if (!r.ok) continue;
      const targets = getLegalMoves(r.state).map((m) => (m.to.zone === 'board' ? m.to.spaceId : ''));
      expect(targets.filter((t) => /^M1\./.test(t))).toEqual([]);
    }
  });
});

describe('RD-60 quick Origin spots', () => {
  it('the worker gets 1 TF and must return to the Lab in the same turn', () => {
    const r = reach('F2.2');
    const moved = go(r);
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    const s = moved.state;
    expect(s.currentPlayer).toBe(0);
    expect(s.turn.quickReturn).toBe(r.move.workerId);
    expect(P(s, 0).inventory.tf).toBe(1);
    const back = getLegalMoves(s);
    expect(back.length).toBeGreaterThan(0);
    expect(back.every((m) => m.workerId === r.move.workerId && m.kind === 'return')).toBe(true);
    expect(applyCommand(s, { type: 'PASS_MOVEMENT' }).ok).toBe(false);
    const done = applyCommand(s, { type: 'MOVE_WORKER', workerId: back[0]!.workerId, to: back[0]!.to });
    expect(done.ok).toBe(true);
    if (!done.ok) return;
    expect(done.state.currentPlayer).toBe(1);
    expect(done.state.workers.find((w) => w.id === r.move.workerId)!.location.zone).toMatch(/^lab/);
  });

  it('RD-98: the light purple spots take 1 TF and return at once; no Energy spot is left', () => {
    expect(SPACES.some((sp) => sp.timeline === 'future' && sp.bonus?.energy)).toBe(false);
    for (const id of ['F1.4', 'F2.2', 'F3.2']) expect(getSpace(id)).toMatchObject({ tf: 1, value: 0, quickReturn: true });
  });
});

describe('RD-61 Explorer spot between the wheels', () => {
  it('a returning Explorer installs from its own spot, which stays occupied until it is deployed again', async () => {
    const { cardSpotsFor, explorerSpotId, performCardOperation } = await import('../engine/LabCardEngine');
    const s = setupGame();
    s.players[0]!.inventory = { ...rich };
    const explorer = s.workers.find((w) => w.id === 'p0-explorer-1')!;
    const spots = cardSpotsFor(s, explorer);
    expect(spots.length).toBeGreaterThan(0);
    const pick = spots[0]!;
    performCardOperation(s, explorer, pick.cardId, pick.mode, pick.sector);
    expect(explorer.location).toEqual({ zone: 'lab-card', cardId: explorerSpotId(0) });
    // A second Explorer finds the spot taken.
    const second = { id: 'p0-explorer-2', owner: 0, profession: 'explorer' as const, location: { zone: 'lab-start' as const } };
    s.workers.push(second);
    expect(cardSpotsFor(s, second)).toEqual([]);
  });
});

describe('RD-73 Material Recovery / Ancient Archives basins', () => {
  it('every use adds 1 to the basin; the hand spot takes it all and gains nothing itself', () => {
    const used = go(reach('P3.3'));
    expect(used.ok).toBe(true);
    if (used.ok) expect(used.state.board.basins.P3).toBe(1);
    const at = reach('P4.5', (s) => { s.board.basins = { P3: 0, P4: 3 }; });
    const before = P(at.state, 0).inventory;
    const took = go(at);
    expect(took.ok).toBe(true);
    if (!took.ok) return;
    expect(P(took.state, 0).inventory.knowledge - before.knowledge).toBe(3);
    expect(P(took.state, 0).inventory.tf - before.tf).toBe(2);
    expect(took.state.board.basins.P4).toBe(0);
    expect(getSpace('P3.5')).toMatchObject({ takeBasin: true, value: 0, bonus: undefined });
  });
});
