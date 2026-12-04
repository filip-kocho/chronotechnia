/**
 * Headless balance simulation: bot-vs-bot games with summary statistics.
 *
 *   npm run simulate -- --games 20 --players 3 --seed balance --out docs/BALANCE_REPORT.md
 *   npm run simulate -- --games 10 --config '{"trTarget":10,"tfPenaltyPerFracture":3}' --json results.json
 */
import { writeFileSync } from 'node:fs';
import { simulateGame, summarize, type GameResult, type SimSummary } from '../src/game/ai/Simulation';
import type { RuleConfig } from '../src/game/rules/config';

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : fallback;
}

const games = Number(arg('games', '10'));
const playerCounts = arg('players', '2').split(',').map(Number);
const seed = arg('seed', 'sim');
const config = JSON.parse(arg('config', '{}')) as Partial<RuleConfig>;
const maxTurns = Number(arg('maxTurns', '400'));
const out = arg('out', '');
const json = arg('json', '');

const sections: string[] = [];
const raw: Record<string, { summary: SimSummary; results: GameResult[] }> = {};

for (const players of playerCounts) {
  const results: GameResult[] = [];
  for (let g = 0; g < games; g++) {
    const r = simulateGame(`${seed}-${players}p-${g}`, players, config, maxTurns);
    results.push(r);
    process.stdout.write(`\r${players}p game ${g + 1}/${games}: ${r.turns} turns, ${r.endReason}, ${r.ms} ms     `);
  }
  process.stdout.write('\n');
  const s = summarize(results, players);
  raw[`${players}p`] = { summary: s, results };
  sections.push(report(s));
}

function table(rows: (string | number)[][], head: string[]): string {
  return [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');
}

function report(s: SimSummary): string {
  const cats = ['artifact', 'technology', 'facility', 'project', 'mastery', 'agenda', 'enhancement'];
  return [
    `## ${s.players} players — ${s.games} games`,
    '',
    table(
      [
        ['Average turns / rounds', `${s.avgTurns} / ${s.avgRounds}`],
        ['End reason (TR / round limit / timeout)', `${s.endReasons.tr} / ${s.endReasons.roundLimit} / ${s.endReasons.timeout}`],
        ['Win rate by seat (%)', s.seatWinRate.join(' · ')],
        ['Average final LP (winner)', `${s.avgScore.total} (${s.winnerAvgTotal})`],
        ['LP sources: projects · achievements · agendas · other · −TF', `${s.avgScore.projects} · ${s.avgScore.achievements} · ${s.avgScore.agendas} · ${s.avgScore.other} · −${s.avgScore.tfPenalty}`],
        ['Completed Projects per player', s.avgCompletedProjects],
        ['Final personal TF per player', s.avgFinalTf],
        ['Passes per player', s.avgPassesPerPlayer],
        ['Workers at end per player', s.avgWorkers],
        ['Average simulation time per game', `${s.avgMsPerGame} ms`],
      ],
      ['Metric', 'Value'],
    ),
    '',
    '### Board action usage (% of worker moves onto the board)',
    '',
    table(
      Object.entries(s.actionShare)
        .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
        .map(([a, v]) => [a, v ?? 0]),
      ['Action', '%'],
    ),
    '',
    '### Most-taken cards per category (per game)',
    '',
    table(
      cats.map((c) => {
        const list = s.cardsTaken.filter((x) => x.category === c);
        return [c, list.slice(0, 3).map((x) => `${x.name} ${x.perGame}`).join(', ') || '—', list.length];
      }),
      ['Category', 'Top 3', 'Distinct cards taken'],
    ),
    '',
    '### Achievements (claim rate = claimants per reveal ÷ players)',
    '',
    table(s.achievements.map((a) => [a.name, a.revealed, `${a.claimRate}%`]), ['Achievement', 'Revealed', 'Claim rate']),
    '',
    '### Agendas (average LP when held)',
    '',
    table(s.agendas.map((a) => [a.name, a.held, a.avgLp]), ['Agenda', 'Held', 'Avg LP']),
    '',
  ].join('\n');
}

const md = [
  '# Chronotechnia — Balance Simulation Report',
  '',
  `Generated ${new Date().toISOString().slice(0, 10)} by \`npm run simulate\` — ${games} games per player count, seed \`${seed}\`, config overrides \`${JSON.stringify(config)}\`.`,
  '',
  'Players are the greedy one-ply heuristic bot (`src/game/ai/Bot.ts`). Bot play is not expert play: treat these numbers as',
  'signals for where to look (unused actions, never-completed Projects, unclaimed Achievements, runaway LP sources), not as verdicts.',
  '',
  ...sections,
].join('\n');

if (out) writeFileSync(out, md);
if (json) writeFileSync(json, JSON.stringify(raw, null, 2));
if (!out) console.log(md);
else console.log(`Report written to ${out}`);
