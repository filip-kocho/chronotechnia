import { describe, expect, it } from 'vitest';
import { getCard } from '../data/cards';
import { playBotTurn } from '../ai/Bot';
import { createGame } from '../engine/GameEngine';
import { agendaLimitOf, handLimitOf } from '../engine/PassiveEngine'; // RD-101: Technologies can raise them
import type { GameState } from '../types/game';

/** Every RD-90 / RD-93 / RD-94 / RD-99 limit, checked on a whole game state. Returns the broken rules. */
function broken(s: GameState): string[] {
  const out: string[] = [];
  s.players.forEach((p, pi) => {
    const a = p.assets;
    const typesUnique = (ids: string[], what: string) => {
      const types = ids.map((id) => (getCard(id) as { type: string }).type);
      if (new Set(types).size !== types.length) out.push(`P${pi}: two ${what} of one type (${types.join(', ')})`);
    };
    if ((a.hand?.length ?? 0) > handLimitOf(s, pi)) out.push(`P${pi}: hand ${a.hand!.length}`);
    typesUnique(a.artifacts, 'Artifacts');
    typesUnique(a.technologies, 'Technologies');
    typesUnique(a.facilities.map((f) => f.id), 'Facilities');
    typesUnique(a.projects.map((x) => x.id), 'Projects');
    // RD-94: at most 5 Agendas. (RD-99: no card limit depends on the number of workers.)
    if (a.agendas.length > agendaLimitOf(s, pi)) out.push(`P${pi}: ${a.agendas.length} Agendas`);
    // RD-102: at most 5 Temporal Masteries.
    if (a.masteries.length > (s.config.maxMasteries ?? 5)) out.push(`P${pi}: ${a.masteries.length} Masteries`);
  });
  return out;
}

/** RD-90 / RD-93: the limits hold after every turn of real bot games. */
describe('card limits hold through whole bot games', () => {
  for (const players of [2, 4]) {
    it(`${players} players, 160 turns`, () => {
      let s = createGame({ seed: `limits-play-${players}`, players: Array.from({ length: players }, (_, i) => ({ name: `B${i}`, color: '#888', bot: true })) });
      let cards = 0;
      for (let t = 0; t < 160 && s.status !== 'finished'; t++) {
        s = playBotTurn(s);
        expect(broken(s), `turn ${s.turnNumber}`).toEqual([]);
        cards = Math.max(cards, ...s.players.map((p) => p.assets.technologies.length + p.assets.facilities.length + p.assets.projects.length + p.assets.artifacts.length));
      }
      expect(cards).toBeGreaterThan(2); // the bots did take cards
    }, 120_000);
  }
});
