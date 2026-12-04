import { describe, expect, it } from 'vitest';
import { SPACES } from '../data/board';
import { assignPlayerColors, createGame } from '../engine/GameEngine';
import { spaceAllows } from '../engine/MovementEngine';
import { DEFAULT_CONFIG, MAX_PLAYERS, PLAYER_COLORS } from '../rules/config';
import { PROFESSIONS, type Profession } from '../types/board';
import { getSpace } from '../data/board';
import { getLegalMoves } from '../engine/MovementEngine';
import { applyAll, applyCommand } from '../engine/TurnEngine';
import type { Command, GameState } from '../types/game';
import { deserializeGame, serializeGame } from '../utils/serialization';

/** Designer rulings of 2026-11-25. */
describe('designer rulings', () => {
  const players = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `P${i}`, color: '#123456' }));

  it('2–4 players; 5 is refused', () => {
    expect(MAX_PLAYERS).toBe(4);
    expect(createGame({ seed: 1, players: players(4) }).players).toHaveLength(4);
    expect(() => createGame({ seed: 1, players: players(5) })).toThrow(/2–4/);
  });

  it('players are always red, blue, green and yellow, one colour each', () => {
    expect(createGame({ seed: 1, players: players(4) }).players.map((p) => p.color)).toEqual([...PLAYER_COLORS]);
    // A requested palette colour is honoured; duplicates and foreign colours fall back to free ones.
    expect(assignPlayerColors([PLAYER_COLORS[3], PLAYER_COLORS[3], '#fff'])).toEqual([PLAYER_COLORS[3], PLAYER_COLORS[0], PLAYER_COLORS[1]]);
  });

  it('a worker may only use spaces marked with its profession or unmarked spaces', () => {
    const cfg = { ...DEFAULT_CONFIG };
    for (const s of SPACES) {
      for (const p of PROFESSIONS) {
        const marked = !!(s.preferred || s.secondary);
        const expected = !marked || s.preferred === p || s.secondary === p;
        expect(spaceAllows(cfg, s, p), `${s.id} ${p}`).toBe(expected);
      }
    }
    // Every profession still has somewhere to go in every timeline.
    for (const tl of ['past', 'present', 'future'] as const) {
      for (const p of PROFESSIONS) expect(SPACES.some((s) => s.timeline === tl && spaceAllows(cfg, s, p))).toBe(true);
    }
  });

  it('saves from before the rulings keep their old movement rule and get palette colours', () => {
    const g = JSON.parse(serializeGame(createGame({ seed: 2, players: players(2) })));
    for (const cfg of [g.config, g.origin.config]) {
      delete cfg.spotRestriction;
      delete cfg.movementColumn;
      delete cfg.startingWorkerSpot;
    }
    g.players[0].color = '#d9a441';
    g.origin.players[0].color = '#d9a441';
    const s = deserializeGame(JSON.stringify(g));
    expect(s.config.spotRestriction).toBe('any');
    expect(s.origin!.config.spotRestriction).toBe('any');
    expect(s.config.movementColumn).toBe('any');
    expect(s.origin!.config.startingWorkerSpot).toBe('labEntrance');
    expect(s.players.every((p) => (PLAYER_COLORS as readonly string[]).includes(p.color))).toBe(true);
  });
});

