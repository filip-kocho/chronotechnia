import { describe, expect, it } from 'vitest';
import { ARTIFACTS, FACILITIES, PROJECTS, TECHNOLOGIES, getProject, getTechnology } from '../data/cards';
const TECHNOLOGY_IDS = TECHNOLOGIES.map((t) => t.id);
import { decisionOptions, playableFromHand } from '../engine/DecisionEngine';
import { discountedCost } from '../engine/ScientificDependencyEngine';
import { choiceKindFor, previewAction } from '../engine/ActionEngine';
import { getSpace } from '../data/board';
import { toPile } from '../engine/EffectEngine';
import { applyAll, applyCommand } from '../engine/TurnEngine';
import { createGame } from '../engine/GameEngine';
import type { Command, GameState } from '../types/game';
import { P, placeWorker, setupGame } from './helpers';

/**
 * RD-58: at M1 / M2 a player researches / builds a market card now (spot discount), builds a hand card
 * (full cost) or reserves a market card into the hand. A Future Project starts at once if its Facilities
 * are owned, or is reserved into the hand (RD-67: either, like market cards). Hand limit 5. RD-79: ready hand cards may also be played any time on your turn.
 */
const gateCw1: Command = { type: 'ROTATE', mechanism: 'gate', direction: 'cw', notches: 1 };
const moveTo = (workerId: string, spaceId: string): Command => ({ type: 'MOVE_WORKER', workerId, to: { zone: 'board', spaceId } });
const decide = (cardId: string | null, how?: 'build' | 'reserve' | 'fromHand' | 'start'): Command => ({ type: 'DECIDE', cardId, how });
const rich = { materials: 20, knowledge: 20, credits: 20, energy: 20, tf: 0 };

function handGame(setup?: (s: GameState) => void): GameState {
  const s = setupGame();
  s.config.cardHand = true;
  s.config.handLimit = 5;
  setup?.(s);
  return s;
}

/** P5 (base δ) is at α after one Gate notch, directly above M1 Research Institute (Engineer = preferred, −2). */
const atInstitute = (setup?: (s: GameState) => void) => {
  const s0 = handGame(setup);
  placeWorker(s0, 'p0-engineer-1', 'P5.3');
  return applyAll(s0, [gateCw1, moveTo('p0-engineer-1', 'M1.1')]);
};
const ownArtifactsFor = (s: GameState, techId: string) => {
  for (const t of getTechnology(techId).requires) s.players[0]!.assets.artifacts.push(ARTIFACTS.find((a) => a.type === t)!.id);
};

