/**
 * UR-39 balance levers: bot-vs-bot comparison of rule variants (pass rate, forced passes, moves, score).
 *   npx vite-node scripts/compare-levers.ts [games=4] [rounds=40]
 * "Forced" = no affordable rotation leads to a legal move.
 */
import { createGame } from '../src/game/engine/GameEngine';
import { applyCommand } from '../src/game/engine/TurnEngine';
import { playBotTurn } from '../src/game/ai/Bot';
import { rankPlayers } from '../src/game/engine/EndgameEngine';
import type { RuleConfig } from '../src/game/rules/config';
import type { GameState } from '../src/game/types/game';

const res = (n: number) => ({ materials: n, knowledge: n, credits: n, energy: n, tf: 0 });
const VARIANTS: [string, Partial<RuleConfig>][] = [
  ['A baseline (RD-48..51)', {}],
  ['B start 3 of each', { startingResources: res(3) }],
  ['C 2 free natural notches', { freeNaturalNotches: 2 }],
  ['D pass income +1 K +1 C +1 E', { passIncome: { materials: 0, knowledge: 1, credits: 1, energy: 1, tf: 0 } }],
  ['E B + C', { startingResources: res(3), freeNaturalNotches: 2 }],
  ['F B + C + D', { startingResources: res(3), freeNaturalNotches: 2, passIncome: { materials: 0, knowledge: 1, credits: 1, energy: 1, tf: 0 } }],
  ['I B + D', { startingResources: res(3), passIncome: { materials: 0, knowledge: 1, credits: 1, energy: 1, tf: 0 } }],
  ['G profession only for deploy', { professionRestriction: 'deployOnly' }],
  ['H column only for deploy', { movementColumn: 'any' }],
];

function anyRotationWorks(s: GameState): boolean {
  for (const mechanism of ['gate', 'profession', 'future'] as const)
    for (const direction of ['cw', 'ccw'] as const)
      for (let n = 1; n <= s.config.maxNotches[mechanism]; n++)
        if (applyCommand(s, { type: 'ROTATE', mechanism, direction, notches: n }).ok) return true;
  return false;
}

const games = Number(process.argv[2] ?? 4);
const rounds = Number(process.argv[3] ?? 40);
const players = 2;
const rows: string[] = [];
for (const [name, cfg] of VARIANTS) {
  let turns = 0, passes = 0, forced = 0, deploys = 0, advances = 0, returns = 0, tf = 0, lp = 0, tr = 0, projects = 0, trEnds = 0, cards = 0;
  for (let g = 0; g < games; g++) {
    let s = createGame({ seed: `lever-${g}`, players: Array.from({ length: players }, (_, i) => ({ name: `B${i}`, color: '#888' })), config: { ...cfg, roundLimit: rounds } });
    while (s.status !== 'finished') {
      const canRotate = anyRotationWorks(s);
      const before = s.history.length;
      s = playBotTurn(s);
      const cmds = s.history.slice(before).map((h) => h.command);
      if (cmds.some((c) => c.type === 'PASS_MOVEMENT')) { passes++; if (!canRotate) forced++; }
      for (const c of cmds) if (c.type === 'DECIDE' && c.cardId) cards++;
      turns++;
    }
    for (const e of s.log) {
      if (e.kind !== 'move') continue;
      if (e.text.includes('Origin → Lab')) returns++;
      else if (/Lab → P\d/.test(e.text)) deploys++;
      else if (/→ [MF]\d/.test(e.text)) advances++;
    }
    for (const p of s.players) { tf += p.inventory.tf; projects += p.assets.projects.filter((x) => x.stage >= 4).length; }
    const st = s.standings ?? rankPlayers(s);
    lp += st.reduce((a, x) => a + x.total, 0);
    tr += s.temporalRestoration;
    if (s.finalRoundFrom !== null) trEnds++;
  }
  const per = (x: number) => (x / (games * players)).toFixed(1);
  rows.push(`| ${name} | ${((100 * passes) / turns).toFixed(0)}% | ${passes ? ((100 * forced) / passes).toFixed(0) : 0}% | ${per(deploys)} | ${per(advances)} | ${per(returns)} | ${per(cards)} | ${per(projects)} | ${per(tf)} | ${per(lp)} | ${(tr / games).toFixed(1)} | ${trEnds}/${games} |`);
  console.error('done', name);
}
console.log(`| Variant | Pass rate | …of which forced | Deploys | Advances | Returns | Cards taken | Projects done | Final TF | Final LP | TR | TR ends |`);
console.log(`|---|---|---|---|---|---|---|---|---|---|---|---|`);
console.log(rows.join('\n'));
