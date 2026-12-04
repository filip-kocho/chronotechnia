import { afterEach, describe, expect, it, vi } from 'vitest';
import { BOT_DELAY_MS, isBotTurn, useGameStore } from '../state/gameStore';

// Designer request 2026-12-04: each seat can be played by a human or a bot.
describe('bot players in a real game', () => {
  afterEach(() => {
    vi.useRealTimers();
    useGameStore.getState().setScreen('menu');
  });

  it('a bot seat takes its turn automatically and hands back to the human', () => {
    vi.useFakeTimers();
    useGameStore.getState().newGame({
      seed: 'bots-1',
      players: [
        { name: 'Bot', color: '#c33', bot: true },
        { name: 'Human', color: '#36c' },
      ],
    });
    const s0 = useGameStore.getState();
    expect(isBotTurn(s0.game)).toBe(true);
    expect(s0.botThinking).toBe(true);
    vi.advanceTimersByTime(BOT_DELAY_MS + 10);
    const s1 = useGameStore.getState();
    expect(s1.game!.turnNumber).toBe(2);
    expect(s1.game!.currentPlayer).toBe(1);
    expect(isBotTurn(s1.game)).toBe(false);
    expect(s1.botThinking).toBe(false);
    // Only one human: no privacy screen.
    expect(s1.handoff).toBe(false);
  });

  it('all-bot games keep playing, and stop when leaving the game screen', () => {
    vi.useFakeTimers();
    useGameStore.getState().newGame({
      seed: 'bots-2',
      players: [
        { name: 'A', color: '#c33', bot: true },
        { name: 'B', color: '#36c', bot: true },
      ],
    });
    vi.advanceTimersByTime(3 * (BOT_DELAY_MS + 10));
    const turn = useGameStore.getState().game!.turnNumber;
    expect(turn).toBeGreaterThanOrEqual(4);
    useGameStore.getState().setScreen('menu');
    vi.advanceTimersByTime(3 * (BOT_DELAY_MS + 10));
    expect(useGameStore.getState().game!.turnNumber).toBe(turn);
  });
});
