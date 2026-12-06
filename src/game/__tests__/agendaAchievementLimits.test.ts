import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, TECHNOLOGIES } from '../data/cards';
import { achievementsOf, claimAchievements, claimableAchievements } from '../engine/ObjectiveEngine';
import { applyCommand } from '../engine/TurnEngine';
import { createGame } from '../engine/GameEngine';
import { setupGame } from './helpers';

const applied = () => ACHIEVEMENTS.find((a) => a.name === 'Applied Science')!.id; // own 2 Technologies
const scoreFive = (s: ReturnType<typeof setupGame>) => {
  ACHIEVEMENTS.filter((a) => a.id !== applied()).slice(0, 5).forEach((a) => (s.achievements.claims[a.id] = [0]));
};

/** RD-94 (designer ruling 2026-12-05): at most 5 Agendas and 5 scored Achievements per player. */
describe('RD-94 Agenda and Achievement limits', () => {
  it('defaults: 5 Agendas and 5 Achievements whatever the player count', () => {
    for (const n of [2, 3, 4]) {
      const s = createGame({ seed: n, players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, color: '#888' })) });
      expect(s.config.maxActiveAgendas).toBe(5);
      expect(s.config.maxAchievements).toBe(5);
    }
  });

  it('a player with 5 scored Achievements can score no more', () => {
    const s = setupGame();
    s.achievements.revealed = [applied()];
    s.players[0]!.assets.technologies.push(TECHNOLOGIES[0]!.id, TECHNOLOGIES[6]!.id); // RD-100: Applied Science needs 2
    expect(claimableAchievements(s, 0)).toEqual([applied()]);
    scoreFive(s);
    expect(achievementsOf(s, 0)).toHaveLength(5);
    expect(claimableAchievements(s, 0)).toEqual([]);
    expect(applyCommand(s, { type: 'CLAIM_ACHIEVEMENT', achievementId: applied() }).ok).toBe(false);
  });

  it('end-of-turn claiming stops at 5', () => {
    const s = setupGame();
    s.players[0]!.assets.technologies.push(TECHNOLOGIES[0]!.id, TECHNOLOGIES[6]!.id); // RD-100: Applied Science needs 2
    s.players[0]!.inventory = { materials: 10, knowledge: 10, credits: 10, energy: 10, tf: 0 }; // Stockpile too
    s.achievements.revealed = ACHIEVEMENTS.map((a) => a.id);
    const met = claimableAchievements(s, 0);
    expect(met.length).toBeGreaterThanOrEqual(2);
    // Four scored already (not among the ones met now): only one more is taken.
    ACHIEVEMENTS.filter((a) => !met.includes(a.id)).slice(0, 4).forEach((a) => (s.achievements.claims[a.id] = [0]));
    const lines = claimAchievements(s, 0);
    expect(lines).toHaveLength(1);
    expect(achievementsOf(s, 0)).toHaveLength(5);
  });
});
