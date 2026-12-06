import { describe, expect, it } from 'vitest';
import { MASTERIES } from '../data/phase4Cards';
import { ARTIFACTS, FACILITIES, PROJECTS, TECHNOLOGIES, getEnhancement } from '../data/cards';
import { roomFor } from '../engine/CardLimits';
import { createGame } from '../engine/GameEngine';
import { cardSpotsFor } from '../engine/LabCardEngine';
import { applyCommand } from '../engine/TurnEngine';
import type { GameState } from '../types/game';

const rich = { materials: 30, knowledge: 30, credits: 30, energy: 30, tf: 0 };

function game(): GameState {
  const s = createGame({ seed: 'limits', players: [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }] });
  const p = s.players[0]!;
  p.inventory = { ...rich };
  p.assets.hand = [];
  p.assets.artifacts = [...new Set(ARTIFACTS.map((a) => a.type))].map((t) => ARTIFACTS.find((a) => a.type === t)!.id); // one of each
  return s;
}
const techOf = (type: string, k = 0) => TECHNOLOGIES.filter((t) => t.type === type)[k]!;
const play = (s: GameState, cardId: string, replace?: string) => {
  s.players[0]!.assets.hand!.push({ id: cardId, discount: 0 });
  return applyCommand(s, replace ? { type: 'PLAY_FROM_HAND', cardId, replace } : { type: 'PLAY_FROM_HAND', cardId });
};

/** RD-90 / RD-99: one card per type of Artifact, Technology, Facility and Project; workers no longer limit cards. */
describe('RD-90 card limits', () => {
  it('a Technology of a type you own replaces it — only when the player names it (RD-96); the old one goes to the deck bottom', () => {
    const s = game();
    const a = techOf('energy', 0);
    const b = techOf('energy', 1);
    s.players[0]!.assets.technologies = [a.id];
    expect(roomFor(s, 0, b.id)).toEqual({ ok: true, replace: [a.id], reason: null });
    expect(play(structuredClone(s), b.id).ok).toBe(false); // never swapped without asking
    const r = play(s, b.id, a.id);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.players[0]!.assets.technologies).toEqual([b.id]);
    expect(r.state.supply.technologyDeck.at(-1)).toBe(a.id);
    expect(r.state.log.at(-1)!.text).toMatch(/gave up/);
  });

  it('RD-99: the number of Engineers does not limit Technologies — five types, one each', () => {
    const s = game();
    const types = ['energy', 'computation', 'fabrication', 'medicine'];
    s.players[0]!.assets.technologies = types.map((t) => techOf(t).id); // four Technologies, one Engineer
    expect(roomFor(s, 0, techOf('chronometry').id)).toEqual({ ok: true, replace: [], reason: null });
    const r = play(s, techOf('chronometry').id);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state.players[0]!.assets.technologies).toHaveLength(5);
  });

  it('a card with a worker on it cannot be given up', () => {
    const s = game();
    const [a, b] = [techOf('energy', 0), techOf('energy', 1)];
    s.players[0]!.assets.technologies = [a.id];
    s.workers.find((w) => w.owner === 0 && w.profession === 'engineer')!.location = { zone: 'lab-card', cardId: a.id };
    const room = roomFor(s, 0, b.id);
    expect(room.ok).toBe(false);
    expect(room.reason).toMatch(/worker is on it/);
  });

  it('Facilities and Projects follow the same rules; a completed Project still holds its type', () => {
    const s = game();
    const f = FACILITIES.filter((x) => x.type === 'power');
    s.players[0]!.assets.facilities = [{ id: f[0]!.id, level: 2 }];
    expect(roomFor(s, 0, f[1]!.id).replace).toEqual([f[0]!.id]);
    const done = PROJECTS.filter((p) => p.type === 'quantum');
    const next = PROJECTS.find((p) => p.type === 'biological')!;
    s.players[0]!.assets.projects = [{ id: done[0]!.id, stage: 4 }];
    expect(roomFor(s, 0, next.id).replace).toEqual([]); // RD-99: one Scientist is no limit
    expect(roomFor(s, 0, done[1]!.id).replace).toEqual([done[0]!.id]);
  });

  it('Artifacts: one of each type; a bonus Artifact of an owned type replaces the old one', () => {
    const s = game();
    const owned = s.players[0]!.assets.artifacts[0]!;
    const sameType = ARTIFACTS.find((a) => a.type === ARTIFACTS.find((x) => x.id === owned)!.type && a.id !== owned)!;
    expect(roomFor(s, 0, sameType.id).replace).toEqual([owned]);
  });

  it('RD-99: Masteries are not limited by Chronomancers', () => {
    const s = game();
    s.players[0]!.assets.masteries = [{ id: 'MAS-01', charges: 1 }];
    expect(roomFor(s, 0, 'MAS-02').replace).toEqual([]);
  });

  it('RD-99: installed Enhancements are not limited by Explorers', () => {
    const s = game();
    const p = s.players[0]!;
    const explorer = s.workers.find((w) => w.owner === 0 && w.profession === 'explorer')!;
    const before = cardSpotsFor(s, explorer).filter((o) => o.mode === 'install');
    expect(before.length).toBeGreaterThan(0);
    p.gateWheel.enhancements[0] = before[0]!.cardId; // one Explorer, one tile installed
    const after = cardSpotsFor(s, explorer).filter((o) => o.mode === 'install');
    const wheelOf = (id: string) => (getEnhancement(id).type === 'gate' ? p.gateWheel : p.professionWheel);
    expect(after.some((o) => !wheelOf(o.cardId).enhancements[o.sector!])).toBe(true); // empty sectors still open
  });

  it('Projects: five different active Projects with one Scientist; never two of one type', () => {
    const s = game();
    const pick = (type: string, k = 0) => PROJECTS.filter((p) => p.type === type)[k]!;
    // Own every Facility type, so any Project can start.
    s.players[0]!.assets.facilities = [...new Set(FACILITIES.map((f) => f.type))].map((t) => ({ id: FACILITIES.find((f) => f.type === t)!.id, level: 1 }));
    let st = s;
    for (const type of ['mechanical', 'quantum', 'temporal', 'biological', 'structural']) {
      const r = play(st, pick(type).id);
      expect(r.ok, type).toBe(true);
      if (r.ok) st = r.state;
    }
    expect(st.players[0]!.assets.projects.map((p) => p.stage)).toEqual([1, 1, 1, 1, 1]); // five active at once
    expect(roomFor(st, 0, pick('quantum', 1).id).replace).toEqual([pick('quantum').id]);
  });

  it('can be switched off', () => {
    const s = game();
    s.config.cardLimits = false;
    s.players[0]!.assets.technologies = [techOf('energy', 0).id];
    expect(roomFor(s, 0, techOf('energy', 1).id).replace).toEqual([]);
  });
});

