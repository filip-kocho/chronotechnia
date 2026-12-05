import { describe, expect, it } from 'vitest';
import { ARTIFACTS, FACILITIES, PROJECTS, TECHNOLOGIES, getEnhancement } from '../data/cards';
import { roomFor } from '../engine/CardLimits';
import { createGame } from '../engine/GameEngine';
import { cardSpotsFor } from '../engine/LabCardEngine';
import { applyCommand } from '../engine/TurnEngine';
import type { Profession } from '../types/board';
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
const addWorker = (s: GameState, profession: Profession, n: number) => {
  for (let i = 0; i < n; i++) s.workers.push({ id: `p0-${profession}-x${i}`, owner: 0, profession, location: { zone: 'lab-start' } });
};
const techOf = (type: string, k = 0) => TECHNOLOGIES.filter((t) => t.type === type)[k]!;
const play = (s: GameState, cardId: string, replace?: string) => {
  s.players[0]!.assets.hand!.push({ id: cardId, discount: 0 });
  return applyCommand(s, replace ? { type: 'PLAY_FROM_HAND', cardId, replace } : { type: 'PLAY_FROM_HAND', cardId });
};

/** RD-90 (designer ruling 2026-12-05): one card per type; no more cards than workers of the matching profession. */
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

  it('no more Technologies than Engineers: at the limit the player chooses which to give up', () => {
    const s = game();
    const [a, b, c] = [techOf('energy'), techOf('computation'), techOf('medicine')];
    s.players[0]!.assets.technologies = [a.id];
    // One Engineer: a new type still needs room — the only Technology is given up.
    expect(roomFor(s, 0, b.id).replace).toEqual([a.id]);
    addWorker(s, 'engineer', 1); // two Engineers
    expect(roomFor(s, 0, b.id).replace).toEqual([]);
    s.players[0]!.assets.technologies = [a.id, b.id];
    expect(roomFor(s, 0, c.id).replace).toEqual([a.id, b.id]);
    expect(play(structuredClone(s), c.id).ok).toBe(false); // a choice is needed
    const r = play(s, c.id, b.id);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state.players[0]!.assets.technologies).toEqual([a.id, c.id]);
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

  it('Facilities and Projects follow the same rules; completed Projects count', () => {
    const s = game();
    const f = FACILITIES.filter((x) => x.type === 'power');
    s.players[0]!.assets.facilities = [{ id: f[0]!.id, level: 2 }];
    expect(roomFor(s, 0, f[1]!.id).replace).toEqual([f[0]!.id]);
    const done = PROJECTS.find((p) => p.type === 'quantum')!;
    const next = PROJECTS.find((p) => p.type === 'biological')!;
    s.players[0]!.assets.projects = [{ id: done.id, stage: 4 }];
    expect(roomFor(s, 0, next.id).replace).toEqual([done.id]); // one Scientist, already used by a completed Project
  });

  it('Artifacts: one of each type; a bonus Artifact of an owned type replaces the old one', () => {
    const s = game();
    const owned = s.players[0]!.assets.artifacts[0]!;
    const sameType = ARTIFACTS.find((a) => a.type === ARTIFACTS.find((x) => x.id === owned)!.type && a.id !== owned)!;
    expect(roomFor(s, 0, sameType.id).replace).toEqual([owned]);
  });

  it('Masteries: no more than Chronomancers', () => {
    const s = game();
    s.players[0]!.assets.masteries = [{ id: 'MAS-01', charges: 1 }];
    expect(roomFor(s, 0, 'MAS-02').replace).toEqual(['MAS-01']);
    addWorker(s, 'chronomancer', 1);
    expect(roomFor(s, 0, 'MAS-02').replace).toEqual([]);
  });

  it('Enhancements: at the Explorer limit a tile can only replace one of your installed tiles', () => {
    const s = game();
    const p = s.players[0]!;
    const explorer = s.workers.find((w) => w.owner === 0 && w.profession === 'explorer')!;
    const before = cardSpotsFor(s, explorer).filter((o) => o.mode === 'install');
    expect(before.length).toBeGreaterThan(0);
    // One Explorer and one tile installed → only installs over an installed tile remain.
    p.gateWheel.enhancements[0] = before[0]!.cardId;
    const after = cardSpotsFor(s, explorer).filter((o) => o.mode === 'install');
    for (const o of after) {
      const wheel = getEnhancement(o.cardId).type === 'gate' ? p.gateWheel : p.professionWheel;
      expect(wheel.enhancements[o.sector!]).toBeTruthy();
    }
    expect(after.length).toBeLessThan(before.length);
  });

  it('Projects: several different active Projects with enough Scientists; never two of one type', () => {
    const s = game();
    addWorker(s, 'scientist', 2); // three Scientists
    const pick = (type: string, k = 0) => PROJECTS.filter((p) => p.type === type)[k]!;
    // Own every Facility type, so any Project can start.
    s.players[0]!.assets.facilities = [...new Set(FACILITIES.map((f) => f.type))].map((t) => ({ id: FACILITIES.find((f) => f.type === t)!.id, level: 1 }));
    addWorker(s, 'architect', 4);
    let st = s;
    for (const type of ['mechanical', 'quantum', 'temporal']) {
      const r = play(st, pick(type).id);
      expect(r.ok, type).toBe(true);
      if (r.ok) st = r.state;
    }
    expect(st.players[0]!.assets.projects.map((p) => p.stage)).toEqual([1, 1, 1]); // three active at once
    // A fourth needs a fourth Scientist: a choice of which to give up.
    expect(roomFor(st, 0, pick('biological').id).replace).toHaveLength(3);
    // A second Quantum replaces the first even with a spare Scientist.
    addWorker(st, 'scientist', 1);
    expect(roomFor(st, 0, pick('quantum', 1).id).replace).toEqual([pick('quantum').id]);
  });

  it('can be switched off', () => {
    const s = game();
    s.config.cardLimits = false;
    s.players[0]!.assets.technologies = [techOf('energy', 0).id];
    expect(roomFor(s, 0, techOf('energy', 1).id).replace).toEqual([]);
  });
});
