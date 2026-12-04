/**
 * Design analysis: bot-vs-bot games on the current default rules, with diagnostics on why players pass,
 * where workers go, how far the science chain gets and where Legacy Points come from.
 *
 *   npx vite-node scripts/analyze.ts [games=12] [rounds=30] [players=2,3,4] [configJson]
 */
import { createGame } from '../src/game/engine/GameEngine';
import { applyCommand } from '../src/game/engine/TurnEngine';
import { getLegalMoves } from '../src/game/engine/MovementEngine';
import { playBotTurn } from '../src/game/ai/Bot';
import { scoreBreakdown } from '../src/game/engine/ScoringEngine';
import { getSpace, SEGMENT_BY_ID } from '../src/game/data/board';
import { cloneState } from '../src/game/utils/clone';
import type { RuleConfig } from '../src/game/rules/config';
import type { GameState } from '../src/game/types/game';

const games = Number(process.argv[2] ?? 12);
const rounds = Number(process.argv[3] ?? 30);
const counts = (process.argv[4] ?? '2,3,4').split(',').map(Number);
const extra = JSON.parse(process.argv[5] ?? '{}') as Partial<RuleConfig>;

/** Can any affordable single rotation lead to a legal move? */
function anyRotationWorks(s: GameState): boolean {
  for (const mechanism of ['gate', 'profession', 'future'] as const)
    for (const direction of ['cw', 'ccw'] as const)
      for (let n = 1; n <= s.config.maxNotches[mechanism]; n++)
        if (applyCommand(s, { type: 'ROTATE', mechanism, direction, notches: n }).ok) return true;
  return false;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const f1 = (x: number) => (Math.round(x * 10) / 10).toFixed(1);
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : '–');