/** RD-102: at most 5 Temporal Masteries; a 6th means giving one up — never one a Chronomancer stands on. */
describe('RD-102 Mastery limit', () => {
  const five = MASTERIES.slice(0, 5).map((m) => ({ id: m.id, charges: 1 }));
  const sixth = MASTERIES[5]!.id;
  it('up to 4 owned: room without giving one up', () => {
    const s = game();
    s.players[0]!.assets.masteries = five.slice(0, 4);
    expect(roomFor(s, 0, sixth)).toEqual({ ok: true, replace: [], reason: null });
  });
  it('5 owned: the player may give up any of them', () => {
    const s = game();
    s.players[0]!.assets.masteries = five;
    expect(roomFor(s, 0, sixth)).toEqual({ ok: true, replace: five.map((m) => m.id), reason: null });
  });
  it('a Mastery a Chronomancer stands on cannot be given up', () => {
    const s = game();
    s.players[0]!.assets.masteries = five;
    const w = s.workers.find((x) => x.owner === 0)!;
    w.location = { zone: 'lab-card', cardId: five[0]!.id };
    expect(roomFor(s, 0, sixth).replace).not.toContain(five[0]!.id);
    for (const m of five.slice(1)) s.workers.filter((x) => x.owner === 0 && x !== w)[five.indexOf(m) - 1]!.location = { zone: 'lab-card', cardId: m.id };
    expect(roomFor(s, 0, sixth).ok).toBe(false);
  });
});
