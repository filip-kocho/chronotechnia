import { describe, expect, it } from 'vitest';
import { ARTIFACTS, FACILITIES, PROJECTS, TECHNOLOGIES, getCard, getTechnology } from '../data/cards';
import { ARTIFACT_TYPES, FACILITY_TYPES, PROJECT_TYPES, TECHNOLOGY_TYPES } from '../types/cards';
import { createGame } from '../engine/GameEngine';
import { decisionOptions } from '../engine/DecisionEngine';
import { getLegalMoves } from '../engine/MovementEngine';
import { discountedCost, missingRequirements } from '../engine/ScientificDependencyEngine';
import { applyAll, applyCommand } from '../engine/TurnEngine';
import { validateRotation } from '../engine/TurnEngine';
import type { Command, GameState } from '../types/game';
import { deserializeGame, serializeGame } from '../utils/serialization';
import { P, placeWorker, setupGame } from './helpers';

const gateCw1: Command = { type: 'ROTATE', mechanism: 'gate', direction: 'cw', notches: 1 };
const moveTo = (workerId: string, spaceId: string): Command => ({ type: 'MOVE_WORKER', workerId, to: { zone: 'board', spaceId } });
const decide = (cardId: string | null): Command => ({ type: 'DECIDE', cardId });

// ── Catalog ─────────────────────────────────────────────────────────────────
describe('card catalog', () => {
  // RD-90: 5 types × 6 cards in every science deck; each lower type required 12× (twice alone, every pair and triple once).
  const dependent = [
    { name: 'Technologies', cards: TECHNOLOGIES, own: TECHNOLOGY_TYPES, pred: ARTIFACT_TYPES as readonly string[], perPred: [12, 12] },
    { name: 'Facilities', cards: FACILITIES, own: FACILITY_TYPES, pred: TECHNOLOGY_TYPES as readonly string[], perPred: [12, 12] },
    { name: 'Projects', cards: PROJECTS, own: PROJECT_TYPES, pred: FACILITY_TYPES as readonly string[], perPred: [12, 12] },
  ];

  it('RD-90: every science deck has 5 types × 6 cards, unique ids and names', () => {
    for (const [cards, types] of [[ARTIFACTS, 5], [TECHNOLOGIES, 5], [FACILITIES, 5], [PROJECTS, 5]] as const) {
      expect(cards).toHaveLength(types * 6);
      expect(new Set(cards.map((c) => c.id)).size).toBe(cards.length);
      expect(new Set(cards.map((c) => c.name)).size).toBe(cards.length);
      const byType = new Map<string, number>();
      for (const c of cards) byType.set(c.type, (byType.get(c.type) ?? 0) + 1);
      expect([...byType.values()]).toEqual(Array(types).fill(6));
    }
  });

  for (const { name, cards, own, pred, perPred } of dependent) {
    it(`${name}: equal thirds of 1 / 2 / 3 requirements, no repeated type inside a requirement`, () => {
      const third = cards.length / 3;
      for (const n of [1, 2, 3]) expect(cards.filter((c) => c.requires.length === n)).toHaveLength(third);
      for (const c of cards) {
        expect(new Set(c.requires).size).toBe(c.requires.length);
        for (const r of c.requires) expect(pred).toContain(r);
      }
    });

    it(`${name}: every predecessor type required equally often (${perPred.join('–')}×) and every pair appears`, () => {
      for (const t of pred) {
        const n = cards.filter((c) => (c.requires as string[]).includes(t)).length;
        expect(n).toBeGreaterThanOrEqual(perPred[0]!);
        expect(n).toBeLessThanOrEqual(perPred[1]!);
      }
      for (const a of pred) for (const b of pred) {
        if (a >= b) continue;
        expect(cards.some((c) => (c.requires as string[]).includes(a) && (c.requires as string[]).includes(b))).toBe(true);
      }
      // RD-90: every pair and every triple appears exactly once as a requirement.
      const keys = cards.filter((c) => c.requires.length > 1).map((c) => [...c.requires].sort().join("+"));
      expect(new Set(keys).size).toBe(keys.length);
    });

    it(`${name}: each own type has two single, two pair and two triple cards`, () => {
      for (const t of own) {
        const sizes = cards.filter((c) => c.type === t).map((c) => c.requires.length).sort();
        expect(sizes).toEqual([1, 1, 2, 2, 3, 3]);
      }
    });
  }

  it('Facilities require Technology types only', () => {
    for (const f of FACILITIES) for (const r of f.requires) expect(TECHNOLOGY_TYPES as readonly string[]).toContain(r);
  });

  it('single-requirement cards are the cheapest of their type', () => {
    const total = (c: { cost: Record<string, number | undefined> }) => Object.values(c.cost).reduce<number>((a, b) => a + (b ?? 0), 0);
    for (const cards of [TECHNOLOGIES, FACILITIES]) {
      for (const c of cards) {
        const cheapest = Math.min(...cards.filter((x) => x.type === c.type).map(total));
        if (c.requires.length === 1) expect(total(c)).toBe(cheapest);
      }
    }
  });

  it('only a handful of Artifacts carry a Temporal Fracture', () => {
    const tf = ARTIFACTS.filter((a) => a.discovery.some((e) => e.op === 'gain' && (e.pile.tf ?? 0) > 0));
    expect(tf.length).toBeGreaterThan(0);
    expect(tf.length).toBeLessThanOrEqual(8);
  });
});

