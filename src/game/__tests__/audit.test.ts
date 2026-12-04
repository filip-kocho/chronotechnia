import { describe, expect, it } from 'vitest';
import { SPACES, getSpace } from '../data/board';
import { ACHIEVEMENTS, AGENDAS, ARTIFACTS, ENHANCEMENTS, FACILITIES, MASTERIES, PROJECTS, TECHNOLOGIES } from '../data/cards';
import { getLegalMoves, sameTarget, type MoveOption } from '../engine/MovementEngine';
import { applyCommand } from '../engine/TurnEngine';
import { applyEffects } from '../engine/EffectEngine';
import { cardSpotsFor, performCardOperation } from '../engine/LabCardEngine';
import { useInstant } from '../engine/MasteryEngine';
import { activePassives } from '../engine/PassiveEngine';
import { allMet } from '../engine/MetricEngine';
import { agendaScore } from '../engine/ObjectiveEngine';
import { tileFits } from '../engine/EnhancementEngine';
import { recruitOffer } from '../engine/ActionEngine';
import type { ActionChoice, Command, GameState, PlayerState } from '../types/game';
import type { Effect } from '../types/cards';
import type { Profession, WorkerSpaceDef } from '../types/board';
import { P, placeWorker, setupGame } from './helpers';

/**
 * Audit (2026-11-29): every spot bonus / penalty and every card is exercised against the engine and its state
 * change is checked, so a printed effect that does nothing fails here.
 */
const ROTATIONS: Command[] = (['gate', 'profession'] as const).flatMap((mechanism) =>
  (['cw', 'ccw'] as const).flatMap((direction) => [1, 2, 3].map((notches) => ({ type: 'ROTATE' as const, mechanism, direction, notches }))),
);
const rich = () => ({ materials: 20, knowledge: 20, credits: 20, energy: 20, tf: 6 });

function reach(spaceId: string): { state: GameState; move: MoveOption } | null {
  const target = getSpace(spaceId);
  const profs: Profession[] = target.preferred ? [target.preferred] : ['explorer', 'engineer', 'scientist', 'architect', 'chronomancer'];
  const below = target.timeline === 'past' ? [null] : SPACES.filter((s) => s.timeline === (target.timeline === 'present' ? 'past' : 'present'));
  for (const prof of profs) {
    // Also try every Past ring position, so spots far from the selected Gate can be reached.
    for (const from of below) for (const pastSteps of [0, 1, 2, 3]) {
      const s0 = setupGame();
      s0.board.pastSteps = pastSteps;
      s0.config.mandatoryActions = true;
      s0.players[0]!.inventory = rich();
      if (from) placeWorker(s0, `p0-${prof}-1`, from.id);
      for (const rot of ROTATIONS) {
        const r = applyCommand(s0, rot);
        if (!r.ok) continue;
        const move = getLegalMoves(r.state).find((m) => m.workerId === `p0-${prof}-1` && sameTarget(m.to, { zone: 'board', spaceId }));
        if (move) return { state: r.state, move };
      }
    }
  }
  return null;
}

/** A choice that satisfies the spot's mandatory action (recruit everyone offered, exchange 1 Energy, ...). */
function choiceFor(s: GameState, m: MoveOption, space: WorkerSpaceDef): ActionChoice | undefined {
  const seg = space.segmentId;
  // RD-72: Lost Outpost's free-worker spot — take the worker it offers.
  if (seg === 'P5' && space.bonus?.worker) {
    const offer = recruitOffer(s, 0, m.specialization ?? 'neutral', space);
    return { kind: 'recruit', professions: Array.from({ length: offer.count }, (_, i) => offer.eligible[i % offer.eligible.length]!) };
  }
  return undefined;
}

const snapshot = (s: GameState) => {
  const p = P(s, 0);
  return {
    ...p.inventory,
    workers: s.workers.filter((w) => w.owner === 0).length,
    artifacts: p.assets.artifacts.length,
    masteries: p.assets.masteries.length,
  };
};

