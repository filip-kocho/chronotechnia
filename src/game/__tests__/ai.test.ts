import { PROJECTS } from '../data/cards';
import { describe, expect, it } from 'vitest';
import { BASIC_WEIGHTS, DEFAULT_WEIGHTS, chooseTurn, decideGreedy, evaluate, exchangesFor, playBotTurn, tokenChoices, handReach } from '../ai/Bot';
import { decisionOptions } from '../engine/DecisionEngine';
import { ARTIFACTS, TECHNOLOGIES, getTechnology } from '../data/cards';

/** One Artifact of each of these types. */
const ARTIFACT_IDS_FOR = (types: readonly string[]) => types.map((t) => ARTIFACTS.find((a) => a.type === t)!.id);
import { simulateGame, summarize } from '../ai/Simulation';
import { createGame } from '../engine/GameEngine';
import { gameStats } from '../engine/StatsEngine';
import { applyAll } from '../engine/TurnEngine';
import { planRotation } from '../engine/RotationEngine';
import { cloneState } from '../utils/clone';
import { setupGame } from './helpers';

const two = [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }];

describe('AI bot', () => {
  it('always produces a complete, legal turn', () => {
    let s = createGame({ seed: 'bot', players: two, config: { trTarget: 999 } });
    for (let t = 0; t < 30; t++) {
      const before = s.turnNumber;
      s = playBotTurn(s);
      expect(s.turnNumber).toBe(before + 1);
      expect(s.turn.phase).toBe('rotate');
    }
  });

  it('is deterministic for the same position', () => {
    const s = createGame({ seed: 'bot-det', players: two });
    expect(chooseTurn(s)).toEqual(chooseTurn(s));
  });

  it('evaluation rewards owning things and penalises Fractures', () => {
    const s = setupGame();
    const base = evaluate(s, 0);
    s.players[0]!.inventory.tf = 3;
    expect(evaluate(s, 0)).toBeLessThan(base);
  });
});

describe('simulation and statistics', () => {
  it('a simulated game ends (round limit) and is summarised', () => {
    const r = simulateGame('sim-test', 2, { roundLimit: 6 });
    expect(r.endReason).toBe('roundLimit');
    expect(r.turns).toBe(12);
    expect(r.standings).toHaveLength(2);
    const s = summarize([r], 2);
    expect(s.games).toBe(1);
    expect(s.seatWinRate).toHaveLength(2);
    expect(s.endReasons.roundLimit).toBe(1);
  });

  it('a timed-out game still gets standings', () => {
    const r = simulateGame('sim-timeout', 2, { trTarget: 999 }, 4);
    expect(r.endReason).toBe('timeout');
    expect(r.standings).toHaveLength(2);
  });

  it('gameStats counts turns, rotations, moves and passes from the history', () => {
    const s = applyAll(createGame({ seed: 'stats', players: two, config: { passRule: 'afterRotation', freeRotation: false, freeNaturalNotches: 1 } }), [
      { type: 'ROTATE', mechanism: 'gate', direction: 'cw', notches: 1 },
      { type: 'PASS_MOVEMENT' },
      { type: 'ROTATE', mechanism: 'profession', direction: 'ccw', notches: 2 },
      { type: 'PASS_MOVEMENT' },
    ]);
    const st = gameStats(s);
    expect(st.players[0]).toMatchObject({ turns: 1, passes: 1, notches: 1, rotations: { gate: 1, profession: 0, future: 0 } });
    expect(st.players[1]).toMatchObject({ turns: 1, passes: 1, notches: 2, rotations: { profession: 1 } });
  });
});