// ── Dependencies ────────────────────────────────────────────────────────────
describe('scientific dependencies', () => {
  it('ownership of any card of the required type satisfies a requirement', () => {
    const s = setupGame();
    const tech = TECHNOLOGIES.find((t) => t.requires.length === 2)!;
    const p = P(s, 0);
    expect(missingRequirements(p, tech)).toEqual(tech.requires);
    for (const type of tech.requires) p.assets.artifacts.push(ARTIFACTS.find((a) => a.type === type)!.id);
    expect(missingRequirements(p, tech)).toEqual([]);
  });

  it('discounts reduce the largest component first and never go negative', () => {
    expect(discountedCost({ knowledge: 3, materials: 1 }, 1)).toMatchObject({ knowledge: 2, materials: 1 });
    // Tie → Materials first: 2M2K → 1M2K → 1M1K → 0M1K
    expect(discountedCost({ knowledge: 2, materials: 2 }, 3)).toMatchObject({ knowledge: 1, materials: 0 });
    expect(discountedCost({ credits: 1 }, 5)).toMatchObject({ credits: 0 });
  });
});

// ── Card actions ────────────────────────────────────────────────────────────
describe('P1 Excavation', () => {
  it('preferred Explorer reveals 3 Artifacts, keeps 1 (discovery applied), rest go to the deck bottom', () => {
    let s = applyAll(setupGame(), [gateCw1, moveTo('p0-explorer-1', 'P1.1')]);
    expect(s.turn.phase).toBe('decide');
    const pending = s.turn.pending!;
    expect(pending.options).toHaveLength(3);
    expect(applyCommand(s, decide(null)).ok).toBe(false); // must keep one
    expect(applyCommand(s, { type: 'PASS_MOVEMENT' }).ok).toBe(false);
    const deckBefore = s.supply.artifactDeck.length;
    const keep = pending.options[0]!;
    s = applyAll(s, [decide(keep)]);
    expect(P(s, 0).assets.artifacts).toEqual([keep]);
    expect(s.supply.artifactDeck.length).toBe(deckBefore + 2);
    expect(s.supply.artifactDeck.slice(-2)).toEqual(pending.options.slice(1));
    expect(s.currentPlayer).toBe(1);
    expect(s.log.some((e) => e.kind === 'card' && e.text.includes(getCard(keep).name))).toBe(true);
  });

  it('neutral space reveals 1', () => {
    const s = applyAll(setupGame(), [gateCw1, moveTo('p0-explorer-1', 'P1.3')]); // P1.3 is the unmarked (neutral) space
    expect(s.turn.pending!.options).toHaveLength(1);
  });
});

/** P5 (base δ) is at α after one Gate notch, directly above M1 Research Institute. */
function atInstitute(profession: string, space: string, setup?: (s: GameState) => void): GameState {
  const s0 = setupGame();
  placeWorker(s0, `p0-${profession}-1`, 'P5.3');
  setup?.(s0);
  return applyAll(s0, [gateCw1, moveTo(`p0-${profession}-1`, space)]);
}