describe('designer rulings 2026-11-26', () => {
  /** Real defaults; P0's next free CW notch selects α, Profession wheel sector 0 is `prof`. */
  function game(prof: 'explorer' | 'engineer'): GameState {
    // RD-51 rulings tested with the free pass they were written for (RD-63 is tested below).
    const s = createGame({ seed: 3, players: [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }], config: { recalibrate: false, freeRotation: false, freeNaturalNotches: 1 } });
    s.players[0]!.gateWheel.tiles = ['beta', 'gamma', 'delta', 'origin', 'alpha'];
    const rest = PROFESSIONS.filter((p) => p !== prof);
    s.players[0]!.professionWheel.tiles = [prof, ...rest];
    s.achievements.revealed = [];
    return s;
  }
  const add = (s: GameState, id: string, profession: Profession, spaceId: string) => {
    const sp = getSpace(spaceId);
    s.workers.push({ id, owner: 0, profession, location: { zone: 'board', timeline: sp.timeline, spaceId } });
  };
  const gateCw: Command = { type: 'ROTATE', mechanism: 'gate', direction: 'cw', notches: 1 };
  const targets = (s: GameState, workerId: string) =>
    getLegalMoves(s)
      .filter((m) => m.workerId === workerId)
      .map((m) => (m.to.zone === 'board' ? m.to.spaceId : m.to.zone));

  it('start: workers on spot 1 of their return tracks, one of each resource', () => {
    const s = createGame({ seed: 4, players: [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }] });
    expect(s.workers.every((w) => w.location.zone === 'lab-return' && w.location.spot === 0)).toBe(true);
    expect(s.players[0]!.inventory).toEqual({ materials: 1, knowledge: 1, credits: 1, energy: 1, tf: 0 });
  });

  it('deploy: only the selected profession, only into the selected Gate column', () => {
    const s = applyAll(game('explorer'), [gateCw]); // α + Explorer; Past ring +1 puts P5 (base δ) under α
    expect(new Set(getLegalMoves(s).map((m) => m.workerId))).toEqual(new Set(['p0-explorer-1']));
    expect(targets(s, 'p0-explorer-1')).toEqual(['P5.3', 'P5.4', 'P5.5']); // P5: Engineer, Architect, then neutral spots
  });

  it('Past → Present: only a worker of the selected profession standing in the selected column', () => {
    const s0 = game('explorer');
    add(s0, 'p0-explorer-in', 'explorer', 'P5.3'); // after the notch: α
    add(s0, 'p0-explorer-out', 'explorer', 'P3.3'); // after the notch: γ
    add(s0, 'p0-engineer-in', 'engineer', 'P5.4'); // α, but not the selected profession
    const s = applyAll(s0, [gateCw]);
    expect(targets(s, 'p0-explorer-in')).toEqual(['M1.3', 'M1.4']); // M1 under α; M1.1/M1.2 are Scientist/Engineer
    expect(targets(s, 'p0-explorer-out')).toEqual([]);
    expect(targets(s, 'p0-engineer-in')).toEqual([]);
  });

  it('Present → Future: only in the selected column; a Gate never allows Future → Lab', () => {
    const s0 = game('engineer');
    add(s0, 'p0-eng-present-in', 'engineer', 'M1.3'); // α
    add(s0, 'p0-eng-present-out', 'engineer', 'M2.3'); // β
    const s = applyAll(s0, [gateCw]);
    // RD-69: Mechanical (single sector) is in the α column — the Engineer's spot and the light purple spot.
    expect(targets(s, 'p0-eng-present-in')).toEqual(['F1.2', 'F1.3']);
    expect(targets(s, 'p0-eng-present-out')).toEqual([]);
    // Even a Future worker standing in the α column cannot return while α is selected.
    const s1 = game('engineer');
    add(s1, 'p0-eng-future', 'engineer', 'F1.1'); // α at Future step 0
    expect(targets(applyAll(s1, [gateCw]), 'p0-eng-future')).toEqual([]);
  });

  it('Origin ⊙ is the return sector: Future → Lab from any Future space, nothing else', () => {
    const s0 = game('engineer');
    s0.players[0]!.gateWheel.tiles = ['beta', 'gamma', 'delta', 'alpha', 'origin']; // next notch → ⊙
    add(s0, 'p0-eng-f2', 'engineer', 'F2.1');
    add(s0, 'p0-eng-f4', 'engineer', 'F3.1');
    add(s0, 'p0-exp-f3', 'explorer', 'F2.2'); // not the selected profession
    add(s0, 'p0-eng-present', 'engineer', 'M1.3');
    const s = applyAll(s0, [gateCw]);
    expect(targets(s, 'p0-eng-f2')).toContain('lab-return');
    expect(targets(s, 'p0-eng-f4')).toContain('lab-return');
    expect(targets(s, 'p0-exp-f3')).toEqual([]);
    expect(targets(s, 'p0-eng-present')).toEqual([]);
    expect(targets(s, 'p0-engineer-1')).toEqual([]); // no deployment through ⊙
    // In the Lab the returning worker may go to its return track or a card spot (player's choice).
    const r = applyAll(s, [{ type: 'MOVE_WORKER', workerId: 'p0-eng-f2', to: { zone: 'lab-return' } }]);
    expect(r.workers.find((w) => w.id === 'p0-eng-f2')!.location).toEqual({ zone: 'lab-return', spot: 1 }); // spot 1 holds the starting Engineer
  });

  it('RD-51: a turn is ONE wheel rotation and a move, or no rotation and a pass for +1 TF', () => {
    const s0 = game('explorer');
    // Pass without rotating: the passer takes a personal Fracture, and (RD-55, RD-08) 1 TF also lands
    // on the selected Gate sector, the selected Profession sector and the Future Portal.
    const passed = applyAll(s0, [{ type: 'PASS_MOVEMENT' }]);
    expect(passed.players[0]!.inventory.tf).toBe(1);
    expect(passed.currentPlayer).toBe(1);
    expect(passed.board.portal.settled.tf + passed.board.portal.fresh.tf).toBe(1);
    expect(passed.players[0]!.gateWheel.sectors.reduce((n, x) => n + x.settled.tf + x.fresh.tf, 0)).toBe(1);
    expect(passed.players[0]!.professionWheel.sectors.reduce((n, x) => n + x.settled.tf + x.fresh.tf, 0)).toBe(1);
    // After a rotation the worker must move: passing, or a second rotation, is refused.
    const rotated = applyAll(s0, [gateCw]);
    expect(applyCommand(rotated, { type: 'PASS_MOVEMENT' }).ok).toBe(false);
    expect(applyCommand(rotated, { type: 'ROTATE', mechanism: 'profession', direction: 'cw', notches: 1 }).ok).toBe(false);
  });

  it('RD-51: a rotation after which no worker can move is refused', () => {
    const s0 = game('explorer');
    s0.players[0]!.gateWheel.tiles = ['beta', 'gamma', 'delta', 'alpha', 'origin']; // next notch → ⊙, nobody in the Future
    const r = applyCommand(s0, gateCw);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/pass without rotating/);
    if (!r.ok) expect(r.error).toMatch(/⊙ Origin would be selected, where only Explorers in the Future can move/);
  });

  it('RD-51: the refusal says why — Profession wheel turned while ⊙ Origin stays selected', () => {
    const s0 = game('explorer');
    s0.players[0]!.gateWheel.tiles = ['origin', 'alpha', 'beta', 'gamma', 'delta'];
    const r = applyCommand(s0, { type: 'ROTATE', mechanism: 'profession', direction: 'cw', notches: 1 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/⊙ Origin would be selected/);
  });

  it('RD-51: the refusal names each action of the column, its Gate and what is missing', () => {
    const s0 = game('explorer');
    s0.players[0]!.inventory = { materials: 9, knowledge: 9, credits: 9, energy: 9, tf: 0 };
    // Every Explorer is on the board outside the next column, so turning the Gate finds nobody to move.
    for (const w of s0.workers) if (w.owner === 0) w.location = { zone: 'lab-card' } as never;
    s0.workers.find((w) => w.id === 'p0-explorer-1')!.location = { zone: 'board', timeline: 'present', spaceId: 'M3.3' };
    const r = applyCommand(s0, gateCw);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error).toMatch(/^No worker could move after this rotation [(]Gate . and Explorer selected[)]:/);
    expect(r.error).toMatch(/• Action [A-Z ]+ [(]Past[)] cannot be used on Gate .: none of your Explorers is available in the Lab[.]/);
    expect(r.error).toMatch(/• Action [A-Z ]+ [(]Present[)] cannot be used on Gate .: none of your Explorers stands in the Past/);
    expect(r.error).toContain('pass without rotating (+1 TF)');
  });
});