for (const players of counts) {
  const agg = {
    turns: 0, passes: 0, forced: 0, poverty: 0, geometry: 0,
    deploy: 0, toPresent: 0, toFuture: 0, returns: 0, cardSpot: 0,
    actions: {} as Record<string, number>,
    recal: 0, built: 0, builtFromHand: 0, reserved: 0, techs: 0, facs: 0, projStarted: 0, projToHand: 0,
    stage2: 0, stage3: 0, completed: 0, tr: 0, trEnds: 0,
    handEnd: 0, workersEnd: 0, tfEnd: 0, resEnd: 0, artifacts: 0, masteries: 0, tfGained: 0, tfRemoved: 0, maxWorkers: 0,
    lp: { projects: 0, achievements: 0, agendas: 0, other: 0, tfPenalty: 0, total: 0 },
    winnerLp: 0, spread: 0, seatWins: Array(players).fill(0) as number[], ms: 0,
  };
  for (let g = 0; g < games; g++) {
    const t0 = Date.now();
    let s = createGame({
      seed: `analyze-${players}p-${g}`,
      players: Array.from({ length: players }, (_, i) => ({ name: `B${i}`, color: '#888' })),
      config: { roundLimit: rounds, ...extra },
    });
    while (s.status !== 'finished') {
      const before = s.history.length;
      const can = anyRotationWorks(s);
      let povertyCase = false;
      if (!can) {
        const rich = cloneState(s);
        const p = rich.players[rich.currentPlayer]!;
        p.inventory = { materials: 99, knowledge: 99, credits: 99, energy: 99, tf: p.inventory.tf };
        povertyCase = anyRotationWorks(rich);
      }
      const tfBefore = s.players.map((p) => p.inventory.tf);
      s = playBotTurn(s);
      s.players.forEach((p, i) => {
        const d = p.inventory.tf - tfBefore[i]!;
        if (d > 0) agg.tfGained += d;
        else agg.tfRemoved -= d;
      });
      agg.turns++;
      const cmds = s.history.slice(before).map((h) => h.command);
      if (cmds.some((c) => c.type === 'PASS_MOVEMENT')) {
        agg.passes++;
        if (!can) {
          agg.forced++;
          if (povertyCase) agg.poverty++;
          else agg.geometry++;
        }
      }
      for (const c of cmds) {
        if (c.type === 'MOVE_WORKER' && c.to.zone === 'board') {
          const a = SEGMENT_BY_ID.get(getSpace(c.to.spaceId).segmentId)!.actionId;
          agg.actions[a] = (agg.actions[a] ?? 0) + 1;
        }
        if (c.type === 'MOVE_WORKER' && c.to.zone === 'lab-card') agg.cardSpot++;
        if (c.type === 'RECALIBRATE') agg.recal++;
        if (c.type === 'DECIDE' && c.cardId) {
          if (c.how === 'build') agg.built++;
          if (c.how === 'fromHand') agg.builtFromHand++;
          if (c.how === 'reserve') agg.reserved++;
        }
      }
      void getLegalMoves;
    }
    for (const e of s.log) {
      if (e.kind === 'move') {
        if (e.text.includes('Origin → Lab')) agg.returns++;
        else if (/Lab → P\d/.test(e.text)) agg.deploy++;
        else if (/→ M\d/.test(e.text)) agg.toPresent++;
        else if (/→ F\d/.test(e.text)) agg.toFuture++;
      }
      if (e.kind === 'card' && /Initiated Project/.test(e.text)) agg.projStarted++;
      if (e.kind === 'card' && /Reserved Project/.test(e.text)) agg.projToHand++;
    }
    for (const p of s.players) {
      agg.techs += p.assets.technologies.length;
      agg.facs += p.assets.facilities.length;
      agg.stage2 += p.assets.projects.filter((x) => x.stage >= 2).length;
      agg.stage3 += p.assets.projects.filter((x) => x.stage >= 3).length;
      agg.completed += p.assets.projects.filter((x) => x.stage >= 4).length;
      agg.handEnd += p.assets.hand?.length ?? 0;
      agg.artifacts += p.assets.artifacts.length;
      agg.masteries += p.assets.masteries.length;
      agg.maxWorkers = Math.max(agg.maxWorkers, s.workers.filter((w) => w.owner === p.index).length);
      agg.workersEnd += s.workers.filter((w) => w.owner === p.index).length;
      agg.tfEnd += p.inventory.tf;
      agg.resEnd += p.inventory.materials + p.inventory.knowledge + p.inventory.credits + p.inventory.energy;
      const b = scoreBreakdown(s, p.index);
      for (const k of Object.keys(agg.lp) as (keyof typeof agg.lp)[]) agg.lp[k] += b[k];
    }
    const st = s.standings!;
    agg.winnerLp += st[0]!.total;
    agg.spread += st[0]!.total - st[st.length - 1]!.total;
    agg.seatWins[st[0]!.player]!++;
    agg.tr += s.temporalRestoration;
    if (s.finalRoundFrom !== null) agg.trEnds++;
    agg.ms += Date.now() - t0;
    process.stderr.write(`\r${players}p ${g + 1}/${games}`);
  }
  process.stderr.write('\n');
  const pp = games * players;
  const per = (x: number) => f1(x / pp);
  const moves = Object.values(agg.actions).reduce((a, b) => a + b, 0);
  console.log(`\n## ${players} players — ${games} games × ${rounds} rounds (${Math.round(agg.ms / games)} ms/game)`);
  console.log(`| Metric | Value |\n|---|---|`);
  console.log(`| Turns that are passes | ${pct(agg.passes, agg.turns)} (forced ${pct(agg.forced, agg.passes)}: poverty ${agg.poverty}, geometry ${agg.geometry}) |`);
  console.log(`| Turns that are Recalibrations | ${pct(agg.recal, agg.turns)} |`);
  console.log(`| Moves per player: deploy · →Present · →Future · return · card spot | ${per(agg.deploy)} · ${per(agg.toPresent)} · ${per(agg.toFuture)} · ${per(agg.returns)} · ${per(agg.cardSpot)} |`);
  console.log(`| Action share | ${Object.entries(agg.actions).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pct(v, moves)}`).join(', ')} |`);
  console.log(`| Tech/Fac built from market · from hand · reserved (per player) | ${per(agg.built)} · ${per(agg.builtFromHand)} · ${per(agg.reserved)} |`);
  console.log(`| Owned at end: Technologies · Facilities | ${per(agg.techs)} · ${per(agg.facs)} |`);
  console.log(`| Projects: started · to hand · ≥Researched · ≥Implemented · Completed | ${per(agg.projStarted)} · ${per(agg.projToHand)} · ${per(agg.stage2)} · ${per(agg.stage3)} · ${per(agg.completed)} |`);
  console.log(`| TR reached (game) · games ended by TR | ${f1(agg.tr / games)} / target ${8 * players} · ${agg.trEnds}/${games} |`);
  console.log(`| End: hand · workers · personal TF · resources (per player) | ${per(agg.handEnd)} · ${per(agg.workersEnd)} · ${per(agg.tfEnd)} · ${per(agg.resEnd)} |`);
  const l = agg.lp;
  console.log(`| LP per player: projects · achievements · agendas · other · −TF = total | ${per(l.projects)} · ${per(l.achievements)} · ${per(l.agendas)} · ${per(l.other)} · −${per(l.tfPenalty)} = ${per(l.total)} |`);
  console.log(`| **Targets** — passes · returns per round · Artifacts · Technologies · Projects done · TF resolved · workers | ${pct(agg.passes, agg.turns)} (<5%) · ${pct(agg.returns, agg.turns)} (20–30%) · ${per(agg.artifacts)} (6–8) · ${per(agg.techs)} (5–7) · ${per(agg.completed)} (3–5) · ${pct(agg.tfRemoved, agg.tfGained)} (50–80%) · ${per(agg.workersEnd)}, max ${agg.maxWorkers} (10–15) |`);
  console.log(`| Masteries owned at end | ${per(agg.masteries)} |`);
  console.log(`| Winner LP · winner–last spread | ${f1(agg.winnerLp / games)} · ${f1(agg.spread / games)} |`);
  console.log(`| Wins by seat | ${agg.seatWins.join(' · ')} |`);
  void mean;
}
