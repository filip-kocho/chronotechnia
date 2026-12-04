/** RD-85: how often bots take Examinations, Licenses, Contracts and make Acquisitions. npm: vite-node scripts/token-usage.ts */
import { playBotTurn } from '../src/game/ai/Bot';
import { createGame } from '../src/game/engine/GameEngine';

const count = { Examination: 0, Acquisition: 0, License: 0, Contract: 0, spent: 0 };
let turns = 0, tr = 0;
const games = Number(process.argv[2] ?? 6);
for (let g = 0; g < games; g++) {
  let s = createGame({ seed: `tok-${g}`, players: [1, 2, 3].map((i) => ({ name: `Bot ${i}`, color: '#888' })) });
  while (s.status !== 'finished' && s.turnNumber <= 400) s = playBotTurn(s);
  turns += s.turnNumber - 1; tr += s.temporalRestoration;
  for (const e of s.log) {
    const m = JSON.stringify(e);
    if (/Acquisition: gave up/.test(m)) count.Acquisition++;
    else if (/Took an Examination/.test(m)) count.Examination++;
    else if (/Took a License/.test(m)) count.License++;
    else if (/Took a Contract/.test(m)) count.Contract++;
    if (/\((Examination|License|Contract)s?: /.test(m)) count.spent++;
  }
}
console.log({ games, avgTurns: turns / games, avgTR: tr / games, ...count });