describe('ordered wheel layout (setup option)', () => {
  const players = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `P${i}`, color: '#888' }));
  it('turning each wheel in its natural direction meets the tiles in order', () => {
    const s = createGame({ seed: 7, players: players(2), config: { wheelLayout: 'ordered' } });
    let g = s;
    const gates: string[] = [];
    for (let i = 0; i < 5; i++) {
      gates.push(g.players[0]!.gateWheel.tiles[((-g.players[0]!.gateWheel.rotation % 5) + 5) % 5]!);
      g = structuredClone(g);
      g.players[0]!.gateWheel.rotation += 1; // clockwise = natural for the Gate wheel
    }
    expect(gates).toEqual(['origin', 'alpha', 'beta', 'gamma', 'delta']);
    const profs: string[] = [];
    for (let r = 0; r > -5; r--) profs.push(s.players[0]!.professionWheel.tiles[((-r % 5) + 5) % 5]!); // counter-clockwise = natural
    expect(profs).toEqual(['explorer', 'engineer', 'scientist', 'architect', 'chronomancer']);
    const random = createGame({ seed: 7, players: players(2) });
    expect(random.supply.technologyMarket).toEqual(s.supply.technologyMarket); // same cards dealt for a seed
  });
});

describe('RD-63 Recalibrate', () => {
  const two = [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }];
  const fresh = () => {
    const s = createGame({ seed: 'rc', players: two, config: { wheelLayout: 'ordered', freeRotation: false, freeNaturalNotches: 1 } }); // ⊙ selected, Explorer selected
    s.players[0]!.inventory = { materials: 0, knowledge: 0, credits: 0, energy: 0, tf: 0 };
    return s;
  };
  const put = (s: GameState, id: string, spaceId: string) => {
    const sp = getSpace(spaceId);
    s.workers.find((w) => w.id === id)!.location = { zone: 'board', timeline: sp.timeline, spaceId };
  };

  it('with ⊙ selected only a worker of the selected profession can come home; it takes its track reward and 1 TF goes on the Profession sector', async () => {
    const { recalibrateOptions } = await import('../engine/MovementEngine');
    const s = fresh();
    put(s, 'p0-explorer-1', 'M3.3');
    put(s, 'p0-engineer-1', 'P3.3');
    expect(recalibrateOptions(s)).toEqual([{ workerId: 'p0-explorer-1', via: 'profession' }]);
    expect(applyCommand(s, { type: 'PASS_MOVEMENT' }).ok).toBe(false); // passing only when Recalibrate is impossible
    const r = applyCommand(s, { type: 'RECALIBRATE', workerId: 'p0-explorer-1', via: 'profession' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const w = r.state.workers.find((x) => x.id === 'p0-explorer-1')!;
    expect(w.location.zone).toBe('lab-return');
    expect(r.state.players[0]!.inventory.materials).toBe((w.location as { spot: number }).spot + 1); // Explorer track: Materials
    expect(r.state.players[0]!.professionWheel.sectors[0]!.settled.tf).toBe(1);
    expect(r.state.currentPlayer).toBe(1);
  });

  it('a worker in the selected Gate column can come home through the Gate (1 TF on the Gate sector)', async () => {
    const { recalibrateOptions } = await import('../engine/MovementEngine');
    const s0 = fresh();
    s0.players[0]!.gateWheel.rotation = 1; // ordered wheel: one natural notch selects α
    put(s0, 'p0-engineer-1', 'P1.1'); // P1 sits under α at step 0
    const o = recalibrateOptions(s0).find((x) => x.workerId === 'p0-engineer-1');
    expect(o).toEqual({ workerId: 'p0-engineer-1', via: 'gate' });
    const r = applyCommand(s0, { type: 'RECALIBRATE', workerId: 'p0-engineer-1', via: 'gate' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state.players[0]!.gateWheel.sectors[4]!.settled.tf).toBe(1);
  });

  it('passing is refused while a worker can be placed; allowed only when no move and no Recalibrate exist', () => {
    const s = fresh(); // all workers in the Lab, a free Gate notch reaches the Past
    const r1 = applyCommand(s, { type: 'PASS_MOVEMENT' });
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.error).toMatch(/place a worker/);
    const none = fresh();
    none.workers = none.workers.filter((w) => w.owner !== 0); // nothing to move, nothing to bring home
    expect(applyCommand(none, { type: 'PASS_MOVEMENT' }).ok).toBe(true);
    const s2 = fresh();
    put(s2, 'p0-explorer-1', 'M3.3');
    const rotated = applyCommand(s2, { type: 'ROTATE', mechanism: 'gate', direction: 'cw', notches: 1 });
    if (rotated.ok) expect(applyCommand(rotated.state, { type: 'RECALIBRATE', workerId: 'p0-explorer-1', via: 'profession' }).ok).toBe(false);
  });
});

describe('RD-63 Recalibrate needs a worker on the main board', () => {
  it('offers nothing while all workers are in the Lab (start, return track or card spots)', async () => {
    const { recalibrateOptions } = await import('../engine/MovementEngine');
    const s = createGame({ seed: 'rc-lab', players: [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }] });
    expect(s.workers.filter((w) => w.owner === 0).every((w) => w.location.zone !== 'board')).toBe(true);
    expect(recalibrateOptions(s)).toEqual([]);
    s.workers.find((w) => w.id === 'p0-engineer-1')!.location = { zone: 'lab-card', cardId: 'TEC-01' };
    expect(recalibrateOptions(s)).toEqual([]);
    expect(applyCommand(s, { type: 'RECALIBRATE', workerId: 'p0-engineer-1', via: 'profession' }).ok).toBe(false);
  });
});

