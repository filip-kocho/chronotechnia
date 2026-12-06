import { describe, expect, it } from 'vitest';
import { ARTIFACTS, FACILITIES, PROJECTS, TECHNOLOGIES } from '../data/cards';
import { getSpace } from '../data/board';
import { startCardAction } from '../engine/DecisionEngine';
import { acquireOffers, decisionOptions, playableFromHand, tokenPrice } from '../engine/DecisionEngine';
import { applyTimelineAction, choiceKindFor, spotTokenDiscount, validateActionChoice } from '../engine/ActionEngine';
import { discardRedundantTokens, missingRequirements } from '../engine/ScientificDependencyEngine';
import { applyAll, applyCommand } from '../engine/TurnEngine';
import { createGame } from '../engine/GameEngine';
import type { ActionChoice, Command, GameState } from '../types/game';
import { P, placeWorker, setupGame } from './helpers';

/**
 * RD-81: at Research Institute / Construction Complex a player may take a License (Technology type) /
 * Contract (Facility type) for 3 Credits adjusted by the spot (−2/−1/0/+1) and +1 TF. Tokens stay until
 * spent as one missing type when building a Facility / starting a Project.
 */
const gateCw1: Command = { type: 'ROTATE', mechanism: 'gate', direction: 'cw', notches: 1 };
const moveTo = (workerId: string, spaceId: string): Command => ({ type: 'MOVE_WORKER', workerId, to: { zone: 'board', spaceId } });

function tokenGame(): GameState {
  const s = setupGame();
  s.config.cardHand = true;
  s.config.typeTokens = true;
  s.players[0]!.inventory = { materials: 10, knowledge: 10, credits: 10, energy: 10, tf: 0 };
  return s;
}
/** P5 (base δ) is at α after one Gate notch, directly above M1 Research Institute. */
const atInstitute = (spot: string, worker = 'p0-engineer-1') => {
  const s0 = tokenGame();
  placeWorker(s0, worker, 'P5.3');
  return applyAll(s0, [gateCw1, moveTo(worker, spot)]);
};

describe('RD-81 Licenses and Contracts', () => {
  it('is on by default', () => {
    const g = createGame({ seed: 'tk', players: [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }] });
    expect(g.config).toMatchObject({ typeTokens: true, typeTokenCosts: { examine: 3, license: 4, contract: 5 } }); // RD-85
  });

  it('M1 offers a License of every Technology type at 4 Credits − spot discount (RD-84)', () => {
    const s = atInstitute('M1.1'); // preferred: discount 2 → 2 Credits
    const lic = decisionOptions(s).filter((o) => o.how === 'license');
    expect(lic.map((o) => o.cardId).sort()).toEqual(['chronometry', 'computation', 'energy', 'fabrication', 'medicine']);
    expect(lic[0]!.cost).toMatchObject({ credits: 2 });
    const after = applyAll(s, [{ type: 'DECIDE', cardId: 'energy', how: 'license' }]);
    expect(P(after, 0).assets.licenses).toEqual(['energy']);
    expect(P(after, 0).inventory).toMatchObject({ credits: 8, tf: 1 });
    expect(after.supply.technologyMarket).toEqual(s.supply.technologyMarket); // the market is untouched
  });

  it('the price rises on later spots (neutral spot: 4 Credits, last spot: 5)', () => {
    const neutral = atInstitute('M1.3');
    expect(decisionOptions(neutral).find((o) => o.how === 'license')!.cost).toMatchObject({ credits: 4 });
    const last = atInstitute('M1.4');
    expect(decisionOptions(last).find((o) => o.how === 'license')!.cost).toMatchObject({ credits: 5 });
  });

  it('a License stands in for a missing Technology type when building a Facility, and is spent', () => {
    const s = tokenGame();
    const fac = FACILITIES.find((f) => f.requires.length === 1)!;
    const p = P(s, 0);
    expect(missingRequirements(p, fac)).toEqual(fac.requires);
    p.assets.licenses = [fac.requires[0]!];
    expect(missingRequirements(p, fac)).toEqual([]);
    p.assets.hand = [{ id: fac.id, discount: 0 }];
    p.inventory = { materials: 20, knowledge: 20, credits: 20, energy: 20, tf: 0 };
    expect(playableFromHand(s, 0).has(fac.id)).toBe(true);
    const r = applyCommand(s, { type: 'PLAY_FROM_HAND', cardId: fac.id });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(P(r.state, 0).assets.licenses).toEqual([]);
    expect(P(r.state, 0).assets.facilities.map((f) => f.id)).toContain(fac.id);
  });

  it('an owned type is used before a License — and RD-103 discards a License of a type already owned', () => {
    const s = tokenGame();
    const fac = FACILITIES.find((f) => f.requires.length === 1)!;
    const p = P(s, 0);
    p.assets.technologies = [TECHNOLOGIES.find((t) => t.type === fac.requires[0])!.id];
    p.assets.licenses = [fac.requires[0]!];
    p.assets.hand = [{ id: fac.id, discount: 0 }];
    p.inventory = { materials: 20, knowledge: 20, credits: 20, energy: 20, tf: 0 };
    const r = applyCommand(s, { type: 'PLAY_FROM_HAND', cardId: fac.id });
    expect(r.ok && P(r.state, 0).assets.licenses).toEqual([]);
    expect(r.ok && r.state.log.some((l) => /License discarded/.test(l.text))).toBe(true);
  });

  it('Contracts start a Project; it then develops without owning the Facility types', () => {
    const s = tokenGame();
    const proj = PROJECTS.find((x) => x.requires.length === 2)!;
    const p = P(s, 0);
    p.assets.contracts = [proj.requires[0]!];
    p.assets.hand = [{ id: proj.id, discount: 0 }];
    expect(playableFromHand(s, 0).has(proj.id)).toBe(false); // one type still missing
    p.assets.contracts.push(proj.requires[1]!);
    const r = applyCommand(s, { type: 'PLAY_FROM_HAND', cardId: proj.id });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(P(r.state, 0).assets.contracts).toEqual([]);
    expect(P(r.state, 0).assets.projects).toContainEqual({ id: proj.id, stage: 1 });
  });

  it('cannot be taken without the Credits; old games have no tokens', () => {
    const s = atInstitute('M1.3');
    s.players[0]!.inventory.credits = 3;
    expect(decisionOptions(s).filter((o) => o.how === 'license').every((o) => !o.legal)).toBe(true);
    s.config.typeTokens = false;
    expect(decisionOptions(s).some((o) => o.how === 'license')).toBe(false);
  });
});

