import { describe, expect, it } from 'vitest';
import { MASTERIES, getMastery } from '../data/cards';
import { applyBotTurn } from '../ai/Bot';
import { applyAll, applyCommand } from '../engine/TurnEngine';
import type { Command } from '../types/game';
import { setupGame } from './helpers';

const instants = MASTERIES.filter((m) => m.type === 'instant');
const a = instants[0]!.id;
const b = instants[1]!.id;
const use = (cardId: string): Command => ({ type: 'USE_MASTERY', cardId });

function withTwoInstants() {
  const s = setupGame();
  s.players[0]!.assets.masteries.push({ id: a, charges: getMastery(a).capacity }, { id: b, charges: getMastery(b).capacity });
  return s;
}

/** RD-88 (designer ruling 2026-12-05): one Instant Mastery per turn in total. */
describe('RD-88 one Instant Mastery per turn', () => {
  it('a second Instant in the same turn is refused, even a different card', () => {
    const s = withTwoInstants();
    const r = applyCommand(s, use(a));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.turn.masteryUsed).toBe(true);
    expect(applyCommand(r.state, use(b)).ok).toBe(false);
    expect(applyCommand(r.state, use(a)).ok).toBe(false);
  });

  it('the limit resets on the next turn', () => {
    const s = withTwoInstants();
    // Player 0 invokes; bots then finish that turn and everyone else's, back to player 0.
    let r = applyAll(s, [use(a)]);
    for (const p of r.players) p.bot = true;
    const start = r.turnNumber;
    do r = applyBotTurn(r).state;
    while (r.currentPlayer !== 0 && r.status !== 'finished');
    expect(r.turnNumber).toBeGreaterThan(start);
    expect(r.turn.masteryUsed).toBeFalsy();
    r.players[0]!.assets.masteries.find((m) => m.id === b)!.charges = getMastery(b).capacity;
    expect(applyCommand(r, use(b)).ok).toBe(true);
  });

  it('a bot invokes at most one Instant in its turn', () => {
    const s = withTwoInstants();
    s.players[0]!.bot = true;
    const { commands } = applyBotTurn(s);
    expect(commands.filter((c) => c.type === 'USE_MASTERY').length).toBeLessThanOrEqual(1);
  });
});
