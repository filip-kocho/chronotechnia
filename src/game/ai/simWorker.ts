/// <reference lib="webworker" />
import type { RuleConfig } from '../rules/config';
import { simulateGame, summarize, type GameResult } from './Simulation';

/** Runs bot simulations off the main thread for the Simulation Lab. */
export interface SimRequest {
  games: number;
  players: number;
  seed: string;
  config: Partial<RuleConfig>;
  maxTurns: number;
}

self.onmessage = (e: MessageEvent<SimRequest>) => {
  const { games, players, seed, config, maxTurns } = e.data;
  const results: GameResult[] = [];
  for (let g = 0; g < games; g++) {
    const r = simulateGame(`${seed}-${g}`, players, config, maxTurns);
    results.push(r);
    self.postMessage({ type: 'progress', done: g + 1, games, last: { turns: r.turns, endReason: r.endReason, ms: r.ms } });
  }
  self.postMessage({ type: 'done', summary: summarize(results, players) });
};