describe('RD-85 Examination at Ancient Archives, Acquisition at Material Recovery', () => {
  /** Resolve a Past gain spot directly for player 0 with the given choice (validated first). */
  const use = (s: GameState, spot: string, choice?: ActionChoice) => {
    const space = getSpace(spot);
    const err = validateActionChoice(s, space, 'neutral', choice);
    if (err) throw new Error(err);
    const d = structuredClone(s);
    applyTimelineAction(d, space, 'neutral', choice);
    return d;
  };

  it('Excavation no longer offers Examinations (Artifacts are discoveries)', () => {
    const s = tokenGame();
    startCardAction(s, 'P1', 'artifactDraw', 'preferred', getSpace('P1.1'));
    s.turn.phase = 'decide';
    expect(decisionOptions(s).some((o) => o.how === 'examine')).toBe(false);
  });

  it('prices by tier: Examination 1/2/3/4, License 2/3/4/5, Contract 3/4/5/6', () => {
    const s = tokenGame();
    expect(['P4.1', 'P4.2', 'P4.3', 'P4.4'].map((id) => tokenPrice(s, 'examine', spotTokenDiscount(getSpace(id))).credits)).toEqual([1, 2, 3, 4]);
    expect([2, 1, 0, -1].map((d) => tokenPrice(s, 'license', d).credits)).toEqual([2, 3, 4, 5]);
    expect([2, 1, 0, -1].map((d) => tokenPrice(s, 'contract', d).credits)).toEqual([3, 4, 5, 6]);
  });

  it('Ancient Archives spots 1–4 may take an Examination instead of the Knowledge (+1 TF, basin still +1)', () => {
    const s = tokenGame();
    expect(choiceKindFor(getSpace('P4.2'), s.config)).toBe('examine');
    expect(choiceKindFor(getSpace('P4.5'), s.config)).toBe(null); // the hand spot takes the basin
    const before = P(s, 0).inventory.knowledge;
    const d = use(s, 'P4.2', { kind: 'examine', type: 'relics' });
    expect(P(d, 0).assets.examinations).toEqual(['relics']);
    expect(P(d, 0).inventory).toMatchObject({ credits: 8, tf: 1, knowledge: before });
    expect(d.board.basins!.P4).toBe((s.board.basins?.P4 ?? 0) + 1);
    // Without a choice the spot gains Knowledge as before.
    expect(P(use(s, 'P4.2'), 0).inventory.knowledge).toBeGreaterThan(before);
  });

  it('RD-106: one token per type — a held token or a card of that type in play blocks another', () => {
    const s = tokenGame();
    P(s, 0).assets.examinations = ['relics'];
    expect(() => use(s, 'P4.1', { kind: 'examine', type: 'relics' })).toThrow(/one per type/);
    expect(P(use(s, 'P4.1', { kind: 'examine', type: 'tools' }), 0).assets.examinations).toEqual(['relics', 'tools']);
    const owned = tokenGame();
    P(owned, 0).assets.artifacts = [ARTIFACTS.find((x) => x.type === 'relics')!.id];
    expect(() => use(owned, 'P4.1', { kind: 'examine', type: 'relics' })).toThrow(/Already owns/);
    // The same rule at the M1 market.
    const m = atInstitute('M1.3');
    P(m, 0).assets.licenses = ['energy'];
    expect(decisionOptions(m).find((o) => o.how === 'license' && o.cardId === 'energy')!.legal).toBe(false);
    P(m, 0).assets.licenses = [];
    expect(decisionOptions(m).find((o) => o.how === 'license' && o.cardId === 'energy')!.legal).toBe(true);
    P(m, 0).assets.technologies = [TECHNOLOGIES.find((x) => x.type === 'energy')!.id];
    expect(decisionOptions(m).find((o) => o.how === 'license' && o.cardId === 'energy')!.legal).toBe(false);
  });

  it('RD-104 / RD-106 Acquisition: a hand card can always be given up — no token for a type held or in play', () => {
    const s = tokenGame();
    const fac = FACILITIES.find((f) => f.requires.length === 1)!;
    P(s, 0).assets.hand = [{ id: fac.id, discount: 0 }];
    expect(acquireOffers(s, 0)[0]).toMatchObject({ legal: true, types: [fac.requires[0]] });
    P(s, 0).assets.licenses = [fac.requires[0]!]; // already holds that License: no second one, still legal
    expect(acquireOffers(s, 0)[0]).toMatchObject({ legal: true, types: [] });
    P(s, 0).assets.licenses = [];
    P(s, 0).assets.technologies = [TECHNOLOGIES.find((x) => x.type === fac.requires[0])!.id]; // type in play: no token
    expect(acquireOffers(s, 0)[0]).toMatchObject({ legal: true, types: [] });
  });

  it('RD-86 Acquisition: Era Convergence gives Contracts for the Facility types not owned, plus 2 Credits on spot 2', () => {
    const s = tokenGame();
    P(s, 0).assets.hand = [{ id: 'PRJ-17', discount: 0 }]; // RD-90: requires production + research + institutional
    P(s, 0).assets.facilities = [{ id: 'FAC-25', level: 1 }]; // Town Registry: institutional
    expect(choiceKindFor(getSpace('P3.2'), s.config)).toBe('acquire');
    const d = use(s, 'P3.2', { kind: 'acquire', cardId: 'PRJ-17', from: 'hand' });
    expect(P(d, 0).assets.hand).toEqual([]);
    expect(P(d, 0).assets.contracts).toEqual(['production', 'research']);
    expect(P(d, 0).inventory).toMatchObject({ credits: 12, tf: 0 });
    expect(d.supply.projectDecks.temporal.concat(d.supply.projectDecks.mechanical, d.supply.projectDecks.quantum)).toContain('PRJ-17');
    // Spot 4 gives no Credits.
    expect(P(use(s, 'P3.4', { kind: 'acquire', cardId: 'PRJ-17', from: 'hand' }), 0).inventory.credits).toBe(10);
  });

  it('RD-86 Acquisition: Technologies give Examinations, Facilities Licenses; held tokens and types in play are skipped (RD-106)', () => {
    const s = tokenGame();
    const tech = TECHNOLOGIES.find((x) => x.requires.length === 2)!;
    const fac = FACILITIES.find((x) => x.requires.length === 2)!;
    P(s, 0).assets.hand = [{ id: tech.id, discount: 0 }];
    P(s, 0).assets.examinations = [tech.requires[0]!];
    const d = use(s, 'P3.1', { kind: 'acquire', cardId: tech.id, from: 'hand' });
    expect(P(d, 0).assets.hand).toEqual([]);
    expect(P(d, 0).assets.examinations).toEqual([tech.requires[0], tech.requires[1]]);
    expect(d.supply.technologyDeck.at(-1)).toBe(tech.id);
    P(s, 0).assets.hand = [{ id: fac.id, discount: 0 }];
    // Types of owned Technologies are skipped too.
    const ownedTech = TECHNOLOGIES.find((x) => x.type === fac.requires[0])!;
    P(s, 0).assets.technologies = [ownedTech.id];
    expect(P(use(s, 'P3.1', { kind: 'acquire', cardId: fac.id, from: 'hand' }), 0).assets.licenses).toEqual([fac.requires[1]]);
  });

  it('RD-89 Acquisition: only hand cards — not Artifacts, not cards in the laboratory (RD-104: a card giving no token is still fine)', () => {
    const s = tokenGame();
    const fac = FACILITIES[0]!;
    const tech = TECHNOLOGIES[0]!;
    P(s, 0).assets.artifacts = [ARTIFACTS[0]!.id];
    expect(() => use(s, 'P3.1', { kind: 'acquire', cardId: ARTIFACTS[0]!.id, from: 'display' })).toThrow();
    // RD-89: Technologies / Facilities / Projects already in the laboratory are not offered.
    P(s, 0).assets.facilities = [{ id: fac.id, level: 1 }];
    P(s, 0).assets.technologies = [tech.id];
    expect(acquireOffers(s, 0)).toEqual([]);
    expect(() => use(s, 'P3.1', { kind: 'acquire', cardId: fac.id, from: 'display' })).toThrow(/cannot be given up/);
    expect(() => use(s, 'P3.1', { kind: 'acquire', cardId: tech.id, from: 'display' })).toThrow(/cannot be given up/);
    P(s, 0).assets.facilities = [];
    P(s, 0).assets.hand = [{ id: fac.id, discount: 0 }];
    P(s, 0).assets.technologies = fac.requires.map((t) => TECHNOLOGIES.find((x) => x.type === t)!.id); // every type in play
    const d = use(s, 'P3.1', { kind: 'acquire', cardId: fac.id, from: 'hand' });
    expect(P(d, 0).assets.hand).toEqual([]);
    expect(P(d, 0).assets.licenses ?? []).toEqual([]);
  });

  it('RD-86: a token cannot be bought for a type the player already owns as a card', () => {
    const s = tokenGame();
    const art = ARTIFACTS[0]!;
    P(s, 0).assets.artifacts = [art.id];
    expect(() => use(s, 'P4.1', { kind: 'examine', type: art.type })).toThrow(/Already owns an Artifact/);
    const m = atInstitute('M1.3');
    const tech = TECHNOLOGIES[0]!;
    P(m, 0).assets.technologies = [tech.id];
    expect(decisionOptions(m).find((o) => o.how === 'license' && o.cardId === tech.type)!.legal).toBe(false);
  });

  it('old games (no type tokens) keep the plain gain', () => {
    const s = tokenGame();
    s.config.typeTokens = false;
    expect(choiceKindFor(getSpace('P4.1'), s.config)).toBe(null);
    expect(() => use(s, 'P4.1', { kind: 'examine', type: 'relics' })).toThrow();
  });

  it('an Examination stands in for a missing Artifact type when researching a Technology, and is spent', () => {
    const s = tokenGame();
    const tech = TECHNOLOGIES.find((x) => x.requires.length === 2)!;
    const p = P(s, 0);
    p.assets.artifacts = [ARTIFACTS.find((a) => a.type === tech.requires[0])!.id];
    p.assets.examinations = [tech.requires[1]!];
    p.assets.hand = [{ id: tech.id, discount: 0 }];
    p.inventory = { materials: 20, knowledge: 20, credits: 20, energy: 20, tf: 0 };
    const r = applyCommand(s, { type: 'PLAY_FROM_HAND', cardId: tech.id });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(P(r.state, 0).assets.examinations).toEqual([]);
    expect(P(r.state, 0).assets.technologies).toContain(tech.id);
  });
});