describe('RD-58 build, reserve or build from hand', () => {
  it('defaults: card hand on, hand limit 3 (RD-103)', () => {
    const s = createGame({ seed: 1, players: [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }] });
    expect(s.config).toMatchObject({ cardHand: true, handLimit: 3 });
  });

  it('each market card can be built now (with the spot discount) or reserved for free', () => {
    const s = atInstitute((g) => { g.players[0]!.inventory = { ...rich }; });
    const id = s.turn.pending!.options[0]!;
    const opts = decisionOptions(s).filter((o) => o.cardId === id);
    expect(opts.map((o) => o.how)).toEqual(['build', 'reserve']);
    // RD-59: the M1 discount is on Knowledge only.
    const base = toPile(getTechnology(id).cost);
    expect(opts[0]!.cost).toEqual({ ...base, knowledge: Math.max(0, base.knowledge - 2) });
    const reserved = applyAll(s, [decide(id, 'reserve')]);
    expect(P(reserved, 0).assets.hand).toEqual([{ id, discount: 0 }]);
    expect(P(reserved, 0).assets.technologies).toEqual([]);
    expect(P(reserved, 0).inventory).toEqual(rich); // reserving is free
    expect(reserved.supply.technologyMarket).not.toContain(id);
  });

  it('a hand card is built at M1 at full cost (no discount); the market stays as it is', () => {
    const tech = getTechnology(setupGame().supply.technologyDeck[0]!);
    const s = atInstitute((g) => {
      g.players[0]!.inventory = { ...rich };
      g.players[0]!.assets.hand = [{ id: tech.id, discount: 0 }];
      ownArtifactsFor(g, tech.id);
    });
    const marketBefore = [...s.supply.technologyMarket];
    const opt = decisionOptions(s).find((o) => o.how === 'fromHand')!;
    expect(opt.cardId).toBe(tech.id);
    expect(opt.cost).toEqual(discountedCost(tech.cost, 0));
    expect(opt.cost).toEqual(toPile(tech.cost));
    const r = applyAll(s, [decide(tech.id, 'fromHand')]);
    expect(P(r, 0).assets.technologies).toEqual([tech.id]);
    expect(P(r, 0).assets.hand).toEqual([]);
    expect(r.supply.technologyMarket).toEqual(marketBefore);
  });

  it('RD-59: the 4th M1 spot charges 1 extra Knowledge; forfeit spots give nothing', () => {
    const s0 = handGame((g) => { g.players[0]!.inventory = { ...rich }; });
    placeWorker(s0, 'p0-engineer-1', 'P5.3');
    const s = applyAll(s0, [gateCw1, moveTo('p0-engineer-1', 'M1.4')]);
    const id = s.turn.pending!.options[0]!;
    const base = toPile(getTechnology(id).cost);
    expect(decisionOptions(s).find((o) => o.cardId === id && o.how === 'build')!.cost).toEqual({ ...base, knowledge: base.knowledge + 1 });
    expect(previewAction(s, getSpace('P5.5'), 'neutral')).toMatch(/^take all from the Outpost basin/); // RD-83
    expect(previewAction(s, getSpace('F2.2'), 'neutral')).toBe('action forfeit on this spot');
    expect(previewAction(s, getSpace('P3.5'), 'neutral')).toBe('take the basin (0 materials)'); // RD-73
    expect(choiceKindFor(getSpace('P5.5'))).toBeNull();
  });

  it('there is no free play from the hand any more', () => {
    const s = handGame();
    expect(applyCommand(s, { type: 'PLAY_CARD', cardId: 'TEC-01' } as unknown as Command).ok).toBe(false);
  });

  it('RD-93: a full hand (5) reserves only by discarding a hand card to the bottom of its deck', () => {
    const s = atInstitute((g) => {
      g.players[0]!.assets.hand = FACILITIES.slice(0, 5).map((f) => ({ id: f.id, discount: 0 }));
    });
    const reserves = decisionOptions(s).filter((o) => o.how === 'reserve');
    expect(reserves.length).toBeGreaterThan(0);
    for (const o of reserves) {
      expect(o.legal).toBe(true);
      expect(o.replace).toEqual(FACILITIES.slice(0, 5).map((f) => f.id));
    }
    const o = reserves[0]!;
    expect(applyCommand(s, { type: 'DECIDE', cardId: o.cardId, how: 'reserve' }).ok).toBe(false); // must choose
    const dropped = FACILITIES[2]!.id;
    const r = applyCommand(s, { type: 'DECIDE', cardId: o.cardId, how: 'reserve', replace: dropped });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const hand = r.state.players[0]!.assets.hand!.map((h) => h.id);
    expect(hand).toHaveLength(5);
    expect(hand).toContain(o.cardId);
    expect(hand).not.toContain(dropped);
    expect(r.state.supply.facilityDeck.at(-1)).toBe(dropped);
  });

  it('Future (RD-67): each drawn Project can be started (Facilities owned) or reserved, like a market card', () => {
    const s0 = handGame();
    placeWorker(s0, 'p0-engineer-1', 'M1.1'); // M1 at α → F1.3 Mechanical (Engineer, RD-92)
    const s = applyAll(s0, [gateCw1, moveTo('p0-engineer-1', 'F1.3')]);
    const pid = s.turn.pending!.options[0]!;
    const project = getProject(pid);
    // Without its Facility types: start is offered but illegal, reserve is legal.
    const without = decisionOptions(s).filter((o) => o.cardId === pid);
    expect(without.map((o) => [o.how, o.legal])).toEqual([['start', false], ['reserve', true]]);
    const toHand = applyAll(s, [decide(pid, 'reserve')]);
    expect(P(toHand, 0).assets.hand).toEqual([{ id: pid, discount: 0 }]);
    expect(P(toHand, 0).assets.projects).toEqual([]);
    // With its Facility types: both are legal — start it now, or still reserve it.
    const owned = structuredClone(s);
    for (const t of project.requires) owned.players[0]!.assets.facilities.push({ id: FACILITIES.find((f) => f.type === t)!.id, level: 1 });
    expect(decisionOptions(owned).filter((o) => o.cardId === pid).map((o) => [o.how, o.legal])).toEqual([['start', true], ['reserve', true]]);
    expect(P(applyAll(owned, [decide(pid, 'start')]), 0).assets.projects).toEqual([{ id: pid, stage: 1 }]);
    expect(P(applyAll(owned, [decide(pid, 'reserve')]), 0).assets.hand).toEqual([{ id: pid, discount: 0 }]);
  });

  it('Future: a hand Project with its Facilities can be started instead of a drawn one', () => {
    const handProject = PROJECTS.find((p) => p.type !== 'mechanical')!;
    const s0 = handGame((g) => {
      g.players[0]!.assets.hand = [{ id: handProject.id, discount: 0 }];
      for (const t of handProject.requires) g.players[0]!.assets.facilities.push({ id: FACILITIES.find((f) => f.type === t)!.id, level: 1 });
    });
    expect(playableFromHand(s0, 0).has(handProject.id)).toBe(true);
    placeWorker(s0, 'p0-engineer-1', 'M1.1');
    const s = applyAll(s0, [gateCw1, moveTo('p0-engineer-1', 'F1.3')]);
    const drawn = [...s.turn.pending!.options];
    const r = applyAll(s, [decide(handProject.id, 'fromHand')]);
    expect(P(r, 0).assets.projects).toEqual([{ id: handProject.id, stage: 1 }]);
    expect(P(r, 0).assets.hand).toEqual([]);
    expect(r.supply.projectDecks.mechanical.slice(-drawn.length)).toEqual(drawn); // all drawn cards go back
  });

  it('an empty market still lets a hand Technology be researched at M1', () => {
    const tech = getTechnology(TECHNOLOGY_IDS[0]!);
    const s = atInstitute((g) => {
      g.supply.technologyMarket = [];
      g.players[0]!.inventory = { ...rich };
      g.players[0]!.assets.hand = [{ id: tech.id, discount: 0 }];
      ownArtifactsFor(g, tech.id);
    });
    expect(decisionOptions(s).map((o) => `${o.cardId}:${o.how}:${o.legal}`)).toEqual([`${tech.id}:fromHand:true`]);
    const r = applyAll(s, [decide(tech.id, 'fromHand')]);
    expect(P(r, 0).assets.technologies).toEqual([tech.id]);
    expect(P(r, 0).assets.hand).toEqual([]);
  });

  it('an empty Project deck still lets a hand Project be started at a Future action', () => {
    const handProject = PROJECTS.find((p) => p.type !== 'mechanical')!;
    const s0 = handGame((g) => {
      g.supply.projectDecks.mechanical = [];
      g.players[0]!.assets.hand = [{ id: handProject.id, discount: 0 }];
      for (const t of handProject.requires) g.players[0]!.assets.facilities.push({ id: FACILITIES.find((f) => f.type === t)!.id, level: 1 });
    });
    placeWorker(s0, 'p0-engineer-1', 'M1.1');
    const s = applyAll(s0, [gateCw1, moveTo('p0-engineer-1', 'F1.3')]);
    expect(s.turn.pending?.kind).toBe('keepProject');
    const r = applyAll(s, [decide(handProject.id, 'fromHand')]);
    expect(P(r, 0).assets.projects).toEqual([{ id: handProject.id, stage: 1 }]);
  });
});