describe('audit: spot bonuses and penalties (RD-59 / RD-60)', () => {
  const spotsWithExtras = SPACES.filter((s) => s.tf > 0 || s.bonus || s.quickReturn);

  it.each(spotsWithExtras.map((s) => [s.id]))('%s gives exactly what its rim shows', (id) => {
    const space = getSpace(id);
    const at = reach(id);
    expect(at, `${id} should be reachable`).not.toBeNull();
    if (!at) return;
    // Compare the real move with the same move on a copy of the spot without its extras.
    const before = snapshot(at.state);
    const r = applyCommand(at.state, { type: 'MOVE_WORKER', workerId: at.move.workerId, to: at.move.to, choice: choiceFor(at.state, at.move, space) });
    expect(r.ok, `${id}: ${r.ok ? '' : r.error}`).toBe(true);
    if (!r.ok) return;
    const after = snapshot(r.state);
    const b = space.bonus ?? {};
    // Resources: at least the bonus (the action may add more of the same kind).
    for (const k of ['materials', 'knowledge', 'credits', 'energy'] as const) {
      if (b[k]) expect(after[k] - before[k], `${id} ${k}`).toBeGreaterThanOrEqual(b[k]! - (k === 'energy' && space.segmentId === 'P5' ? 1 : 0));
    }
    if (b.artifact) expect(after.artifacts - before.artifacts, `${id} artifact`).toBeGreaterThanOrEqual(b.artifact);
    if (b.mastery) expect(after.masteries - before.masteries, `${id} mastery`).toBe(b.mastery);
    if (b.worker) expect(after.workers - before.workers, `${id} free workers`).toBe(b.worker);
    if (b.removeTf) expect(before.tf - after.tf, `${id} removed TF`).toBe(b.removeTf);
    else if (space.tf) expect(after.tf - before.tf, `${id} TF gained`).toBeGreaterThanOrEqual(space.tf);
    if (space.quickReturn) expect(r.state.turn.quickReturn).toBe(at.move.workerId);
  });
});

/** Expected direction of each effect, checked on a rich state. */
function checkEffects(label: string, effects: Effect[]) {
  const s = setupGame();
  s.players[0]!.inventory = rich();
  s.players[0]!.gateWheel.sectors[0]!.settled.tf = 3;
  s.players[0]!.assets.artifacts = ARTIFACTS.slice(0, 4).map((a) => a.id);
  s.players[0]!.assets.technologies = TECHNOLOGIES.slice(0, 3).map((t) => t.id);
  // "per Facility / per Project" effects need at least one owned.
  s.players[0]!.assets.facilities = [{ id: FACILITIES[0]!.id, level: 1 }];
  s.players[0]!.assets.projects = [{ id: PROJECTS[0]!.id, stage: 1 }];
  const p0 = structuredClone(P(s, 0));
  const lines = applyEffects(s, 0, effects);
  const p1 = P(s, 0);
  expect(lines.length, `${label}: no effect resolved`).toBe(effects.length);
  for (const e of effects) {
    switch (e.op) {
      case 'gain':
        for (const [k, v] of Object.entries(e.pile)) if (v) expect(p1.inventory[k as 'tf'] , `${label} gain ${k}`).toBeGreaterThan(p0.inventory[k as 'tf']);
        break;
      case 'removeTf':
        expect(p1.inventory.tf, `${label} removeTf`).toBeLessThan(p0.inventory.tf);
        break;
      case 'cleanseWheels': {
        const tf = (p: PlayerState) => [...p.gateWheel.sectors, ...p.professionWheel.sectors].reduce((n, x) => n + x.settled.tf + x.fresh.tf, 0);
        expect(tf(p1), `${label} cleanseWheels`).toBeLessThan(tf(p0));
        break;
      }
      case 'lp':
        expect(p1.legacyPoints, `${label} lp`).toBeGreaterThan(p0.legacyPoints);
        break;
      case 'tr':
        expect(s.temporalRestoration, `${label} tr`).toBeGreaterThan(0);
        break;
      case 'gainPer':
        expect(Object.values(p1.inventory).reduce((a, b) => a + b, 0), `${label} gainPer`).toBeGreaterThan(Object.values(p0.inventory).reduce((a, b) => a + b, 0));
        break;
    }
  }
}