describe('performance and balance options', () => {
  it('cloneState deep-copies the mutable state but shares immutable log entries', () => {
    const s = applyAll(setupGame(), [{ type: 'ROTATE', mechanism: 'gate', direction: 'cw', notches: 1 }]);
    const c = cloneState(s);
    expect(c).toEqual(s);
    c.players[0]!.inventory.materials = 99;
    c.log.push({ turn: 9, player: 0, kind: 'system', text: 'x' });
    expect(s.players[0]!.inventory.materials).not.toBe(99);
    expect(s.log).toHaveLength(c.log.length - 1);
    expect(c.log[0]).toBe(s.log[0]);
  });

  it('marketRotation replaces the oldest market card at the end of each round', () => {
    const s0 = createGame({ seed: 'rot', players: two, config: { marketRotation: true, marketRefill: 'immediate', passRule: 'afterRotation', freeRotation: false, freeNaturalNotches: 1 } });
    const oldest = s0.supply.technologyMarket[0]!;
    const s = applyAll(s0, [
      { type: 'ROTATE', mechanism: 'gate', direction: 'cw', notches: 1 },
      { type: 'PASS_MOVEMENT' },
      { type: 'ROTATE', mechanism: 'gate', direction: 'cw', notches: 1 },
      { type: 'PASS_MOVEMENT' },
    ]);
    expect(s.supply.technologyMarket).not.toContain(oldest);
    expect(s.supply.technologyMarket).toHaveLength(3); // players + 1 (RD-55)
    expect(s.supply.technologyDeck[s.supply.technologyDeck.length - 1]).toBe(oldest);
    const off = applyAll(createGame({ seed: 'rot', players: two, config: { passRule: 'afterRotation', marketRefill: 'immediate', freeRotation: false, freeNaturalNotches: 1 } }), [
      { type: 'ROTATE', mechanism: 'gate', direction: 'cw', notches: 1 },
      { type: 'PASS_MOVEMENT' },
      { type: 'ROTATE', mechanism: 'gate', direction: 'cw', notches: 1 },
      { type: 'PASS_MOVEMENT' },
    ]);
    expect(off.supply.technologyMarket[0]).toBe(oldest);
  });

  it('UR-39 levers: free natural notches and pass income (defaults keep the rules)', () => {
    const base = createGame({ seed: 'lever', players: two, config: { freeRotation: false, freeNaturalNotches: 1 } });
    expect(planRotation(base, 'gate', 'cw', 3).cost.energy).toBe(2);
    const cheap = createGame({ seed: 'lever', players: two, config: { freeRotation: false, freeNaturalNotches: 2 } });
    expect(planRotation(cheap, 'gate', 'cw', 3).cost.energy).toBe(1);
    const income = createGame({ seed: 'lever', players: two, config: { passIncome: { credits: 1, energy: 1 } as never, recalibrate: false, freeRotation: false, freeNaturalNotches: 1 } }); // free pass (pre-RD-63)
    const after = applyAll(income, [{ type: 'PASS_MOVEMENT' }]);
    expect(after.players[0]!.inventory).toMatchObject({ credits: 2, energy: 2, tf: 1 });
  });
});

describe('RD-85 bot token choices', () => {
  const move = (spaceId: string) => ({ workerId: 'x', to: { zone: 'board' as const, spaceId } }) as unknown as Parameters<typeof tokenChoices>[1];

  it('tries an Examination of a type a Technology on offer needs, when it can pay', () => {
    const s = createGame({ seed: 'bot-tok', players: two });
    const p = s.players[s.currentPlayer]!;
    p.assets.artifacts = [];
    p.inventory.credits = 10;
    const needed = new Set(s.supply.technologyMarket.flatMap((id) => getTechnology(id).requires as string[]));
    const ch = tokenChoices(s, move('P4.1'));
    expect(ch.length).toBeGreaterThan(0);
    expect(ch.every((c) => c.kind === 'examine' && needed.has(c.type))).toBe(true);
    p.inventory.credits = 0;
    expect(tokenChoices(s, move('P4.1'))).toEqual([]); // cannot pay
    expect(tokenChoices(s, move('P4.5'))).toEqual([]); // the hand spot takes the basin
  });

  it('tries an Acquisition of a hand card whose required types it wants as tokens', () => {
    const s = createGame({ seed: 'bot-tok', players: two });
    const p = s.players[s.currentPlayer]!;
    const tech = s.supply.technologyMarket[0]!; // its Artifact types are wanted (Technology on offer)
    p.assets.hand = [{ id: tech, discount: 0 }];
    p.assets.artifacts = [];
    const ch = tokenChoices(s, move('P3.1'));
    expect(ch).toContainEqual({ kind: 'acquire', cardId: tech, from: 'hand' });
  });
});