describe('M1 Research Institute (Technology market)', () => {
  it('offers the market; illegal without prerequisites; legal and discounted once Artifacts are owned', () => {
    const s = atInstitute('engineer', 'M1.1', (g) => {
      g.players[0]!.inventory = { materials: 30, knowledge: 30, credits: 30, energy: 30, tf: 0 };
    });
    expect(s.turn.pending!.options).toEqual(s.supply.technologyMarket);
    expect(s.turn.pending!.discount).toBe(2); // preferred
    expect(decisionOptions(s).every((o) => !o.legal)).toBe(true);
    // Give the needed Artifact types and retry the same decision.
    const target = getTechnology(s.turn.pending!.options[0]!);
    for (const t of target.requires) s.players[0]!.assets.artifacts.push(ARTIFACTS.find((a) => a.type === t)!.id);
    const opt = decisionOptions(s).find((o) => o.cardId === target.id)!;
    expect(opt.legal).toBe(true);
    // RD-53: the preferred discount (2) applies to any resource of the cost.
    const sum = (c: Partial<Record<string, number>>) => ['materials', 'knowledge', 'credits', 'energy'].reduce((n, k) => n + (c[k] ?? 0), 0);
    expect(sum(target.cost) - sum(opt.cost)).toBe(Math.min(2, sum(target.cost)));
    const marketBefore = [...s.supply.technologyMarket];
    const next = applyAll(s, [decide(target.id)]);
    expect(P(next, 0).assets.technologies).toEqual([target.id]);
    expect(P(next, 0).assets.artifacts.length).toBe(target.requires.length); // nothing consumed
    expect(next.supply.technologyMarket).toHaveLength(2); // RD-55: the place stays empty until the next round
    expect(next.supply.technologyMarket).not.toContain(target.id);
    expect(next.supply.technologyMarket.every((id) => marketBefore.includes(id))).toBe(true);
  });

  it('researching is optional', () => {
    const s = applyAll(atInstitute('engineer', 'M1.1'), [decide(null)]);
    expect(P(s, 0).assets.technologies).toEqual([]);
    expect(s.currentPlayer).toBe(1);
  });
});

describe('Future: Project acquisition', () => {
  it('draws by specialization from the space discipline and initiates the kept Project', () => {
    const s0 = setupGame();
    placeWorker(s0, 'p0-engineer-1', 'M1.1'); // M1 at α → F1.3 Mechanical (Engineer, RD-92)
    let s = applyAll(s0, [gateCw1, moveTo('p0-engineer-1', 'F1.3')]);
    const opts = s.turn.pending!.options;
    expect(opts).toHaveLength(3);
    for (const id of opts) expect(getCard(id).type).toBe('mechanical');
    s = applyAll(s, [decide(opts[1]!)]);
    expect(P(s, 0).assets.projects).toEqual([{ id: opts[1], stage: 1 }]);
    expect(s.supply.projectDecks.mechanical).toHaveLength(5);
  });
});

// ── Card worker spots ───────────────────────────────────────────────────────
function returning(profession: string, setup: (s: GameState) => void): GameState {
  const s0 = setupGame();
  placeWorker(s0, `p0-${profession}-1`, 'F2.1');
  setup(s0);
  return applyAll(s0, [gateCw1]);
}