describe('RD-75 return track order', () => {
  it('workers deploy from the last occupied spot of their track', () => {
    const s = createGame({ seed: 3, players: [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }] });
    s.players[0]!.gateWheel.tiles = ['beta', 'gamma', 'delta', 'origin', 'alpha'];
    s.players[0]!.professionWheel.tiles = ['explorer', 'engineer', 'scientist', 'architect', 'chronomancer'];
    s.workers.push({ id: 'p0-explorer-2', owner: 0, profession: 'explorer', location: { zone: 'lab-return', spot: 1 } });
    const r = applyCommand(s, { type: 'ROTATE', mechanism: 'gate', direction: 'cw', notches: 1 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const deployers = new Set(getLegalMoves(r.state).filter((m) => m.kind === 'deploy').map((m) => m.workerId));
    expect(deployers).toEqual(new Set(['p0-explorer-2'])); // spot 2 before spot 1
  });
});

describe('RD-77 double sectors', () => {
  it('Temporal Project spots are open from both of its Gate columns (γ and δ)', async () => {
    const { spaceGates } = await import('../engine/RotationEngine');
    const s = createGame({ seed: 3, players: [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }] });
    for (const id of ['F3.1', 'F3.2', 'F3.3']) expect(spaceGates(s, id).sort()).toEqual([2, 3]);
    expect(spaceGates(s, 'F1.1')).toEqual([0]);
    // An Explorer in the γ column of the Present can reach Temporal's neutral spots (they sit in the δ half).
    s.players[0]!.gateWheel.tiles = ['gamma', 'alpha', 'beta', 'delta', 'origin']; // γ selected
    s.players[0]!.professionWheel.tiles = ['explorer', 'engineer', 'scientist', 'architect', 'chronomancer'];
    const m5 = 'M3.3'; // Research Grants (base γ) neutral spot
    s.workers.find((w) => w.id === 'p0-explorer-1')!.location = { zone: 'board', timeline: 'present', spaceId: m5 };
    const targets = getLegalMoves(s).filter((m) => m.workerId === 'p0-explorer-1').map((m) => (m.to.zone === 'board' ? m.to.spaceId : m.to.zone));
    expect(targets).toEqual(expect.arrayContaining(['F3.2', 'F3.3']));
  });
});
