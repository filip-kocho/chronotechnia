/**
 * Full games that end on Temporal Restoration (no round limit), with a safety cap.
 *   npx vite-node scripts/tr-run.ts [games=5] [players=4] [capRounds=150] [smart|default]
 */
import { createGame } from '../src/game/engine/GameEngine';
import { DEFAULT_WEIGHTS, SMART_WEIGHTS, playBotTurn } from '../src/game/ai/Bot';
import { rankPlayers } from '../src/game/engine/EndgameEngine';

const games = Number(process.argv[2] ?? 5);
const players = Number(process.argv[3] ?? 4);
const cap = Number(process.argv[4] ?? 150);
const weights = (process.argv[5] ?? 'smart') === 'smart' ? SMART_WEIGHTS : DEFAULT_WEIGHTS;

const rows: string[] = [];
const sums = { rounds: 0, tr: 0, ended: 0, done: 0, stage2: 0, stage3: 0, started: 0, techs: 0, facs: 0, arts: 0, workers: 0, tf: 0, lp: 0, winner: 0 };
for (let g = 0; g < games; g++) {
  const t0 = Date.now();
  let s = createGame({ seed: `tr-${players}p-${g}`, players: Array.from({ length: players }, (_, i) => ({ name: `P${i + 1}`, color: '#888' })) });
  const trAt: Record<number, number> = {};
  let triggerRound: number | null = null;
  while (s.status !== 'finished' && s.turnNumber <= cap * players) {
    s = playBotTurn(s, weights);
    const round = Math.ceil((s.turnNumber - 1) / players);
    if ((s.turnNumber - 1) % players === 0 && [25, 50, 75, 100, 125, 150].includes(round)) trAt[round] = s.temporalRestoration;
    if (triggerRound === null && s.finalRoundFrom !== null) triggerRound = round;
  }
  const rounds = Math.ceil((s.turnNumber - 1) / players);
  const ended = s.status === 'finished';
  const st = s.standings ?? rankPlayers(s);
  let done = 0, stage2 = 0, stage3 = 0, started = 0, techs = 0, facs = 0, arts = 0, workers = 0, tf = 0;
  for (const p of s.players) {
    done += p.assets.projects.filter((x) => x.stage >= 4).length;
    stage2 += p.assets.projects.filter((x) => x.stage >= 2).length;
    stage3 += p.assets.projects.filter((x) => x.stage >= 3).length;
    started += p.assets.projects.length;
    techs += p.assets.technologies.length;
    facs += p.assets.facilities.length;
    arts += p.assets.artifacts.length;
    workers += s.workers.filter((w) => w.owner === p.index).length;
    tf += p.inventory.tf;
  }
  const n = players;
  rows.push(
    `| ${g + 1} | ${ended ? `TR at round ${triggerRound}` : `cap (${cap})`} | ${rounds} | ${s.temporalRestoration}/${s.config.trTarget} | ${Object.entries(trAt).map(([r, v]) => `${r}:${v}`).join(' ') || '–'} | ${(started / n).toFixed(1)} · ${(stage2 / n).toFixed(1)} · ${(stage3 / n).toFixed(1)} · ${(done / n).toFixed(1)} | ${(arts / n).toFixed(1)} · ${(techs / n).toFixed(1)} · ${(facs / n).toFixed(1)} | ${(workers / n).toFixed(1)} | ${(tf / n).toFixed(1)} | ${st.map((x) => x.total).join(' / ')} | ${((Date.now() - t0) / 1000).toFixed(1)} s |`,
  );
  Object.assign(sums, {
    rounds: sums.rounds + rounds, tr: sums.tr + s.temporalRestoration, ended: sums.ended + (ended ? 1 : 0), done: sums.done + done / n,
    stage2: sums.stage2 + stage2 / n, stage3: sums.stage3 + stage3 / n, started: sums.started + started / n, techs: sums.techs + techs / n,
    facs: sums.facs + facs / n, arts: sums.arts + arts / n, workers: sums.workers + workers / n, tf: sums.tf + tf / n, winner: sums.winner + st[0]!.total,
  });
  process.stderr.write(`game ${g + 1}/${games} done\n`);
}
const avg = (x: number) => (x / games).toFixed(1);
console.log(`## ${games} games × ${players} players — ${weights === SMART_WEIGHTS ? 'smart (science-planning) players' : 'standard bot'}, end on TR (target ${6 * players}), cap ${cap} rounds\n`);
console.log('| Game | End | Rounds | TR / target | TR by round | Projects / player: started · ≥Researched · ≥Implemented · completed | Artifacts · Techs · Facilities | Workers | TF | Final LP (ranked) | Time |');
console.log('|---|---|---|---|---|---|---|---|---|---|---|');
console.log(rows.join('\n'));
console.log(`| **avg** | ${sums.ended}/${games} ended by TR | ${avg(sums.rounds)} | ${avg(sums.tr)} | | ${avg(sums.started)} · ${avg(sums.stage2)} · ${avg(sums.stage3)} · ${avg(sums.done)} | ${avg(sums.arts)} · ${avg(sums.techs)} · ${avg(sums.facs)} | ${avg(sums.workers)} | ${avg(sums.tf)} | winner ${avg(sums.winner)} | |`);