describe('Lab card worker spots', () => {
  it('Engineer returning to a Technology resolves its activation and occupies the spot', () => {
    const tech = TECHNOLOGIES.find((t) => t.name === 'Galvanic Cells')!; // +3 Energy
    let s = returning('engineer', (g) => g.players[0]!.assets.technologies.push(tech.id));
    const opts = getLegalMoves(s).filter((m) => m.to.zone === 'lab-card');
    expect(opts).toHaveLength(1);
    s = applyAll(s, [{ type: 'MOVE_WORKER', workerId: 'p0-engineer-1', to: { zone: 'lab-card', cardId: tech.id, mode: 'operate' } }]);
    expect(P(s, 0).inventory.energy).toBe(2 + 3);
    expect(s.workers.find((w) => w.id === 'p0-engineer-1')!.location).toEqual({ zone: 'lab-card', cardId: tech.id });
  });

  it('Architect can operate or upgrade; Level II enables the advanced passive', () => {
    const fac = FACILITIES.find((f) => f.name === 'Salvage Yard')!; // L1 +3M, upgrade 6M 3C (RD-103: ×3), advanced +1M on P3
    let s = returning('architect', (g) => {
      g.players[0]!.assets.facilities.push({ id: fac.id, level: 1 });
      g.players[0]!.inventory = { materials: 6, knowledge: 0, credits: 4, energy: 0, tf: 0 };
    });
    const modes = getLegalMoves(s).filter((m) => m.to.zone === 'lab-card').map((m) => (m.to as { mode: string }).mode);
    expect(modes.sort()).toEqual(['operate', 'upgrade']);
    s = applyAll(s, [{ type: 'MOVE_WORKER', workerId: 'p0-architect-1', to: { zone: 'lab-card', cardId: fac.id, mode: 'upgrade' } }]);
    expect(P(s, 0).assets.facilities[0]!.level).toBe(2);
    expect(P(s, 0).inventory).toMatchObject({ materials: 0, credits: 1 });
  });

  it('Scientist develops a Project stage by stage (RD-81: Facility types only gate the start); each stage scores its LP, completion adds TR (RD-100)', () => {
    const proj = PROJECTS.find((p) => p.requires.length === 1)!;
    const fac = FACILITIES.find((f) => f.type === proj.requires[0])!;
    // Without the Facility: a started Project still develops (RD-81).
    const blocked = returning('scientist', (g) => {
      g.players[0]!.assets.projects.push({ id: proj.id, stage: 1 });
      g.players[0]!.inventory = { materials: 30, knowledge: 30, credits: 30, energy: 30, tf: 0 }; // RD-103: stage costs ×3
    });
    expect(getLegalMoves(blocked).some((m) => m.to.zone === 'lab-card')).toBe(true); // RD-81: started is enough

    let s = returning('scientist', (g) => {
      g.players[0]!.assets.projects.push({ id: proj.id, stage: 3 });
      g.players[0]!.assets.facilities.push({ id: fac.id, level: 1 });
      g.players[0]!.inventory = { materials: 30, knowledge: 30, credits: 30, energy: 30, tf: 0 };
    });
    s = applyAll(s, [{ type: 'MOVE_WORKER', workerId: 'p0-scientist-1', to: { zone: 'lab-card', cardId: proj.id, mode: 'operate' } }]);
    expect(P(s, 0).assets.projects[0]!.stage).toBe(4);
    expect(P(s, 0).legacyPoints).toBe(4); // RD-100: a 7-LP Project pays 1 / 2 / 4 — the completion stage gives 4
    expect(s.temporalRestoration).toBe(proj.tr);
    expect(s.log.some((e) => e.text.includes('COMPLETED'))).toBe(true);
  });

  it('an occupied card spot cannot be used again until its worker is redeployed', () => {
    const tech = TECHNOLOGIES[0]!;
    const s = returning('engineer', (g) => {
      g.players[0]!.assets.technologies.push(tech.id);
      g.workers.push({ id: 'p0-engineer-2', owner: 0, profession: 'engineer', location: { zone: 'lab-card', cardId: tech.id } });
    });
    expect(getLegalMoves(s).some((m) => m.to.zone === 'lab-card')).toBe(false);
  });

  it('unaffordable card operations are not offered, but resources collected on the same move count', () => {
    const tech = TECHNOLOGIES.find((t) => t.name === 'Quantum Annealer')!; // activation costs 2 Energy
    const poor = returning('engineer', (g) => {
      g.players[0]!.assets.technologies.push(tech.id);
      g.players[0]!.inventory.energy = 0;
    });
    expect(getLegalMoves(poor).some((m) => m.to.zone === 'lab-card')).toBe(false);
    const fed = returning('engineer', (g) => {
      g.players[0]!.assets.technologies.push(tech.id);
      g.players[0]!.inventory.energy = 0;
      g.board.portal.settled.energy = 2; // collected from the portal before the card action
    });
    expect(getLegalMoves(fed).some((m) => m.to.zone === 'lab-card')).toBe(true);
  });
});

