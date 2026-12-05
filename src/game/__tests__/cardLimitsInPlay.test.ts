import { describe, expect, it } from 'vitest';
import { getCard } from '../data/cards';
import { playBotTurn } from '../ai/Bot';
import { createGame } from '../engine/GameEngine';
import type { Profession } from '../types/board';
import type { GameState } from '../types/game';

/** Every RD-90 / RD-93 limit, checked on a whole game state. Returns the broken rules. */
function broken(s: GameState): string[] {
  const out: string[] = [];
  s.players.forEach((p, pi) => {
    const workers = (prof: Profession) => s.workers.filter((w) => w.owner === pi && w.profession === prof).length;
    const a = p.assets;
    const typesUnique = (ids: string[], what: string) => {
      const types = ids.map((id) => (getCard(id) as { type: string }).type);
      if (new Set(types).size !== types.length) out.push(`P${pi}: two ${what} of one type (${types.join(', ')})`);
    };
    if ((a.hand?.length ?? 0) > s.config.handLimit) out.push(`P${pi}: hand ${a.hand!.length}`);
    typesUnique(a.artifacts, 'Artifacts');
    typesUnique(a.technologies, 'Technologies');
    typesUnique(a.facilities.map((f) => f.id), 'Facilities');
    typesUnique(a.projects.map((x) => x.id), 'Projects');
    const enh = [...p.gateWheel.enhancements, ...p.professionWheel.enhancements].filter(Boolean).length;
    const check = (n: number, prof: Profession, what: string) => n > workers(prof) && out.push(`P${pi}: ${n} ${what} > ${workers(prof)} ${prof}s`);
    check(enh, 'explorer', 'Enhancements');
    check(a.technologies.length, 'engineer', 'Technologies');
    check(a.facilities.length, 'architect', 'Facilities');
    check(a.projects.length, 'scientist', 'Projects');
    check(a.masteries.length, 'chronomancer', 'Masteries');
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