/** RD-103: a token goes as soon as its holder owns a card of that type. */
describe('RD-103 tokens of owned types are discarded', () => {
  it('Examination / License / Contract of an owned type go; others stay', () => {
    const s = tokenGame();
    const p = P(s, 0);
    const art = ARTIFACTS[0]!;
    const tech = TECHNOLOGIES[0]!;
    const fac = FACILITIES[0]!;
    const otherArt = ARTIFACTS.find((a) => a.type !== art.type)!.type;
    p.assets.examinations = [art.type, otherArt];
    p.assets.licenses = [tech.type];
    p.assets.contracts = [fac.type];
    p.assets.artifacts = [art.id];
    p.assets.technologies = [tech.id];
    p.assets.facilities = [{ id: fac.id, level: 1 }];
    expect(discardRedundantTokens(p)).toHaveLength(3);
    expect(p.assets.examinations).toEqual([otherArt]);
    expect(p.assets.licenses).toEqual([]);
    expect(p.assets.contracts).toEqual([]);
  });
});

/** RD-106: a game saved while duplicates were possible loses the extra token at the next command. */
describe('RD-106 duplicate tokens are cleaned up', () => {
  it('a second token of one type is discarded', () => {
    const s = tokenGame();
    const p = P(s, 0);
    p.assets.licenses = ['energy', 'energy', 'medicine'];
    p.assets.technologies = [];
    expect(discardRedundantTokens(p)).toHaveLength(1);
    expect(p.assets.licenses).toEqual(['energy', 'medicine']);
  });
});
