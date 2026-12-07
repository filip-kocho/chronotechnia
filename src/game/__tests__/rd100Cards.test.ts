import { agendaScore } from '../engine/ObjectiveEngine';
import { AGENDAS as AGD_ALL } from '../data/phase4Cards';
import { MASTERIES as MAS_ALL, MAX_MASTERY_CHARGES } from '../data/phase4Cards';
import { masteryCapacityOf } from '../engine/PassiveEngine';
import { createGame as newGame } from '../engine/GameEngine';
import { describe, expect, it } from 'vitest';
import { AGENDAS, ARTIFACTS, FACILITIES, MASTERIES, PROJECTS, TECHNOLOGIES } from '../data/cards';
import { effectsText } from '../../components/cards/cardText';
import { defaultTrTarget } from '../rules/config';
import type { Effect } from '../types/cards';
import { FACILITIES as FAC_ALL, PROJECTS as PRJ_ALL, TECHNOLOGIES as TEC_ALL } from '../data/cards';

const lpOf = (es: Effect[]) => es.reduce((n, e) => n + (e.op === 'lp' ? e.amount : 0), 0);
/** RD-101: the five Technology groups. */
const GROUP: Record<string, string> = {
  freeNotch: 'wheels', collectBonus: 'wheels', collectNext: 'wheels',
  exchange: 'exchange',
  returnBonus: 'track', deployBonus: 'track',
  cardSpotBonus: 'cardSpots', cardSpotDiscount: 'cardSpots',
  capacity: 'capacity',
};

/** RD-100 (designer corrections 2026-12-06). */
describe('RD-100 card corrections', () => {
  it('ART-12: 1 Materials per Artifact, no maximum', () => {
    expect(effectsText(ARTIFACTS.find((a) => a.id === 'ART-12')!.discovery)).toBe('▲1M per Artifact');
  });

  it('Technologies: activation also gains 1 / 2 / 3 LP for 1 / 2 / 3 required Artifacts', () => {
    for (const t of TECHNOLOGIES) expect(lpOf(t.activation.effects), t.name).toBeGreaterThanOrEqual(t.requires.length);
    for (const t of TECHNOLOGIES) expect(t.activation.effects.at(-1)).toEqual({ op: 'lp', amount: t.requires.length });
  });

  it('Facilities: Level I +1/2/3 LP, upgrade +1/2/3 LP, Level II +3/4/5 LP', () => {
    for (const f of FACILITIES) {
      const n = f.requires.length;
      expect(f.level1.effects.at(-1)).toEqual({ op: 'lp', amount: n });
      expect(f.upgradeEffects).toEqual([{ op: 'lp', amount: n }]);
      expect(f.level2.effects.at(-1)).toEqual({ op: 'lp', amount: n + 2 });
    }
  });

  it('Projects: stages pay a cost and gain only LP (1/2/4, 2/3/5, 3/4/7); TR stays', () => {
    const table: Record<number, number[]> = { 1: [1, 2, 4], 2: [2, 3, 5], 3: [3, 4, 7] };
    for (const p of PROJECTS) {
      const stages = [p.stages.research, p.stages.implementation, p.stages.completion];
      expect(stages.map((s) => s.effects)).toEqual(table[p.requires.length]!.map((amount) => [{ op: 'lp', amount }]));
      expect(p.lp).toBe(table[p.requires.length]!.reduce((a, b) => a + b));
      expect(p.tr).toBe(p.requires.length);
    }
  });

  it('Agendas have no maximum — except Wealthy Patrons (RD-108)', () => {
    for (const a of AGENDAS) if (a.name !== 'Wealthy Patrons') expect(a.scoring, a.name).not.toHaveProperty('max');
  });

  it('abilities follow their themes: Technologies the player board, Facilities main actions, Masteries time', () => {
    for (const t of TECHNOLOGIES) {
      expect(GROUP[t.learned.kind], t.name).toBeDefined();
      if (t.learned.kind === 'freeNotch') expect(t.learned.mechanism).not.toBe('future');
    }
    for (const f of FACILITIES) expect(['actionBonus', 'discount'], f.name).toContain(f.advanced.kind);
    for (const m of MASTERIES) {
      expect(['actionBonus', 'returnBonus'], m.name).not.toContain(m.hook?.kind);
      if (m.hook?.kind === 'freeNotch') expect(m.hook.mechanism).toBe('future');
      for (const e of [...(m.effects ?? []), ...(m.hook && 'effects' in m.hook ? m.hook.effects : [])])
        expect(e.op === 'gain' && Object.entries(e.pile).some(([k, v]) => k !== 'tf' && v), m.name).toBe(false);
    }
  });

  it('RD-101: 30 different Technology abilities, six in each group', () => {
    const keys = TECHNOLOGIES.map((t) => JSON.stringify(t.learned));
    expect(new Set(keys).size).toBe(30);
    const count: Record<string, number> = {};
    for (const t of TECHNOLOGIES) count[GROUP[t.learned.kind]!] = (count[GROUP[t.learned.kind]!] ?? 0) + 1;
    expect(count).toEqual({ wheels: 6, exchange: 6, track: 6, cardSpots: 6, capacity: 6 });
  });

  it('RD-101: no "max" on Facility operations; no Project initiation TF; some Project stages discard TF', () => {
    for (const f of FACILITIES) for (const e of [...f.level1.effects, ...f.level2.effects]) expect(e, f.name).not.toHaveProperty('max');
    for (const p of PROJECTS) expect(p.initiation).toEqual([]);
    expect(PROJECTS.filter((p) => Object.values(p.stages).some((st) => (st.cost.tf ?? 0) > 0)).length).toBeGreaterThan(5);
  });

  it('RD-101: no Mastery changes TR; Masteries spend or discard Fractures', () => {
    for (const m of MASTERIES) for (const e of [...(m.effects ?? []), ...(m.hook && 'effects' in m.hook ? m.hook.effects : [])]) expect(e.op, m.name).not.toBe('tr');
    expect(MASTERIES.find((m) => m.id === 'MAS-13')!.effects).toEqual([{ op: 'tfToLp', max: 3 }]);
  });

  it('TR target is 5 per player', () => {
    expect([2, 3, 4].map(defaultTrTarget)).toEqual([10, 15, 20]);
  });
});