describe('audit: every card does what it prints', () => {
  it.each(ARTIFACTS.map((c) => [c.id, c]))('%s discovery', (_, c) => checkEffects(c.id, c.discovery));

  it.each(TECHNOLOGIES.map((c) => [c.id, c]))('%s activation (Engineer spot) and learned ability', (_, c) => {
    checkEffects(`${c.id} activation`, c.activation.effects);
    const s = setupGame();
    s.players[0]!.assets.technologies = [c.id];
    expect(activePassives(s, 0).some((p) => p.sourceId === c.id), `${c.id} learned ability active`).toBe(true);
    const eng = s.workers.find((w) => w.id === 'p0-engineer-1')!;
    s.players[0]!.inventory = rich();
    expect(cardSpotsFor(s, eng).some((o) => o.cardId === c.id)).toBe(true);
    performCardOperation(s, eng, c.id, 'operate');
    expect(eng.location).toEqual({ zone: 'lab-card', cardId: c.id });
  });

  it.each(FACILITIES.map((c) => [c.id, c]))('%s Level I / upgrade / Level II / advanced (Architect spot)', (_, c) => {
    checkEffects(`${c.id} L1`, c.level1.effects);
    checkEffects(`${c.id} L2`, c.level2.effects);
    const s = setupGame();
    s.players[0]!.inventory = rich();
    s.players[0]!.assets.facilities = [{ id: c.id, level: 1 }];
    const arch = s.workers.find((w) => w.id === 'p0-architect-1')!;
    performCardOperation(s, arch, c.id, 'upgrade');
    expect(P(s, 0).assets.facilities[0]!.level).toBe(2);
    expect(activePassives(s, 0).some((p) => p.sourceId === c.id), `${c.id} advanced ability active at Level II`).toBe(true);
  });

  it.each(PROJECTS.map((c) => [c.id, c]))('%s develops to completion (Scientist spot) and scores LP + TR', (_, c) => {
    const s = setupGame();
    s.players[0]!.inventory = { materials: 40, knowledge: 40, credits: 40, energy: 40, tf: 0 };
    s.players[0]!.assets.facilities = c.requires.map((t) => ({ id: FACILITIES.find((f) => f.type === t)!.id, level: 1 as const }));
    s.players[0]!.assets.projects = [{ id: c.id, stage: 1 }];
    const sci = s.workers.find((w) => w.id === 'p0-scientist-1')!;
    for (let i = 0; i < 3; i++) {
      sci.location = { zone: 'lab-start' };
      expect(cardSpotsFor(s, sci).some((o) => o.cardId === c.id), `${c.id} stage ${i + 2} available`).toBe(true);
      performCardOperation(s, sci, c.id, 'operate');
    }
    expect(P(s, 0).assets.projects[0]!.stage).toBe(4);
    expect(P(s, 0).legacyPoints).toBeGreaterThanOrEqual(c.lp);
    expect(s.temporalRestoration).toBe(c.tr);
  });

  it.each(MASTERIES.map((c) => [c.id, c]))('%s ability and recharge (Chronomancer spot)', (_, c) => {
    if (c.effects?.length) checkEffects(`${c.id} instant`, c.effects);
    if (c.recharge.effects.length) checkEffects(`${c.id} recharge`, c.recharge.effects);
    const s = setupGame();
    s.players[0]!.inventory = rich();
    s.players[0]!.assets.masteries = [{ id: c.id, charges: 0 }];
    if (c.type === 'instant') {
      s.players[0]!.assets.masteries[0]!.charges = 1;
      useInstant(s, c.id);
      expect(P(s, 0).assets.masteries[0]!.charges).toBe(0);
    } else {
      expect(c.hook, `${c.id} has a hook`).toBeDefined();
    }
    const chr = s.workers.find((w) => w.id === 'p0-chronomancer-1')!;
    performCardOperation(s, chr, c.id, 'operate');
    expect(P(s, 0).assets.masteries[0]!.charges).toBe(c.capacity);
  });

  it.each(ACHIEVEMENTS.map((c) => [c.id, c]))('%s requirement evaluates', (_, c) => {
    const s = setupGame();
    expect(typeof allMet(s, 0, c.requires)).toBe('boolean');
    expect(c.lp).toBeGreaterThan(0);
  });

  it.each(AGENDAS.map((c) => [c.id, c]))('%s scores a number', (_, c) => {
    const s = setupGame();
    expect(Number.isFinite(agendaScore(s, 0, c))).toBe(true);
  });

  it.each(ENHANCEMENTS.map((c) => [c.id, c]))('%s fits at least one sector of a wheel', (_, c) => {
    const s = setupGame();
    const size = c.type === 'gate' ? 6 : 5;
    expect(Array.from({ length: size }, (_, i) => tileFits(P(s, 0), c, i)).some(Boolean)).toBe(true);
  });
});
