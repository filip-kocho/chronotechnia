import type { GameState } from '../types/game';

/**
 * Copy a game state for an immutable update. Everything is deep-cloned except the append-only
 * `log` and `history` arrays, whose entries are never mutated after being pushed — they are copied
 * shallowly. Keeps each command O(state) instead of O(state + whole game history).
 */
export function cloneState(s: GameState): GameState {
  const { log, history, ...rest } = s;
  const copy = structuredClone(rest) as Omit<GameState, 'log' | 'history'>;
  return { ...copy, log: log.slice(), history: history.slice() } as GameState;
}