describe('smart bots (designer request 2026-12-04)', () => {
  it('exchanges only surplus to afford a cost', () => {
    const s = createGame({ seed: 'smart', players: two });
    s.players[s.currentPlayer]!.inventory = { materials: 5, knowledge: 1, credits: 0, energy: 0, tf: 0 };
    expect(exchangesFor(s, { credits: 2 })).toEqual([
      { type: 'EXCHANGE', give: 'materials', get: 'credits' },
      { type: 'EXCHANGE', give: 'materials', get: 'credits' },
    ]);
    expect(exchangesFor(s, { credits: 3 })).toBeNull(); // only 5 Materials: two exchanges
    expect(exchangesFor(s, { energy: 1 })).toBeNull(); // Energy cannot be exchanged for
    s.players[s.currentPlayer]!.inventory = { materials: 0, knowledge: 0, credits: 3, energy: 0, tf: 0 };
    expect(exchangesFor(s, { knowledge: 2, credits: 1 })).toHaveLength(2);
  });

  it('a second Technology of an owned type is worth much less than a new type', () => {
    const s = createGame({ seed: 'smart', players: two });
    const p = s.players[0]!;
    const [a, b] = TECHNOLOGIES.filter((t) => t.type === TECHNOLOGIES[0]!.type);
    const other = TECHNOLOGIES.find((t) => t.type !== TECHNOLOGIES[0]!.type)!;
    p.assets.technologies = [a!.id];
    const dup = cloneState(s); dup.players[0]!.assets.technologies.push(b!.id);
    const fresh = cloneState(s); fresh.players[0]!.assets.technologies.push(other.id);
    const base = evaluate(s, 0, BASIC_WEIGHTS);
    expect(evaluate(fresh, 0, BASIC_WEIGHTS) - base).toBeGreaterThan(2 * (evaluate(dup, 0, BASIC_WEIGHTS) - base));
  });

  it('pays for a card decision with exchanges when it cannot afford it outright', () => {
    let s = createGame({ seed: 'smart-buy', players: two });
    s = cloneState(s);
    s.turn.phase = 'decide';
    s.config.cardHand = false; // no reserving: build or take nothing
    const tech = s.supply.technologyMarket.find((id) => getTechnology(id).requires.length === 0) ?? s.supply.technologyMarket[0]!;
    const p = s.players[s.currentPlayer]!;
    p.assets.artifacts = ARTIFACT_IDS_FOR(getTechnology(tech).requires);
    s.turn.pending = { kind: 'researchTechnology', source: 'M1', options: [tech], fromDeck: false, discount: 0, optional: false }; // must take a card
    const cost = decisionOptions(s).find((o) => o.cardId === tech && o.how === 'build')!.cost;
    p.inventory = { ...cost };
    p.inventory.knowledge = Math.max(0, (cost.knowledge ?? 0) - 1); // one short …
    p.inventory.credits = (cost.credits ?? 0) + 1; // … and one spare Credit
    const cmds = decideGreedy(s, s.currentPlayer, DEFAULT_WEIGHTS)!.commands;
    expect(cmds[0]).toEqual({ type: 'EXCHANGE', give: 'credits', get: 'knowledge' });
    expect(cmds.at(-1)).toMatchObject({ type: 'DECIDE', cardId: tech, how: 'build' });
  });
});

/** Designer report 2026-12-06: bots sat on a hand of 3 Projects and stopped taking other cards. */
describe('bot hand management', () => {
  it('each further Project in hand is worth less, so the hand keeps room for other cards', () => {
    const s = createGame({ seed: 'hand', players: [{ name: 'A', color: '#fff', bot: true }, { name: 'B', color: '#000', bot: true }] });
    const projs = PROJECTS.slice(0, 3);
    const val = (n: number) => {
      const g = structuredClone(s);
      g.players[0]!.assets.hand = projs.slice(0, n).map((x) => ({ id: x.id, discount: 0 }));
      return evaluate(g, 0, DEFAULT_WEIGHTS);
    };
    expect(val(3) - val(2)).toBeLessThan(val(1) - val(0));
  });
  it('a hand card of a type already in play is far from playable', () => {
    const s = createGame({ seed: 'hand', players: [{ name: 'A', color: '#fff', bot: true }, { name: 'B', color: '#000', bot: true }] });
    const [a, b] = PROJECTS.filter((x) => x.type === PROJECTS[0]!.type);
    const p = s.players[0]!;
    p.assets.projects = [{ id: a!.id, stage: 2 }];
    expect(handReach(s, p, b!.id)).toBeLessThan(0.2);
  });
});
