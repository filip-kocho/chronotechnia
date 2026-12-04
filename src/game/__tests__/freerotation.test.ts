import { describe, expect, it } from 'vitest';
import { createGame } from '../engine/GameEngine';
import { getLegalMoves } from '../engine/MovementEngine';
import { applyCommand } from '../engine/TurnEngine';
import type { Command, GameState } from '../types/game';

/** RD-76: optional, always-paid rotations of any wheels, then a worker move (or Recalibrate); free exchanges. */
const two = [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }];
const rot = (mechanism: 'gate' | 'profession' | 'future', direction: 'cw' | 'ccw', notches = 1): Command => ({ type: 'ROTATE', mechanism, direction, notches });
const ok = (s: GameState, c: Command) => {
  const r = applyCommand(s, c);
  if (!r.ok) throw new Error(r.error);
  return r.state;
};

describe('RD-76 free rotation', () => {
  it('is the default: no free notches', () => {
    const s = createGame({ seed: 'fr', players: two });
    expect(s.config).toMatchObject({ freeRotation: true, freeNaturalNotches: 0 });
  });

  it('a worker may move without turning any wheel', () => {
    const s = createGame({ seed: 'fr', players: two });
    s.players[0]!.gateWheel.tiles = ['alpha', 'beta', 'gamma', 'delta', 'origin']; // α selected
    s.players[0]!.professionWheel.tiles = ['explorer', 'engineer', 'scientist', 'architect', 'chronomancer'];
    const moves = getLegalMoves(s);
    expect(moves.length).toBeGreaterThan(0);
    const after = ok(s, { type: 'MOVE_WORKER', workerId: moves[0]!.workerId, to: moves[0]!.to });
    expect(after.history.some((h) => h.command.type === 'ROTATE')).toBe(false);
  });

  it('every notch is paid (Gate natural = Materials, Future natural = Energy); several wheels may turn', () => {
    let s = createGame({ seed: 'fr', players: two }); // 1 of each resource
    s = ok(s, rot('gate', 'cw'));
    expect(s.players[0]!.inventory.materials).toBe(0);
    expect(applyCommand(s, rot('gate', 'cw')).ok).toBe(false); // no Materials left
    s = ok(s, rot('profession', 'ccw'));
    expect(s.players[0]!.inventory.credits).toBe(0);
    s = ok(s, rot('future', 'cw'));
    expect(s.players[0]!.inventory.energy).toBe(0);
    expect(s.turn.phase).toBe('rotate'); // the turn still waits for a move
    expect(s.currentPlayer).toBe(0);
  });

  it('free exchanges: 2 Materials or 2 Knowledge → 1 Credit; 1 Credit → 1 Materials or 1 Knowledge', () => {
    const s = createGame({ seed: 'fr', players: two });
    s.players[0]!.inventory = { materials: 2, knowledge: 1, credits: 0, energy: 0, tf: 0 };
    const a = ok(s, { type: 'EXCHANGE', give: 'materials', get: 'credits' });
    expect(a.players[0]!.inventory).toMatchObject({ materials: 0, credits: 1 });
    expect(applyCommand(a, { type: 'EXCHANGE', give: 'knowledge', get: 'credits' }).ok).toBe(false); // needs 2
    const b = ok(a, { type: 'EXCHANGE', give: 'credits', get: 'knowledge' });
    expect(b.players[0]!.inventory).toMatchObject({ credits: 0, knowledge: 2 });
    expect(applyCommand(b, { type: 'EXCHANGE', give: 'knowledge', get: 'materials' }).ok).toBe(false); // not offered
    expect(b.currentPlayer).toBe(0); // exchanging does not end the turn
  });
});

describe('RD-78 one direction per wheel', () => {
  it('a wheel cannot turn both ways in one turn; other wheels still can', () => {
    let s = createGame({ seed: 'fr', players: two });
    s.players[0]!.inventory = { materials: 5, knowledge: 5, credits: 5, energy: 5, tf: 0 };
    s = ok(s, rot('gate', 'cw'));
    expect(applyCommand(s, rot('gate', 'ccw')).ok).toBe(false);
    s = ok(s, rot('gate', 'cw')); // same direction again is fine
    s = ok(s, rot('profession', 'cw'));
    expect(applyCommand(s, rot('profession', 'ccw')).ok).toBe(false);
  });

  it('the store preview: the opposite arrow takes a notch back and Reset returns to the start of the turn', async () => {
    const { useGameStore, applyPreviews } = await import('../state/gameStore');
    const g = createGame({ seed: 'fr', players: two });
    g.players[0]!.inventory = { materials: 5, knowledge: 5, credits: 5, energy: 5, tf: 0 };
    useGameStore.setState({ game: g, previews: [], preview: null });
    const st = useGameStore.getState();
    st.nudge('gate', 'cw');
    st.nudge('gate', 'cw');
    st.nudge('profession', 'ccw');
    useGameStore.getState().nudge('gate', 'ccw'); // takes one Gate notch back, pays nothing
    expect(useGameStore.getState().previews).toEqual([
      { mechanism: 'profession', direction: 'ccw', notches: 1 },
      { mechanism: 'gate', direction: 'cw', notches: 1 },
    ]);
    const after = applyPreviews(g, useGameStore.getState().previews).state;
    expect(after.players[0]!.inventory).toMatchObject({ materials: 4, credits: 4, knowledge: 5 });
    useGameStore.getState().clearPreview();
    expect(useGameStore.getState().previews).toEqual([]);
    expect(useGameStore.getState().game).toBe(g); // nothing was committed
  });
  it('a free exchange keeps the selected worker and its open action choice (only the supply changes)', async () => {
    const { useGameStore } = await import('../state/gameStore');
    const g = createGame({ seed: 'fr', players: two });
    g.players[0]!.inventory = { materials: 5, knowledge: 5, credits: 5, energy: 5, tf: 0 };
    const move = getLegalMoves(g)[0]!;
    useGameStore.setState({ game: g, previews: [{ mechanism: 'gate', direction: 'cw', notches: 1 }], preview: null, selectedWorkerId: move.workerId, pendingChoice: null });
    const legalAfterPreview = getLegalMoves((await import('../state/gameStore')).applyPreviews(g, useGameStore.getState().previews).state)[0]!;
    useGameStore.setState({ selectedWorkerId: legalAfterPreview.workerId, pendingChoice: legalAfterPreview });
    expect(useGameStore.getState().dispatch({ type: 'EXCHANGE', give: 'materials', get: 'credits' })).toBe(true);
    const st = useGameStore.getState();
    expect(st.game!.players[0]!.inventory).toMatchObject({ materials: 3, credits: 6 });
    expect(st.previews).toHaveLength(1);
    expect(st.selectedWorkerId).toBe(legalAfterPreview.workerId);
    expect(st.pendingChoice?.workerId).toBe(legalAfterPreview.workerId);
    expect(st.pendingChoice?.to).toEqual(legalAfterPreview.to);
  });
});

