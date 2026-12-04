import { beforeEach, describe, expect, it } from 'vitest';
import { displayState, useGameStore } from '../state/gameStore';
import { getLegalMoves } from '../engine/MovementEngine';
import { setupGame } from './helpers';

const store = () => useGameStore.getState();

describe('wheel-arrow preview and atomic commit', () => {
  beforeEach(() => {
    useGameStore.setState({ game: setupGame(), preview: null, undoStack: [], error: null, pendingChoice: null, selectedWorkerId: null });
  });

  it('same-direction clicks add notches, opposite clicks remove them, other mechanism restarts', () => {
    store().nudge('gate', 'cw');
    store().nudge('gate', 'cw');
    expect(store().preview).toEqual({ mechanism: 'gate', direction: 'cw', notches: 2 });
    store().nudge('gate', 'ccw');
    expect(store().preview!.notches).toBe(1);
    store().nudge('gate', 'ccw');
    expect(store().preview).toBeNull();
    store().nudge('gate', 'cw');
    store().nudge('profession', 'ccw');
    expect(store().preview).toEqual({ mechanism: 'profession', direction: 'ccw', notches: 1 });
  });

  it('notches are capped at the mechanism maximum', () => {
    for (let i = 0; i < 9; i++) store().nudge('profession', 'cw');
    expect(store().preview!.notches).toBe(4);
  });

  it('the preview is shown on the board but not committed', () => {
    store().nudge('gate', 'cw');
    const shown = displayState(store().game!, store().preview);
    expect(shown.board.pastSteps).toBe(1);
    expect(store().game!.board.pastSteps).toBe(0);
  });

  it('a move commits the rotation and the move together', () => {
    store().nudge('gate', 'cw');
    const move = getLegalMoves(displayState(store().game!, store().preview)).find((m) => m.to.zone === 'board' && m.to.spaceId === 'P2.2')!;
    expect(store().commitMove(move)).toBe(true);
    // P2 reveals Masteries: the turn pauses for the decision, with the rotation committed.
    expect(store().game!.turn.phase).toBe('decide');
    expect(store().game!.board.pastSteps).toBe(1);
    expect(store().preview).toBeNull();
    expect(store().undoStack).toHaveLength(0); // deck reveal locks undo
  });

  it('nothing changes if the move is illegal (no half-committed rotation)', () => {
    store().nudge('gate', 'cw');
    const ok = store().commitMove({ workerId: 'p0-engineer-1', kind: 'deploy', from: { zone: 'lab-start' }, to: { zone: 'board', spaceId: 'P2.1' }, spaceTf: 0, qualifiesForFuture: false });
    expect(ok).toBe(false);
    expect(store().game!.board.pastSteps).toBe(0);
    expect(store().game!.turn.phase).toBe('rotate');
    expect(store().error).toBeTruthy();
  });

  it('moving without turning a wheel first is refused', () => {
    const move = { workerId: 'p0-explorer-1', kind: 'deploy' as const, from: { zone: 'lab-start' as const }, to: { zone: 'board' as const, spaceId: 'P2.1' }, spaceTf: 0, qualifiesForFuture: false };
    expect(store().commitMove(move)).toBe(false);
  });

  it('pass commits the rotation plus the pass', () => {
    store().nudge('profession', 'ccw');
    expect(store().commitPass()).toBe(true);
    expect(store().game!.board.professionRotation).toBe(-1);
    expect(store().game!.board.portal.settled.tf).toBe(1);
  });
});
