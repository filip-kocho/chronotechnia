/**
 * One full game traced turn by turn, ending on Temporal Restoration (or a safety cap).
 *   npx vite-node scripts/trace-game.ts [players=4] [capRounds=200] [seed=trace-1]
 * Players use PLANNER_WEIGHTS: science planning plus a backward chain from the Projects they hold.
 */
import { createGame } from '../src/game/engine/GameEngine';
import { applyCommand } from '../src/game/engine/TurnEngine';
import { PLANNER_WEIGHTS, chooseTurn } from '../src/game/ai/Bot';
import { getCard, getProject } from '../src/game/data/cards';
import { SEGMENT_BY_ID, getSpace } from '../src/game/data/board';
import { rankPlayers } from '../src/game/engine/EndgameEngine';
import type { GameState } from '../src/game/types/game';

const players = Number(process.argv[2] ?? 4);
const cap = Number(process.argv[3] ?? 200);
const seed = process.argv[4] ?? 'trace-1';

let s: GameState = createGame({ seed, players: Array.from({ length: players }, (_, i) => ({ name: `P${i + 1}`, color: '#888' })) });
const actions: Record<string, number> = {};
const returns: Record<string, number> = {};
const decisions: Record<string, number> = {};
let recal = 0, passes = 0;
const events: string[] = [];
const snapshots: string[] = [];
const round = () => Math.ceil((s.turnNumber - 1) / players) || 0;
const types = (ids: string[]) => new Set(ids.map((id) => getCard(id).type));

function snapshot() {
  const rows = s.players.map((p, i) => {
    const hand = p.assets.hand ?? [];
    const hc = (cat: string) => hand.filter((h) => getCard(h.id).category === cat).length;
    const proj = p.assets.projects.map((x) => x.stage).join('') || '–';
    return `P${i + 1}: A${p.assets.artifacts.length}/${types(p.assets.artifacts).size}t T${p.assets.technologies.length}/${types(p.assets.technologies.map((t) => (typeof t === 'string' ? t : (t as { id: string }).id))).size}t F${p.assets.facilities.length}/${types(p.assets.facilities.map((f) => f.id)).size}t · hand P${hc('project')} T${hc('technology')} F${hc('facility')} · projects [${proj}] · W${s.workers.filter((w) => w.owner === i).length}`;
  });
  snapshots.push(`round ${round()} — TR ${s.temporalRestoration}/${s.config.trTarget}\n  ${rows.join('\n  ')}`);
}

const t0 = Date.now();
let lastSnap = -1;
while (s.status !== 'finished' && s.turnNumber <= cap * players) {
  const pi = s.currentPlayer;
  const before = s.players[pi]!;
  const stagesBefore = new Map(before.assets.projects.map((x) => [x.id, x.stage]));
  const trBefore = s.temporalRestoration;
  for (const c of chooseTurn(s, PLANNER_WEIGHTS)) {
    if (c.type === 'MOVE_WORKER') {
      if (c.to.zone === 'board') { const a = SEGMENT_BY_ID.get(getSpace(c.to.spaceId).segmentId)!; actions[a.name] = (actions[a.name] ?? 0) + 1; }
      else if (c.to.zone === 'lab-card') { const k = `${getCard(c.to.cardId).category} (${c.to.mode})`; returns[k] = (returns[k] ?? 0) + 1; }
      else returns[c.to.zone] = (returns[c.to.zone] ?? 0) + 1;
    }
    if (c.type === 'DECIDE') { const k = c.cardId ? `${getCard(c.cardId).category}: ${c.how ?? 'take'}` : 'nothing'; decisions[k] = (decisions[k] ?? 0) + 1; }
    if (c.type === 'RECALIBRATE') recal++;
    if (c.type === 'PASS_MOVEMENT') passes++;
    const r = applyCommand(s, c);
    if (!r.ok) throw new Error(r.error);
    s = r.state;
  }
  const after = s.players[pi]!;
  for (const x of after.assets.projects) {
    const b = stagesBefore.get(x.id);
    if (b === undefined) events.push(`r${round()} P${pi + 1} started ${getProject(x.id).name} (${getProject(x.id).type}, needs ${getProject(x.id).requires.join('+')})`);
    else if (x.stage > b) events.push(`r${round()} P${pi + 1} developed ${getProject(x.id).name} → stage ${x.stage}${x.stage >= 4 ? ' COMPLETED' : ''}`);
  }
  if (s.temporalRestoration > trBefore) events.push(`r${round()} TR ${trBefore} → ${s.temporalRestoration}`);
  if (round() % 20 === 0 && round() !== lastSnap && (s.turnNumber - 1) % players === 0) { lastSnap = round(); snapshot(); }
}
snapshot();

const st = s.standings ?? rankPlayers(s);
const sortObj = (o: Record<string, number>) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ');
console.log(`# Traced game — ${players} players, seed ${seed}, project planners`);
console.log(`End: ${s.status === 'finished' ? `Temporal Restoration completed, game over after round ${round()}` : `safety cap (${cap} rounds)`} · TR ${s.temporalRestoration}/${s.config.trTarget} · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
console.log(`Final LP: ${st.map((x) => `${s.players[x.playerIndex]?.name ?? x.playerIndex}: ${x.total}`).join(' · ')}`);
console.log(`\n## Timeline (every 20 rounds)\n${snapshots.join('\n')}`);
console.log(`\n## Project events\n${events.join('\n') || '(none)'}`);
console.log(`\n## Board actions taken\n${sortObj(actions)}`);
console.log(`\n## Returns\n${sortObj(returns)} · Recalibrate ${recal} · Pass ${passes}`);
console.log(`\n## Card decisions\n${sortObj(decisions)}`);
const sup = s.supply;
console.log(`\n## Supply at the end\nArtifact deck ${sup.artifactDeck.length} · Tech deck ${sup.technologyDeck.length} + market ${sup.technologyMarket.length} · Facility deck ${sup.facilityDeck.length} + market ${sup.facilityMarket.length} · Project decks ${Object.entries(sup.projectDecks).map(([k, v]) => `${k} ${v.length}`).join(' / ')}`);
console.log('\n## Why held Projects never started');
s.players.forEach((p, i) => {
  const owned = types(p.assets.facilities.map((f) => f.id));
  const handProjects = (p.assets.hand ?? []).filter((h) => getCard(h.id).category === 'project');
  const ownedList = [...owned].join(', ') || 'none';
  const lines = handProjects.map((h) => {
    const pr = getProject(h.id);
    const missing = pr.requires.filter((t) => !owned.has(t));
    return `${pr.name} (needs ${pr.requires.join('+')}; missing ${missing.join('+') || '—'})`;
  });
  const facs = p.assets.facilities.map((f) => getCard(f.id).type);
  console.log(`P${i + 1}: owns Facilities ${facs.join(', ') || 'none'} (types: ${ownedList}) · hand: ${lines.join('; ') || 'no Projects'}`);
});
