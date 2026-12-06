import type { GameState, Standing } from '../types/game';
import { scoreBreakdown } from './ScoringEngine';

/**
 * Endgame (RD-39 … RD-41).
 *  • When Temporal Restoration reaches the target at the end of a turn — or (RD-105) a player has completed
 *    `config.endProjects` (5) Projects — the FINAL ROUND begins:
 *    play continues until the round is complete (the turn would pass back to the first player),
 *    so every player has taken the same number of turns.
 *  • Optional hard stop: `config.roundLimit` full rounds.
 *  • Then the game finishes: private Agendas are scored and players are ranked.
 *    Ties: most LP, then fewest personal TF, then most completed Projects; still tied → shared rank.
 */
export function rankPlayers(state: GameState): Standing[] {
  const rows = state.players.map((p) => {
    const b = scoreBreakdown(state, p.index);
    return {
      player: p.index,
      rank: 0,
      ...b,
      tf: p.inventory.tf,
      completedProjects: p.assets.projects.filter((x) => x.stage === 4).length,
    };
  });
  const cmp = (a: Standing, b: Standing) => b.total - a.total || a.tf - b.tf || b.completedProjects - a.completedProjects;
  rows.sort((a, b) => cmp(a, b) || a.player - b.player);
  rows.forEach((r, i) => {
    const prev = rows[i - 1];
    r.rank = prev && cmp(prev, r) === 0 ? prev.rank : i + 1;
  });
  return rows;
}

/** Called by endTurn before the turn passes on. Returns log lines. Mutates the draft. */
export function checkEndgame(draft: GameState, nextPlayer: number): { lines: string[]; finished: boolean } {
  const lines: string[] = [];
  if (draft.status === 'playing') {
    const trDone = draft.temporalRestoration >= draft.config.trTarget;
    // RD-105: a player who has completed 5 Projects also ends the game (in this round).
    const need = draft.config.endProjects ?? 5;
    const builder = need > 0 ? draft.players.find((p) => p.assets.projects.filter((x) => x.stage === 4).length >= need) : undefined;
    if (trDone || builder) {
      draft.status = 'finalRound';
      draft.finalRoundFrom = draft.turnNumber;
      const why = trDone
        ? `Temporal Restoration ${draft.temporalRestoration}/${draft.config.trTarget} reached`
        : `${builder!.name} has completed ${need} Projects`;
      lines.push(`${why} — FINAL ROUND: play continues until the round is complete`);
    }
  }
  const roundComplete = nextPlayer === 0;
  const completedRounds = Math.floor(draft.turnNumber / draft.players.length);
  const limitHit = draft.config.roundLimit > 0 && roundComplete && completedRounds >= draft.config.roundLimit;
  if ((draft.status === 'finalRound' && roundComplete) || limitHit) {
    draft.status = 'finished';
    draft.standings = rankPlayers(draft);
    const winners = draft.standings.filter((s) => s.rank === 1).map((s) => draft.players[s.player]!.name);
    lines.push(
      `${limitHit && draft.finalRoundFrom === null ? `Round limit (${draft.config.roundLimit}) reached. ` : ''}GAME OVER — ${winners.join(' & ')} ${winners.length > 1 ? 'share the' : 'wins with'} ${draft.standings[0]!.total} LP`,
    );
    return { lines, finished: true };
  }
  return { lines, finished: false };
}
