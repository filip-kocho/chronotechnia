import { describe, expect, it } from 'vitest';
import { planRotation } from '../engine/RotationEngine';
import { spaceGate } from '../engine/RotationEngine';
import { ACHIEVEMENTS, AGENDAS, ARTIFACTS, ENHANCEMENTS, MASTERIES, TECHNOLOGIES, getAgenda, getCard, getMastery } from '../data/cards';
import { createGame } from '../engine/GameEngine';
import { getLegalMoves } from '../engine/MovementEngine';
import { allMet } from '../engine/MetricEngine';
import { agendaScore } from '../engine/ObjectiveEngine';
import { scoreBreakdown } from '../engine/ScoringEngine';
import { applyAll, applyCommand } from '../engine/TurnEngine';
import type { Command, GameState } from '../types/game';
import { deserializeGame, serializeGame } from '../utils/serialization';
import { P, placeWorker, setupGame } from './helpers';

const gateCw = (n = 1): Command => ({ type: 'ROTATE', mechanism: 'gate', direction: 'cw', notches: n });
const pass: Command = { type: 'PASS_MOVEMENT' };
const moveTo = (workerId: string, spaceId: string): Command => ({ type: 'MOVE_WORKER', workerId, to: { zone: 'board', spaceId } });
const id = (list: { id: string; name: string }[], name: string) => list.find((c) => c.name === name)!.id;
const WILD = ['alpha', 'beta', 'gamma', 'delta', 'origin'] as const; // one CW notch selects ⊙

// ── Catalog ─────────────────────────────────────────────────────────────────
describe('Phase 4 catalog', () => {
  it('30 Masteries: 10 Permanent, 10 Instant, 10 Triggered; each has a recharge and capacity ≥ 1', () => {
    expect(MASTERIES).toHaveLength(30);
    for (const t of ['permanent', 'instant', 'triggered']) expect(MASTERIES.filter((m) => m.type === t)).toHaveLength(10);
    for (const m of MASTERIES) {
      expect(m.capacity).toBeGreaterThanOrEqual(1);
      expect(m.recharge).toBeDefined();
      if (m.type === 'instant') expect(m.effects?.length).toBeGreaterThan(0);
      else expect(m.hook).toBeDefined();
    }
    expect(MASTERIES.some((m) => m.recharge.effects.some((e) => e.op === 'removeTf'))).toBe(true);
  });

  it('30 Achievements (10 per tier), 30 Agendas (5 per theme), 30 Enhancements (15 Gate + 15 Profession), all unique', () => {
    expect(ACHIEVEMENTS).toHaveLength(30);
    for (const t of ['accessible', 'intermediate', 'ambitious']) expect(ACHIEVEMENTS.filter((a) => a.type === t)).toHaveLength(10);
    expect(AGENDAS).toHaveLength(30);
    for (const t of ['specialization', 'diversification', 'reconstruction', 'industry', 'workforce', 'fractures']) {
      expect(AGENDAS.filter((a) => a.type === t)).toHaveLength(5);
    }
    expect(ENHANCEMENTS.filter((e) => e.type === 'gate')).toHaveLength(15); // RD-91: α β γ δ ⊙
    expect(ENHANCEMENTS.filter((e) => e.type === 'profession')).toHaveLength(15);
    for (const list of [MASTERIES, ACHIEVEMENTS, AGENDAS, ENHANCEMENTS]) expect(new Set(list.map((c) => c.name)).size).toBe(list.length);
  });

  it('no Achievement is already met at the start of a game', () => {
    const s = createGame({ seed: 5, players: [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }] });
    for (const a of ACHIEVEMENTS) expect(allMet(s, 0, a.requires), a.name).toBe(false);
  });

  it('gate-only and profession-only enhancement effects sit on the right wheel', () => {
    for (const e of ENHANCEMENTS) {
      if (e.effect.kind === 'adjacentGates') expect(e.type).toBe('gate');
      if (e.effect.kind === 'alsoAllow') expect(e.type).toBe('profession');
    }
  });
});