describe('RD-101 Technology abilities in play', () => {
  it('capacity: hand +1, Masteries +1 charge, one more card seen at the Future', async () => {
    const { setupGame } = await import('./helpers');
    const { handLimitOf, masteryCapacityOf, capacityBonus } = await import('../engine/PassiveEngine');
    const s = setupGame();
    const tech = (name: string) => TECHNOLOGIES.find((t) => t.name === name)!.id;
    s.players[0]!.assets.technologies.push(tech('Quantum Annealer'), tech('Zero-Point Tap'), tech('Oracle Network'));
    expect(handLimitOf(s, 0)).toBe(s.config.handLimit + 1);
    expect(masteryCapacityOf(s, 0, 2)).toBe(3);
    expect(capacityBonus(s, 0, 'projectDraw')).toBe(1);
  });

  it('exchange: a new 1 → 1 route (Credits → Energy)', async () => {
    const { setupGame } = await import('./helpers');
    const { applyCommand } = await import('../engine/TurnEngine');
    const s = setupGame();
    s.config.freeRotation = true;
    expect(applyCommand(s, { type: 'EXCHANGE', give: 'credits', get: 'energy' }).ok).toBe(false);
    s.players[0]!.assets.technologies.push(TECHNOLOGIES.find((t) => t.name === 'Tidal Dynamo')!.id);
    const r = applyCommand(s, { type: 'EXCHANGE', give: 'credits', get: 'energy' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state.players[0]!.inventory.energy).toBe(s.players[0]!.inventory.energy + 1);
  });

  it('Paradox Loan (MAS-13): discard up to 3 TF for 1 LP each', async () => {
    const { setupGame } = await import('./helpers');
    const { applyCommand } = await import('../engine/TurnEngine');
    const s = setupGame();
    s.players[0]!.inventory.tf = 2;
    s.players[0]!.assets.masteries.push({ id: 'MAS-13', charges: 1 });
    const r = applyCommand(s, { type: 'USE_MASTERY', cardId: 'MAS-13' });
    expect(r.ok).toBe(true);
    if (r.ok) expect([r.state.players[0]!.inventory.tf, r.state.players[0]!.legacyPoints]).toEqual([0, 2]);
  });
});

/** RD-103: card prices are three times the base (TF in a stage cost excepted). */
describe('RD-103 tripled card prices', () => {
  const sum = (p: Partial<Record<string, number>>) => ['materials', 'knowledge', 'credits', 'energy'].reduce((n, k) => n + (p[k] ?? 0), 0);
  it('every Technology, Facility and Project stage resource cost is a multiple of 3', () => {
    for (const t of TEC_ALL) expect(sum(t.cost) % 3).toBe(0);
    for (const f of FAC_ALL) { expect(sum(f.cost) % 3).toBe(0); expect(sum(f.upgradeCost) % 3).toBe(0); }
    for (const p of PRJ_ALL) for (const st of Object.values(p.stages)) expect(sum(st.cost) % 3).toBe(0);
  });
  it('TF in stage costs is not tripled', () => {
    expect(Math.max(...PRJ_ALL.flatMap((p) => Object.values(p.stages).map((st) => st.cost.tf ?? 0)))).toBeLessThanOrEqual(2);
  });
});

/** RD-107: a Temporal Mastery holds at most 3 charges, Technology bonus included. */
describe('RD-107 Mastery charges', () => {
  it('no Mastery has a capacity above 3', () => {
    expect(MAX_MASTERY_CHARGES).toBe(3);
    for (const m of MAS_ALL) expect(m.capacity).toBeLessThanOrEqual(3);
  });
  it('the +1 charge Technology never lifts a Mastery above 3', () => {
    const s = newGame({ seed: 'charges', players: [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }] });
    const tech = TEC_ALL.find((t) => (t.learned as { kind: string; what?: string }).kind === 'capacity' && (t.learned as { what?: string }).what === 'masteryCharges')!;
    s.players[0]!.assets.technologies = [tech.id];
    expect(masteryCapacityOf(s, 0, 3)).toBe(3);
    expect(masteryCapacityOf(s, 0, 2)).toBe(3);
    expect(masteryCapacityOf(s, 0, 1)).toBe(2);
  });
});

/** RD-108: Wealthy Patrons scores 1 LP per resource, at most 15. */
describe('RD-108 Wealthy Patrons', () => {
  it('stops at 15 LP', () => {
    const s = newGame({ seed: 'patrons', players: [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }] });
    const card = AGD_ALL.find((a) => a.name === 'Wealthy Patrons')!;
    s.players[0]!.inventory = { materials: 3, knowledge: 3, credits: 3, energy: 3, tf: 0 };
    expect(agendaScore(s, 0, card)).toBe(12);
    s.players[0]!.inventory = { materials: 900, knowledge: 900, credits: 900, energy: 900, tf: 0 };
    expect(agendaScore(s, 0, card)).toBe(15);
  });
});