// ── Passives ────────────────────────────────────────────────────────────────
describe('passive abilities', () => {
  const withTech = (name: string) => {
    const s = setupGame();
    s.players[0]!.assets.technologies.push(TECHNOLOGIES.find((t) => t.name === name)!.id);
    return s;
  };

  it('freeNotch waives the first paid notch', () => {
    const s = withTech('Steam Reclamation'); // freeNotch gate
    const check = validateRotation(s, 'gate', 'cw', 3);
    expect(check.ok && check.plan.cost.energy).toBe(1);
  });

  it('actionBonus (a Level II Facility, RD-100) adds to the timeline action', () => {
    const s = setupGame();
    s.players[0]!.assets.facilities.push({ id: FACILITIES.find((f) => f.name === 'Field Laboratory')!.id, level: 2 }); // +1 K on P4
    s.players[0]!.gateWheel.tiles = ['alpha', 'beta', 'gamma', 'delta', 'origin'];
    const r = applyAll(s, [gateCw1, moveTo('p0-explorer-1', 'P4.3')]);
    expect(P(r, 0).inventory.knowledge).toBe(2 + 2 + 1);
  });

  it('RD-100 exchangeRate: a Technology makes its exchange cost 1 instead of 2', () => {
    const s = withTech('Modular Assembly'); // 1 M → 1 C
    s.config.freeRotation = true;
    const before = { ...P(s, 0).inventory };
    const r = applyCommand(s, { type: 'EXCHANGE', give: 'materials', get: 'credits' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(P(r.state, 0).inventory.materials).toBe(before.materials - 1);
    expect(P(r.state, 0).inventory.credits).toBe(before.credits + 1);
    const k = applyCommand(s, { type: 'EXCHANGE', give: 'knowledge', get: 'credits' });
    if (k.ok) expect(P(k.state, 0).inventory.knowledge).toBe(before.knowledge - 2); // other exchanges unchanged
  });

  it('RD-100 cardSpotBonus: an Engineer taking a card spot also gains the bonus', () => {
    const tech = TECHNOLOGIES.find((t) => t.name === 'Solar Lattice')!; // Engineer card spot: +1 E
    const s = returning('engineer', (g) => {
      g.players[0]!.assets.technologies.push(tech.id);
      g.players[0]!.inventory = { materials: 9, knowledge: 9, credits: 9, energy: 0, tf: 0 };
    });
    const r = applyAll(s, [{ type: 'MOVE_WORKER', workerId: 'p0-engineer-1', to: { zone: 'lab-card', cardId: tech.id, mode: 'operate' } }]);
    expect(r.log.some((e) => e.text.includes('Card-spot bonus'))).toBe(true);
    expect(P(r, 0).legacyPoints).toBe(tech.requires.length); // RD-100: activation LP = required Artifact types
  });

  it('returnBonus adds to the profession-track reward', () => {
    const s = withTech('Alloy Casting'); // +1 M when an Explorer returns to its track
    placeWorker(s, 'p0-explorer-1', 'F2.1');
    const r = applyAll(s, [gateCw1, { type: 'MOVE_WORKER', workerId: 'p0-explorer-1', to: { zone: 'lab-return' } }]);
    expect(P(r, 0).inventory.materials).toBe(2 + 1 + 1);
  });
});

// ── Setup & persistence ─────────────────────────────────────────────────────
describe('card supply setup and saves', () => {
  const opts = { seed: 'decks', players: [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }] };

  it('deals 4-card markets and full decks deterministically', () => {
    const a = createGame(opts);
    expect(a.supply.technologyMarket).toHaveLength(3); // 2 players + 1 (RD-55)
    expect(a.supply.facilityMarket).toHaveLength(3);
    expect(a.supply.technologyDeck).toHaveLength(27);
    expect(a.supply.artifactDeck).toHaveLength(30);
    for (const d of PROJECT_TYPES) expect(a.supply.projectDecks[d]).toHaveLength(6);
    expect(createGame(opts).supply).toEqual(a.supply);
  });

  it('migrates a schema-1 save (no cards) to the current schema', () => {
    const s = JSON.parse(serializeGame(createGame(opts)));
    s.schemaVersion = 1;
    delete s.supply;
    for (const p of s.players) delete p.assets;
    delete s.turn.pending;
    const loaded = deserializeGame(JSON.stringify(s));
    expect(loaded.schemaVersion).toBe(4);
    expect(loaded.supply.technologyMarket).toHaveLength(3);
    expect(loaded.players[0]!.assets.artifacts).toEqual([]);
    expect(loaded.turn.pending).toBeNull();
  });
});

describe('RD-55 open market cards', () => {
  const two = [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }];
  const pass = { type: 'PASS_MOVEMENT' } as const;

  it('defaults scale with the player count: markets = players + 1, Agendas = 5 (RD-94), TR = 5 × players (RD-100)', () => {
    const s3 = createGame({ seed: 1, players: [...two, { name: 'C', color: '#f00' }] });
    expect(s3.supply.technologyMarket).toHaveLength(4);
    expect(s3.supply.facilityMarket).toHaveLength(4);
    expect(s3.config.maxActiveAgendas).toBe(5);
    expect(s3.config.trTarget).toBe(15);
    expect(s3.config).toMatchObject({ tfPenaltyPerFracture: 1, achievementFirstBonus: 0, passContamination: true });
  });

  it('a taken card leaves an empty place; markets refill up to their size at the start of each round', () => {
    const s0 = createGame({ seed: 'mk', players: two, config: { recalibrate: false } }); // passes advance the round
    // Simulate P0 taking a Technology and an Enhancement during round 1.
    const takenTech = s0.supply.technologyMarket.shift()!;
    s0.supply.enhancementMarket.shift();
    const afterP1 = applyAll(s0, [pass]);
    expect(afterP1.supply.technologyMarket).toHaveLength(2); // same round: the place stays empty
    expect(afterP1.supply.technologyMarket).not.toContain(takenTech);
    const s = applyAll(afterP1, [pass]); // round 2 begins
    expect(s.supply.technologyMarket).toHaveLength(3);
    expect(s.supply.technologyMarket.slice(0, 2)).toEqual(s0.supply.technologyMarket); // remaining cards stay
    expect(s.supply.facilityMarket).toEqual(s0.supply.facilityMarket); // full market untouched
    expect(s.supply.enhancementMarket).toHaveLength(3); // players + 1 (RD-56)
    expect(s.log.some((e) => e.text.includes('markets refilled with 2 new cards'))).toBe(true);
    const immediate = createGame({ seed: 'mk', players: two, config: { marketRefill: 'immediate', recalibrate: false } });
    immediate.supply.technologyMarket.shift();
    expect(applyAll(immediate, [pass]).supply.technologyMarket).toHaveLength(2); // only purchases refill at once
  });

  it('a player may pay 1 Credit per open card to replace a market on their turn', () => {
    const s0 = createGame({ seed: 'mk', players: two });
    s0.players[0]!.inventory.credits = 3;
    const old = [...s0.supply.facilityMarket];
    const r = applyCommand(s0, { type: 'REFRESH_MARKET', market: 'facility' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.players[0]!.inventory.credits).toBe(0);
    expect(r.state.supply.facilityMarket.some((id) => old.includes(id))).toBe(false);
    expect(r.state.currentPlayer).toBe(0); // not a turn of its own
    const poor = createGame({ seed: 'mk', players: two });
    poor.players[0]!.inventory.credits = 2;
    expect(applyCommand(poor, { type: 'REFRESH_MARKET', market: 'technology' }).ok).toBe(false);
    const off = createGame({ seed: 'mk', players: two, config: { marketRefreshCostPerCard: 0 } });
    expect(applyCommand(off, { type: 'REFRESH_MARKET', market: 'technology' }).ok).toBe(false);
    // With 2 cards left, it costs 2 Credits and replaces just those 2 (the empty place waits for the round start).
    const gap = createGame({ seed: 'mk', players: two });
    gap.players[0]!.inventory.credits = 2;
    gap.supply.technologyMarket.shift();
    const left = [...gap.supply.technologyMarket];
    const g = applyCommand(gap, { type: 'REFRESH_MARKET', market: 'technology' });
    expect(g.ok).toBe(true);
    if (!g.ok) return;
    expect(g.state.players[0]!.inventory.credits).toBe(0);
    expect(g.state.supply.technologyMarket).toHaveLength(2);
    expect(g.state.supply.technologyMarket.some((id) => left.includes(id))).toBe(false);
    expect(g.state.supply.technologyDeck.slice(-2)).toEqual(left);
  });

  it('refreshing during an M1 decision offers the new cards', () => {
    const s = atInstitute('engineer', 'M1.1', (g) => {
      g.players[0]!.inventory = { materials: 30, knowledge: 30, credits: 30, energy: 30, tf: 0 };
    });
    const r = applyCommand(s, { type: 'REFRESH_MARKET', market: 'technology' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state.turn.pending!.options).toEqual(r.state.supply.technologyMarket);
  });
});