describe('Phase 4 setup', () => {
  it('RD-56: players + 1 Achievements and Enhancements face up; deals 1 Agenda each; fixed tiers still available', () => {
    const three = [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }, { name: 'C', color: '#f00' }];
    const s = createGame({ seed: 'ph4', players: three });
    expect(s.achievements.revealed).toHaveLength(4);
    expect(s.achievements.deck!.length + 4).toBe(ACHIEVEMENTS.length);
    const fixed = createGame({ seed: 'ph4', players: three, config: { achievementMode: 'fixedTiers' } });
    const tiers = fixed.achievements.revealed.map((a) => getCard(a).type);
    expect(tiers).toEqual(['accessible', 'accessible', 'intermediate', 'intermediate', 'ambitious']);
    for (const p of s.players) expect(p.assets.agendas).toHaveLength(1);
    expect(new Set(s.players.flatMap((p) => p.assets.agendas)).size).toBe(3);
    expect(s.supply.agendaDeck).toHaveLength(27);
    expect(s.supply.enhancementMarket).toHaveLength(4);
    expect(s.supply.masteryDeck).toHaveLength(30);
  });

  it('migrates a schema-2 save with Phase 4 content', () => {
    const raw = JSON.parse(serializeGame(createGame({ seed: 9, players: [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }] })));
    raw.schemaVersion = 2;
    for (const k of ['masteryDeck', 'agendaDeck', 'enhancementDeck', 'enhancementMarket']) delete raw.supply[k];
    delete raw.achievements;
    for (const p of raw.players) {
      delete p.assets.masteries;
      delete p.assets.agendas;
      delete p.gateWheel.enhancements;
      delete p.professionWheel.enhancements;
    }
    const s = deserializeGame(JSON.stringify(raw));
    expect(s.schemaVersion).toBe(4);
    expect(s.achievements.revealed).toHaveLength(3); // the saved config is RD-56 open cards, 2 players
    expect(s.players[0]!.assets.agendas).toHaveLength(1);
    expect(s.players[0]!.gateWheel.enhancements).toEqual([null, null, null, null, null]);
    expect(s.supply.enhancementMarket).toHaveLength(3);
  });
});

// ── Masteries ───────────────────────────────────────────────────────────────
function withMastery(name: string, charges?: number): GameState {
  const s = setupGame();
  const m = MASTERIES.find((x) => x.name === name)!;
  s.players[0]!.assets.masteries.push({ id: m.id, charges: charges ?? m.capacity });
  return s;
}