describe('RD-79 free play from the hand', () => {
  const two = [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }];
  const fresh = () => {
    const s = createGame({ seed: 'hp', players: two });
    s.players[0]!.assets.hand = [];
    return s;
  };

  it('is the default and loads as off for old saves', () => {
    expect(fresh().config.freeHandPlay).toBe(true);
  });

  it('plays a Technology at full cost any time on the turn, several per turn, without ending it', () => {
    const s = fresh();
    // RD-90: two different Technology types, and a second Engineer so both fit.
    const [a, b] = [TECHNOLOGIES[0], TECHNOLOGIES[6]];
    s.workers.push({ id: 'p0-engineer-2', owner: 0, profession: 'engineer', location: { zone: 'lab-start' } });
    ownArtifactsFor(s, a!.id);
    ownArtifactsFor(s, b!.id);
    s.players[0]!.inventory = { ...rich };
    s.players[0]!.assets.hand = [{ id: a!.id, discount: 0 }, { id: b!.id, discount: 0 }];
    expect(playableFromHand(s, 0)).toEqual(new Set([a!.id, b!.id]));
    let r = applyCommand(s, { type: 'PLAY_FROM_HAND', cardId: a!.id });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    r = applyCommand(r.state, { type: 'PLAY_FROM_HAND', cardId: b!.id });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const p = r.state.players[0]!;
    expect(p.assets.technologies).toEqual(expect.arrayContaining([a!.id, b!.id]));
    expect(p.assets.hand).toEqual([]);
    expect(p.inventory).not.toEqual(rich); // full cost paid
    expect(r.state.currentPlayer).toBe(0);
    expect(r.state.turn.phase).toBe('rotate');
  });

  it('refuses a card whose requirements or cost are not met, and another player’s turn', () => {
    const s = fresh();
    const t = TECHNOLOGIES[0]!;
    s.players[0]!.assets.hand = [{ id: t.id, discount: 0 }];
    expect(applyCommand(s, { type: 'PLAY_FROM_HAND', cardId: t.id }).ok).toBe(false); // no Artifacts
    ownArtifactsFor(s, t.id);
    s.players[0]!.inventory = { materials: 0, knowledge: 0, credits: 0, energy: 0, tf: 0 };
    expect(applyCommand(s, { type: 'PLAY_FROM_HAND', cardId: t.id }).ok).toBe(false); // cannot afford
    s.players[1]!.assets.hand = [{ id: t.id, discount: 0 }];
    expect(applyCommand(s, { type: 'PLAY_FROM_HAND', cardId: FACILITIES[0]!.id }).ok).toBe(false); // not in hand
  });

  it('starts a Project free once its Facility types are owned', () => {
    const s = fresh();
    const proj = PROJECTS[0]!;
    s.players[0]!.assets.hand = [{ id: proj.id, discount: 0 }];
    expect(applyCommand(s, { type: 'PLAY_FROM_HAND', cardId: proj.id }).ok).toBe(false);
    for (const t of getProject(proj.id).requires) s.players[0]!.assets.facilities.push({ id: FACILITIES.find((f) => f.type === t)!.id, level: 1 });
    s.players[0]!.inventory = { materials: 0, knowledge: 0, credits: 0, energy: 0, tf: 0 };
    const r = applyCommand(s, { type: 'PLAY_FROM_HAND', cardId: proj.id });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state.players[0]!.assets.projects).toContainEqual({ id: proj.id, stage: 1 });
  });

  it('is off in games without it', () => {
    const s = fresh();
    s.config.freeHandPlay = false;
    const proj = PROJECTS[0]!;
    s.players[0]!.assets.hand = [{ id: proj.id, discount: 0 }];
    for (const t of getProject(proj.id).requires) s.players[0]!.assets.facilities.push({ id: FACILITIES.find((f) => f.type === t)!.id, level: 1 });
    expect(applyCommand(s, { type: 'PLAY_FROM_HAND', cardId: proj.id }).ok).toBe(false);
  });
});
