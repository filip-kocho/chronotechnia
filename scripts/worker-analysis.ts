/**
 * Worker balance analysis: board spots, return rewards, card bonuses per profession, then real use in bot games.
 *   npx vite-node scripts/worker-analysis.ts [games=4] [players=4] [rounds=80]
 */
import { ACTIONS, PROFESSION_RETURN_REWARD, SEGMENTS, SPACES, getSpace } from '../src/game/data/board';
import { ALL_CARDS } from '../src/game/data/cards';
import { PROFESSIONS, type Profession } from '../src/game/types/board';
import { createGame } from '../src/game/engine/GameEngine';
import { applyCommand } from '../src/game/engine/TurnEngine';
import { SMART_WEIGHTS, chooseTurn } from '../src/game/ai/Bot';
import type { GameState } from '../src/game/types/game';

const games = Number(process.argv[2] ?? 4);
const players = Number(process.argv[3] ?? 4);
const rounds = Number(process.argv[4] ?? 80);

const out: string[] = [];
const say = (s = '') => out.push(s);

// ── 1. Board spots per profession ─────────────────────────────────────────
say('## Board spots per profession\n');
say('| Profession | Primary spots (action) | Secondary spots (action) | Count P / S |');
say('|---|---|---|---|');
for (const p of PROFESSIONS) {
  const prim = SPACES.filter((s) => s.preferred === p);
  const sec = SPACES.filter((s) => s.secondary === p);
  const name = (ids: typeof SPACES) => ids.map((s) => `${SEGMENTS.find((g) => g.id === s.segmentId)!.name} (${s.timeline})`).join(', ') || '—';
  say(`| ${p} | ${name(prim)} | ${name(sec)} | ${prim.length} / ${sec.length} |`);
}
const neutral = SPACES.filter((s) => !s.preferred && !s.secondary);
say(`\nNeutral spots (any profession): ${neutral.length} — ${SEGMENTS.map((g) => `${g.name} ${neutral.filter((s) => s.segmentId === g.id).length}`).filter((t) => !t.endsWith(' 0')).join(' · ')}`);
say(`Total spots: ${SPACES.length}\n`);

say('## Actions per timeline (spots: primary / secondary / neutral)\n');
say('| Timeline | Action | Primary | Secondary | Neutral | Summary |');
say('|---|---|---|---|---|---|');
for (const g of SEGMENTS) {
  const sp = g.spaceIds.map(getSpace);
  const pr = sp.filter((s) => s.preferred).map((s) => s.preferred).join(', ') || '—';
  const se = sp.filter((s) => s.secondary).map((s) => s.secondary).join(', ') || '—';
  say(`| ${g.timeline} | ${g.name} | ${pr} | ${se} | ${sp.filter((s) => !s.preferred && !s.secondary).length} | ${ACTIONS[g.actionId].summary} |`);
}

// ── 2. Returns ────────────────────────────────────────────────────────────
say('\n## Returns to the Lab\n');
const CARD_SPOT: Record<Profession, string> = {
  explorer: 'Explorer spot (between the wheels): install a Wheel Enhancement',
  engineer: 'Technology card: activate it',
  scientist: 'Project card: develop one stage',
  architect: 'Facility card: operate or upgrade it',
  chronomancer: 'Temporal Mastery card: recharge it',
};
say('| Profession | Return track (spot n) | Card spot | Cards / passives that boost its return |');
say('|---|---|---|---|');
for (const p of PROFESSIONS) {
  const r = PROFESSION_RETURN_REWARD[p];
  const boosts = ALL_CARDS.filter((c) => JSON.stringify(c).includes(`"returnBonus","profession":"${p}"`)).map((c) => c.name);
  say(`| ${p} | ${r === 'removeTf' ? 'remove n TF' : `+n ${r}`} | ${CARD_SPOT[p]} | ${boosts.length}: ${boosts.join(', ') || '—'} |`);
}

// ── 3. Real use in bot games ──────────────────────────────────────────────
type Stat = { deployP: number; deployS: number; deployN: number; present: number; future: number; trackReturn: number; cardReturn: number; recal: number; owned: number };
const stat: Record<Profession, Stat> = Object.fromEntries(
  PROFESSIONS.map((p) => [p, { deployP: 0, deployS: 0, deployN: 0, present: 0, future: 0, trackReturn: 0, cardReturn: 0, recal: 0, owned: 0 }]),
) as never;
for (let g = 0; g < games; g++) {
  let s: GameState = createGame({ seed: `wa-${g}`, players: Array.from({ length: players }, (_, i) => ({ name: `P${i + 1}`, color: '#888' })) });
  while (s.status !== 'finished' && s.turnNumber <= rounds * players) {
    for (const c of chooseTurn(s, SMART_WEIGHTS)) {
      if (c.type === 'MOVE_WORKER' || c.type === 'RECALIBRATE') {
        const w = s.workers.find((x) => x.id === c.workerId)!;
        const st = stat[w.profession];
        if (c.type === 'RECALIBRATE') st.recal++;
        else if (c.to.zone === 'board') {
          const sp = getSpace(c.to.spaceId);
          const kind = sp.preferred === w.profession ? 'deployP' : sp.secondary === w.profession ? 'deployS' : 'deployN';
          st[kind]++;
          if (sp.timeline === 'present') st.present++;
          if (sp.timeline === 'future') st.future++;
        } else if (c.to.zone === 'lab-card') st.cardReturn++;
        else st.trackReturn++;
      }
      const r = applyCommand(s, c);
      if (!r.ok) throw new Error(r.error);
      s = r.state;
    }
  }
  for (const w of s.workers) stat[w.profession].owned += 1 / (games * players);
}
const per = (n: number) => (n / (games * players)).toFixed(1);
say(`\n## Real use — ${games} games × ${players} players × ${rounds} rounds, smart bots (per player per game)\n`);
say('| Profession | On primary | On secondary | On neutral | of them Present | of them Future | Back to track | Back to a card | Recalibrated | Workers at end |');
say('|---|---|---|---|---|---|---|---|---|---|');
for (const p of PROFESSIONS) {
  const x = stat[p];
  say(`| ${p} | ${per(x.deployP)} | ${per(x.deployS)} | ${per(x.deployN)} | ${per(x.present)} | ${per(x.future)} | ${per(x.trackReturn)} | ${per(x.cardReturn)} | ${per(x.recal)} | ${x.owned.toFixed(1)} |`);
}
console.log(out.join('\n'));