describe('Temporal Masteries', () => {
  it('P2 Temporal Anomaly reveals Masteries; the kept one arrives fully charged', () => {
    // Explorer (the selected profession) on P2.2, its secondary space → 2 cards revealed.
    let s = applyAll(setupGame(), [gateCw(), moveTo('p0-explorer-1', 'P2.2')]);
    expect(s.turn.pending!.kind).toBe('keepMastery');
    expect(s.turn.pending!.options).toHaveLength(2);
    const pick = s.turn.pending!.options[0]!;
    s = applyAll(s, [{ type: 'DECIDE', cardId: pick }]);
    expect(P(s, 0).assets.masteries).toEqual([{ id: pick, charges: getMastery(pick).capacity }]);
    expect(s.supply.masteryDeck).toHaveLength(29);
  });

  it('Instant: invoking spends a charge and resolves the effect; no charges → refused', () => {
    const s = withMastery('Mend the Seam', 1); // RD-100: remove 2 TF
    s.players[0]!.inventory.tf = 3;
    const r = applyAll(s, [{ type: 'USE_MASTERY', cardId: id(MASTERIES, 'Mend the Seam') }]);
    expect(P(r, 0).inventory.tf).toBe(1);
    expect(P(r, 0).assets.masteries[0]!.charges).toBe(0);
    expect(applyCommand(r, { type: 'USE_MASTERY', cardId: id(MASTERIES, 'Mend the Seam') }).ok).toBe(false);
    // Only Instant masteries can be invoked.
    expect(applyCommand(withMastery('Crowd Ward'), { type: 'USE_MASTERY', cardId: id(MASTERIES, 'Crowd Ward') }).ok).toBe(false);
  });

  it('Permanent freeNotch (RD-100: the Future rings): waives a paid notch with a charge', () => {
    const total = (pile: object) => Object.values(pile).reduce((x: number, y) => x + (y as number), 0);
    const plain = planRotation(setupGame(), 'future', 'cw', 2);
    const plan = planRotation(withMastery('Turning of the Rings'), 'future', 'cw', 2);
    expect(total(plan.cost)).toBe(total(plain.cost) - 1);
    expect(plan.masteryUses).toEqual([id(MASTERIES, 'Turning of the Rings')]);
  });

  it('Triggered shieldSpaceTf prevents crowded-space TF', () => {
    const s = withMastery('Crowd Ward');
    s.players[0]!.gateWheel.tiles = [...WILD];
    const r = applyAll(s, [gateCw(), moveTo('p0-explorer-1', 'P3.4')]); // P3.4: neutral, +1 TF (RD-52)
    expect(P(r, 0).inventory.tf).toBe(0);
    expect(P(r, 0).assets.masteries[0]!.charges).toBe(2);
  });

  it('Triggered onPass fires when passing (RD-100: recharges the other Masteries)', () => {
    const s = withMastery('Patient Observer');
    s.players[0]!.assets.masteries.push({ id: id(MASTERIES, 'Mend the Seam'), charges: 0 });
    const r = applyAll(s, [gateCw(), pass]);
    expect(P(r, 0).assets.masteries.map((m) => m.charges)).toEqual([1, 1]);
  });

  it('Triggered absorbCollectedTf discards collected machine Fractures', () => {
    const s = withMastery('Fracture Sink');
    s.players[0]!.gateWheel.tiles = [...WILD];
    s.players[0]!.gateWheel.sectors[4]!.settled.tf = 3;
    const r = applyAll(s, [gateCw(), moveTo('p0-explorer-1', 'P3.3')]);
    expect(P(r, 0).inventory.tf).toBe(1);
  });

  it('a returning Chronomancer recharges a spent Mastery (and not a full one)', () => {
    const full = withMastery('Clean Hands');
    placeWorker(full, 'p0-chronomancer-1', 'F2.1');
    expect(getLegalMoves(applyAll(full, [gateCw()])).some((m) => m.to.zone === 'lab-card')).toBe(false);

    const s = withMastery('Clean Hands', 0); // recharge: 1 Credit, removes 1 TF
    s.players[0]!.inventory.tf = 2;
    placeWorker(s, 'p0-chronomancer-1', 'F2.1');
    const r = applyAll(s, [gateCw(), { type: 'MOVE_WORKER', workerId: 'p0-chronomancer-1', to: { zone: 'lab-card', cardId: id(MASTERIES, 'Clean Hands'), mode: 'operate' } }]);
    expect(P(r, 0).assets.masteries[0]!.charges).toBe(3);
    expect(P(r, 0).inventory).toMatchObject({ credits: P(s, 0).inventory.credits - 1, tf: 1 });
  });
});

