import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, TECHNOLOGIES } from '../data/cards';
import { claimableAchievements } from '../engine/ObjectiveEngine';
import { applyCommand } from '../engine/TurnEngine';
import { applyBotTurn } from '../ai/Bot';
import { P, setupGame } from './helpers';

const byName = (name: string) => ACHIEVEMENTS.find((a) => a.name === name)!.id;

/** RD-87 (designer ruling 2026-12-05): score an Achievement during your turn. */
describe('RD-87 scoring an Achievement during your turn', () => {
  it('lists only revealed, unclaimed Achievements the player meets right now', () => {
    const s = setupGame();
    const applied = byName('Applied Science'); // own 2 Technologies
    s.achievements.revealed = [applied];
    expect(claimableAchievements(s, 0)).toEqual([]);
    s.players[0]!.assets.technologies.push(TECHNOLOGIES[0]!.id, TECHNOLOGIES[6]!.id); // RD-100: Applied Science needs 2
    expect(claimableAchievements(s, 0)).toEqual([applied]);
    expect(claimableAchievements(s, 1)).toEqual([]);
  });

  it('CLAIM_ACHIEVEMENT scores it at once, takes the card and is refused when not met', () => {
    const s = setupGame();
    s.config.achievementMode = 'openCards';
    const applied = byName('Applied Science');
    const other = byName('Stockpile'); // hold 15 resources — not met
    s.achievements.revealed = [applied, other];
    s.players[0]!.assets.technologies.push(TECHNOLOGIES[0]!.id, TECHNOLOGIES[6]!.id); // RD-100: Applied Science needs 2

    const no = applyCommand(s, { type: 'CLAIM_ACHIEVEMENT', achievementId: other });
    expect(no.ok).toBe(false);

    const r = applyCommand(s, { type: 'CLAIM_ACHIEVEMENT', achievementId: applied });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(P(r.state, 0).legacyPoints).toBe(ACHIEVEMENTS.find((a) => a.id === applied)!.lp);
    expect(r.state.achievements.claims[applied]).toEqual([0]);
    expect(r.state.achievements.revealed).toEqual([other]);
    // Still the same turn and phase: scoring is not an action.
    expect(r.state.turnNumber).toBe(s.turnNumber);
    expect(r.state.turn.phase).toBe(s.turn.phase);
    expect(r.state.log.at(-1)!.kind).toBe('achievement');
    // Once claimed it cannot be claimed again.
    expect(applyCommand(r.state, { type: 'CLAIM_ACHIEVEMENT', achievementId: applied }).ok).toBe(false);
  });

  it('a bot scores an Achievement as soon as it meets it, inside its turn', () => {
    const s = setupGame();
    s.players[0]!.bot = true;
    const applied = byName('Applied Science');
    s.achievements.revealed = [applied];
    s.players[0]!.assets.technologies.push(TECHNOLOGIES[0]!.id, TECHNOLOGIES[6]!.id); // RD-100: Applied Science needs 2
    const { state, commands } = applyBotTurn(s);
    expect(commands.some((c) => c.type === 'CLAIM_ACHIEVEMENT' && c.achievementId === applied)).toBe(true);
    expect(state.achievements.claims[applied]).toEqual([0]);
  });
});
