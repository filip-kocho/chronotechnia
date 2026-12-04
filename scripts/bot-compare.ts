/**
 * One bot game for comparing bot versions (designer request 2026-12-04).
 *   vite-node scripts/bot-compare.ts <seed> <basic|smart> [players]
 * Prints one JSON line: TR, turns, Projects started / completed, hand plays, Acquisitions, tokens, exchanges, duplicates.
 */
import { BASIC_WEIGHTS, DEFAULT_WEIGHTS, playBotTurn } from '../src/game/ai/Bot';
import { createGame } from '../src/game/engine/GameEngine';
import { getFacility, getTechnology } from '../src/game/data/cards';

const [seed = 'cmp-0', kind = 'smart', n = '3'] = process.argv.slice(2);
const w = kind === 'basic' ? BASIC_WEIGHTS : DEFAULT_WEIGHTS;
let s = createGame({ seed, players: Array.from({ length: Number(n) }, (_, i) => ({ name: `Bot ${i + 1}`, color: '#888' })) });
while (s.status !== 'finished' && s.turnNumber <= 400) s = playBotTurn(s, w);
const c = (re: RegExp) => s.log.filter((e) => re.test(e.text)).length;
const dup = (ids: string[], type: (id: string) => string) => ids.length - new Set(ids.map(type)).size;
console.log(JSON.stringify({
  kind, seed, tr: s.temporalRestoration, turns: s.turnNumber - 1, finished: s.status === 'finished',
  projects: s.players.reduce((k, p) => k + p.assets.projects.length, 0),
  completed: s.players.reduce((k, p) => k + p.assets.projects.filter((x) => x.stage >= 4).length, 0),
  handPlays: c(/from hand/), acquisitions: c(/Acquisition: gave up/),
  tokens: c(/Took an? (Examination|License|Contract)/), exchanges: c(/^Exchange:/),
  dupTech: s.players.reduce((k, p) => k + dup(p.assets.technologies, (id) => getTechnology(id).type), 0),
  dupFac: s.players.reduce((k, p) => k + dup(p.assets.facilities.map((f) => f.id), (id) => getFacility(id).type), 0),
}));