// ── Enhancements ────────────────────────────────────────────────────────────
describe('Wheel Enhancements — sector tiles (RD-62)', () => {
  const tile = (name: string) => ENHANCEMENTS.find((e) => e.name === name)!;

  it('30 tiles: Gate (α β γ δ ⊙, RD-91) and Profession, Levels I–III, with the designer costs', () => {
    expect(ENHANCEMENTS).toHaveLength(30);
    expect(ENHANCEMENTS.filter((e) => e.level === 3 && e.type === 'gate')).toHaveLength(5);
    expect(new Set(ENHANCEMENTS.map((e) => e.id)).size).toBe(30);
    expect(tile('⊙ — I').effect).toEqual({ kind: 'tile', symbols: ['origin'], gain: { pile: { materials: 1, knowledge: 1 } } });
    expect(tile('β — I')).toMatchObject({ cost: { materials: 2, knowledge: 1, credits: 1 } });
    expect(tile('α | β — II')).toMatchObject({ cost: { knowledge: 1 }, discard: 'card' });
    expect(tile('γ | δ | ⊙ — III')).toMatchObject({ discard: 'worker' });
    expect(tile('Chronomancer — I').effect).toEqual({ kind: 'tile', symbols: ['chronomancer'], gain: { removeTf: 2 } });
  });

  it('a returning Explorer installs a tile only on a sector showing one of its symbols, from its spot', () => {
    const s0 = setupGame();
    s0.players[0]!.inventory = { materials: 9, knowledge: 9, credits: 9, energy: 9, tf: 0 };
    const beta = tile('β — I');
    s0.supply.enhancementMarket = [beta.id];
    placeWorker(s0, 'p0-explorer-1', 'F2.1');
    const s = applyAll(s0, [gateCw()]);
    const installs = getLegalMoves(s).filter((m) => m.to.zone === 'lab-card' && m.to.cardId === beta.id);
    const betaSector = P(s, 0).gateWheel.tiles.indexOf('beta');
    expect(installs.map((m) => (m.to as { sector: number }).sector)).toEqual([betaSector]);
    const r = applyAll(s, [{ type: 'MOVE_WORKER', workerId: 'p0-explorer-1', to: { zone: 'lab-card', cardId: beta.id, mode: 'install', sector: betaSector } }]);
    expect(P(r, 0).gateWheel.enhancements[betaSector]).toBe(beta.id);
    // Paid 2M 1K 1C; β is the selected sector, so the new tile already gives its +2 Materials.
    expect(P(r, 0).inventory).toMatchObject({ materials: 9, knowledge: 8, credits: 8 });
  });

  it('TF in the cost is taken; DW removes another worker of the player from the Lab', async () => {
    const { cardSpotsFor, performCardOperation } = await import('../engine/LabCardEngine');
    const s = setupGame();
    const t = tile('γ | δ | ⊙ — III'); // DW
    s.supply.enhancementMarket = [t.id, tile('γ | δ — II').id]; // the second costs 2 TF
    const explorer = s.workers.find((w) => w.id === 'p0-explorer-1')!;
    const before = s.workers.filter((w) => w.owner === 0).length;
    // RD-96: one option per worker the player may give up (one per profession); the player picks.
    const dws = cardSpotsFor(s, explorer).filter((o) => o.cardId === t.id && o.sector === cardSpotsFor(s, explorer).find((x) => x.cardId === t.id)!.sector);
    expect(dws.length).toBeGreaterThan(1);
    const dw = dws.find((o) => s.workers.find((w) => w.id === o.discard)!.profession === 'architect')!;
    expect(() => performCardOperation(structuredClone(s), explorer, dw.cardId, dw.mode, dw.sector)).toThrow(/Choose/);
    performCardOperation(s, explorer, dw.cardId, dw.mode, dw.sector, dw.discard);
    expect(s.workers.filter((w) => w.owner === 0)).toHaveLength(before - 1);
    expect(s.workers.some((w) => w.id === dw.discard)).toBe(false);
    const s2 = setupGame();
    s2.supply.enhancementMarket = [tile('γ | δ — II').id];
    const e2 = s2.workers.find((w) => w.id === 'p0-explorer-1')!;
    const tf = cardSpotsFor(s2, e2)[0]!;
    performCardOperation(s2, e2, tf.cardId, tf.mode, tf.sector);
    expect(P(s2, 0).inventory.tf).toBe(2);
  });

  it('a multi-Gate tile on the selected sector opens all its Gates for moves', () => {
    const s0 = setupGame(); // P0 Gate wheel: alpha gamma delta epsilon origin beta; CW 1 selects beta (sector 5)
    const ab = tile('δ | ⊙ | α — III'); // with β printed on the selected sector
    s0.players[0]!.gateWheel.enhancements[4] = ab.id;
    const s = applyAll(s0, [gateCw()]);
    const gates = new Set(getLegalMoves(s).filter((m) => m.kind === 'deploy').map((m) => spaceGate(s, (m.to as { spaceId: string }).spaceId)));
    expect([...gates].sort()).toEqual([0, 1, 3]); // α, β, δ
  });

  it('RD-91: a tile showing ⊙ works as Origin — Future workers may return through it', () => {
    const s0 = setupGame();
    s0.config.returnRequiresOriginSelected = true;
    placeWorker(s0, 'p0-scientist-1', 'F2.1');
    const returns = (st: typeof s0) => getLegalMoves(st).filter((m) => m.kind === 'return');
    expect(returns(applyAll(structuredClone(s0), [gateCw()]))).toEqual([]); // β selected: no return
    s0.players[0]!.gateWheel.enhancements[4] = tile('δ | ⊙ | α — III').id; // on the selected sector
    expect(returns(applyAll(s0, [gateCw()])).length).toBeGreaterThan(0);
  });

  it('a Level I tile gives its reward when the player moves with that sector selected', () => {
    const s0 = setupGame();
    s0.players[0]!.gateWheel.enhancements[4] = tile('β — I').id; // +2 Materials
    const s = applyAll(s0, [gateCw()]);
    const m = getLegalMoves(s).find((x) => x.kind === 'deploy')!;
    const before = P(s, 0).inventory.materials;
    const r = applyAll(s, [{ type: 'MOVE_WORKER', workerId: m.workerId, to: m.to }]);
    expect(P(r, 0).inventory.materials).toBeGreaterThanOrEqual(before + 2);
    expect(r.log.some((e) => e.text.startsWith('Enhancement β — I: +2'))).toBe(true);
  });
});

