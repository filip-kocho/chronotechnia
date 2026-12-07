import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, AGENDAS, ENHANCEMENTS, FACILITIES, TECHNOLOGIES } from '../data/cards';
import { agendaText, conditionsText, effectsText, enhancementText, passiveText } from '../../components/cards/cardText';
import { planRotation } from '../engine/RotationEngine';
import { setupGame } from './helpers';

const ach = (name: string) => ACHIEVEMENTS.find((a) => a.name === name)!;
const agd = (name: string) => AGENDAS.find((a) => a.name === name)!;

/** Card review 2026-12-05: printed texts match the current rules (5 types of each card, ⊙ tiles, RD-90 limits). */
describe('card texts follow the current rules', () => {
  it('type counts: five Artifact, Facility and Project types', () => {
    expect(conditionsText(ach('Broad Discovery').requires)).toBe('Own an Artifact of every type (all 5).');
    expect(agendaText(agd('Wealthy Patrons').scoring)).toMatch(/max 15 LP.$/); // RD-108
    expect(agendaText(agd('Mixed Economy').scoring)).toBe('12 LP: Own Facilities of at least 4 different types.');
    expect(conditionsText(ach('Many Restorations').requires)).toBe('Complete Projects of at least 4 different types.'); // RD-100: raised from 3
    expect(agendaText(agd('Many Fronts').scoring)).not.toMatch(/3 types/);
  });

  it('⊙ tiles print the ⊙ symbol', () => {
    for (const e of ENHANCEMENTS) expect(enhancementText(e.effect)).not.toMatch(/origin/);
  });

  it('no per-card maximum is out of reach under the card limits', () => {
    const patent = FACILITIES.find((f) => f.name === 'Patent Office')!;
    expect(effectsText(patent.level2.effects)).toBe('▲1C per Technology, ▲5 LP'); // RD-101: no max; RD-100: + LP
  });

  it('"first paid notch each turn is free" waives one notch per wheel per turn', () => {
    const s = setupGame();
    const steam = TECHNOLOGIES.find((t) => t.name === 'Steam Reclamation')!; // Gate wheel free notch
    expect(passiveText(steam.learned)).toMatch(/first paid notch each turn is free/);
    s.config.freeRotation = true;
    s.config.freeNaturalNotches = 0;
    s.players[0]!.assets.technologies = [steam.id];
    const first = planRotation(s, 'gate', 'cw', 2);
    expect(first.cost.materials).toBe(1); // one of two notches free
    s.turn.rotated = { gate: 'cw' }; // the wheel already turned this turn
    expect(planRotation(s, 'gate', 'cw', 1).cost.materials).toBe(1);
  });
});