describe('Enhancement reward picks (RD-62)', () => {
  const tile = (name: string) => ENHANCEMENTS.find((e) => e.name === name)!;
  /** Put a tile on the sector Gate CW 1 selects (sector 4), then deploy with the given picks. */
  const deployWith = (tileName: string, picks?: Record<string, string>) => {
    const s0 = setupGame();
    s0.players[0]!.gateWheel.enhancements[4] = tile(tileName).id;
    const s = applyAll(s0, [gateCw()]);
    const m = getLegalMoves(s).find((x) => x.kind === 'deploy')!;
    return { s, r: applyCommand(s, { type: 'MOVE_WORKER', workerId: m.workerId, to: m.to, tilePicks: picks as never }) };
  };

  it('a Level II tile gives the resource the player picks', () => {
    const { s, r } = deployWith('α | β — II', { gate: 'energy' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(P(r.state, 0).inventory.energy).toBe(P(s, 0).inventory.energy + 1);
  });

  it('the α tile gives a Mastery or an Artifact, as picked', () => {
    const mastery = deployWith('α — I', { gate: 'mastery' });
    expect(mastery.r.ok && P(mastery.r.state, 0).assets.masteries.length).toBe(1);
    const artifact = deployWith('α — I', { gate: 'artifact' });
    expect(artifact.r.ok && P(artifact.r.state, 0).assets.artifacts.length).toBe(1);
  });

  it('a pick of the wrong kind is refused', () => {
    expect(deployWith('α | β — II', { gate: 'mastery' }).r.ok).toBe(false);
    expect(deployWith('α — I', { gate: 'energy' }).r.ok).toBe(false);
  });
});

describe('Scientific Achievements', () => {
  it('are claimed automatically at the end of the turn; first claimant bonus; once per player', () => {
    let s = setupGame();
    s.config.achievementFirstBonus = 2; // the bonus is 0 by default (RD-55); the mechanism stays
    s.config.achievementMode = 'fixedTiers'; // RD-32: everyone may claim each once
    const applied = id(ACHIEVEMENTS, 'Applied Science'); // own 2 Technologies, 3 LP
    s.achievements.revealed = [applied];
    s.players[0]!.assets.technologies.push(TECHNOLOGIES[0]!.id, TECHNOLOGIES[6]!.id); // RD-100: Applied Science needs 2
    s.players[1]!.assets.technologies.push(TECHNOLOGIES[1]!.id, TECHNOLOGIES[7]!.id);
    s = applyAll(s, [gateCw(), pass]);
    expect(P(s, 0).legacyPoints).toBe(3 + 2);
    expect(s.achievements.claims[applied]).toEqual([0]);
    s = applyAll(s, [gateCw(), pass]);
    expect(P(s, 1).legacyPoints).toBe(3);
    s = applyAll(s, [gateCw(), pass]);
    expect(P(s, 0).legacyPoints).toBe(5);
    expect(s.achievements.claims[applied]).toEqual([0, 1]);
  });

  it('RD-56 open cards: the claimant takes the Achievement; its place refills at the next round start', () => {
    let s = setupGame();
    s.config.achievementMode = 'openCards';
    s.config.achievementDisplaySize = 2;
    const applied = id(ACHIEVEMENTS, 'Applied Science'); // own 2 Technologies, 3 LP
    const other = ACHIEVEMENTS.find((a) => a.id !== applied && a.type === 'ambitious')!.id;
    const next = ACHIEVEMENTS.find((a) => a.id !== applied && a.id !== other)!.id;
    s.achievements = { revealed: [applied, other], claims: {}, deck: [next] };
    s.players[0]!.assets.technologies.push(TECHNOLOGIES[0]!.id, TECHNOLOGIES[6]!.id); // RD-100: Applied Science needs 2
    s.players[1]!.assets.technologies.push(TECHNOLOGIES[1]!.id, TECHNOLOGIES[7]!.id);
    s = applyAll(s, [gateCw(), pass]); // P0 claims and takes it
    expect(P(s, 0).legacyPoints).toBe(3);
    expect(s.achievements.revealed).toEqual([other]);
    expect(s.achievements.claims[applied]).toEqual([0]);
    s = applyAll(s, [gateCw(), pass]); // P1 meets it too, but the card is gone; round 2 starts → refill
    expect(P(s, 1).legacyPoints).toBe(0);
    expect(s.achievements.revealed).toEqual([other, next]);
    expect(s.achievements.deck).toEqual([]);
  });
});

describe('Research Agendas', () => {
  it('M5 Scientific Council offers Agendas; at the limit the player chooses which one to return (RD-96)', () => {
    const s0 = setupGame();
    s0.config.maxActiveAgendas = 2;
    s0.players[0]!.assets.agendas = ['AGD-01', 'AGD-02'];
    placeWorker(s0, 'p0-scientist-1', 'P4.1'); // P4 base γ → after 1 notch at δ, where M5 (base δ, RD-69) sits
    let s = applyAll(s0, [gateCw(), moveTo('p0-scientist-1', 'M5.1')]); // Scientist preferred → 3 cards
    expect(s.turn.pending!.kind).toBe('keepAgenda');
    expect(s.turn.pending!.options).toHaveLength(3);
    expect(s.turn.pending!.optional).toBe(true);
    const pick = s.turn.pending!.options[1]!;
    expect(applyCommand(s, { type: 'DECIDE', cardId: pick }).ok).toBe(false); // must choose
    s = applyAll(s, [{ type: 'DECIDE', cardId: pick, replace: 'AGD-02' }]);
    expect(P(s, 0).assets.agendas).toEqual(['AGD-01', pick]);
    expect(s.supply.agendaDeck.includes('AGD-02')).toBe(true);
  });

  it('threshold and per-unit scoring (incl. the spec example: 15 LP with ≥5 TF)', () => {
    const s = setupGame();
    const embrace = getAgenda(id(AGENDAS, 'Embrace the Fracture'));
    expect(agendaScore(s, 0, embrace)).toBe(0);
    s.players[0]!.inventory.tf = 5;
    expect(agendaScore(s, 0, embrace)).toBe(15);
    const cabinet = getAgenda(id(AGENDAS, 'Cabinet of Curiosities')); // 2 per distinct Artifact type, max 10
    for (const type of ['records', 'tools', 'samples']) s.players[0]!.assets.artifacts.push(ARTIFACTS.find((a) => a.type === type)!.id);
    expect(agendaScore(s, 0, cabinet)).toBe(6);
  });

  it('score breakdown: projects + achievements + agendas + other − TF penalty', () => {
    const s = setupGame();
    s.players[0]!.assets.agendas = [id(AGENDAS, 'Embrace the Fracture')];
    s.players[0]!.inventory.tf = 5;
    s.players[0]!.legacyPoints = 4;
    expect(scoreBreakdown(s, 0)).toEqual({ projects: 0, achievements: 0, agendas: 15, other: 4, tfPenalty: 5, total: 14 });
  });
});
