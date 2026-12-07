import { describe, expect, it } from 'vitest';
import { AGENDAS } from '../data/cards';
import { playBotTurn } from '../ai/Bot';
import { rankPlayers } from '../engine/EndgameEngine';
import { createGame, replayGame, turnBoundaries } from '../engine/GameEngine';
import { applyAll, applyCommand } from '../engine/TurnEngine';
import { defaultTrTarget } from '../rules/config';
import type { Command, GameState } from '../types/game';
import { deserializeGame, serializeGame } from '../utils/serialization';
import { setupGame } from './helpers';

const gateCw: Command = { type: 'ROTATE', mechanism: 'gate', direction: 'cw', notches: 1 };
const pass: Command = { type: 'PASS_MOVEMENT' };
const passTurn = [gateCw, pass];

describe('endgame', () => {
  it('default TR target scales with player count; explicit targets are kept', () => {
    expect([2, 3, 4].map(defaultTrTarget)).toEqual([10, 15, 20]); // RD-100: 5 × players
    expect(createGame({ seed: 1, players: [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }] }).config.trTarget).toBe(10);
    expect(createGame({ seed: 1, players: [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }], config: { trTarget: 7 } }).config.trTarget).toBe(7);
  });

  it('reaching the TR target on the first player’s turn starts a final round; the game ends when the round completes', () => {
    let s = setupGame();
    s.temporalRestoration = s.config.trTarget; // e.g. a Project was just completed
    s = applyAll(s, passTurn); // P0's turn ends → final round
    expect(s.status).toBe('finalRound');
    expect(s.finalRoundFrom).toBe(1);
    expect(s.currentPlayer).toBe(1);
    s = applyAll(s, passTurn); // P1 completes the round → game over
    expect(s.status).toBe('finished');
    expect(s.standings).toHaveLength(2);
    expect(applyCommand(s, gateCw).ok).toBe(false);
    expect(s.log.some((e) => e.kind === 'endgame' && e.text.startsWith('GAME OVER'))).toBe(true);
  });

  it('reaching the target on the last player’s turn ends the game immediately (equal turns)', () => {
    let s = applyAll(setupGame(), passTurn);
    s.temporalRestoration = 99;
    s = applyAll(s, passTurn);
    expect(s.status).toBe('finished');
    expect(s.turnNumber).toBe(3);
  });

  it('RD-105: a player with 5 completed Projects starts the final round, even below the TR target', () => {
    let s = setupGame();
    const ids = ['PRJ-01', 'PRJ-07', 'PRJ-13', 'PRJ-19', 'PRJ-25'];
    s.players[1]!.assets.projects = ids.slice(0, 4).map((id) => ({ id, stage: 4 as const }));
    s = applyAll(s, passTurn);
    expect(s.status).toBe('playing'); // 4 completed: not yet
    s.players[1]!.assets.projects.push({ id: ids[4]!, stage: 4 });
    s = applyAll(s, passTurn); // P1's turn ends the round with 5 completed → game over at once
    expect(s.temporalRestoration).toBeLessThan(s.config.trTarget);
    expect(s.status).toBe('finished');
    expect(s.log.some((e) => /has completed 5 Projects — FINAL ROUND/.test(e.text))).toBe(true);
  });

  it('RD-105: the Project trigger can be switched off', () => {
    let s = setupGame();
    s.config.endProjects = 0;
    s.players[0]!.assets.projects = ['PRJ-01', 'PRJ-07', 'PRJ-13', 'PRJ-19', 'PRJ-25'].map((id) => ({ id, stage: 4 as const }));
    s = applyAll(s, [...passTurn, ...passTurn]);
    expect(s.status).toBe('playing');
  });

  it('an optional round limit stops the game', () => {
    let s = setupGame();
    s.config.roundLimit = 2;
    s = applyAll(s, [...passTurn, ...passTurn, ...passTurn]);
    expect(s.status).toBe('playing');
    s = applyAll(s, passTurn);
    expect(s.status).toBe('finished');
  });

  it('ranks by total, then fewer TF, then more completed Projects; full ties share a rank; Agendas count', () => {
    const s = setupGame();
    s.players[0]!.legacyPoints = 10;
    s.players[1]!.legacyPoints = 10;
    s.players[0]!.assets.agendas = [];
    s.players[1]!.assets.agendas = [];
    expect(rankPlayers(s).map((r) => r.rank)).toEqual([1, 1]);
    s.players[1]!.inventory.tf = 1;
    s.players[1]!.legacyPoints = 11; // 11 − 1 = 10, tied on total but more TF
    expect(rankPlayers(s).map((r) => r.player)).toEqual([0, 1]);
    expect(rankPlayers(s).map((r) => r.rank)).toEqual([1, 2]);
    s.players[1]!.assets.agendas = [AGENDAS.find((a) => a.name === 'Wealthy Patrons')!.id]; // 1 LP per resource (max 15, RD-108)
    expect(rankPlayers(s)[0]!.player).toBe(1);
  });
});

describe('history and deterministic replay', () => {
  /** Plays a few turns with real decisions, from an untouched createGame (replayable). */
  function playSome(turns: number): GameState {
    let s = createGame({ seed: 'replay', players: [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }, { name: 'C', color: '#f00' }] });
    for (let t = 0; t < turns; t++) s = playBotTurn(s); // RD-51: rotate + move, or pass
    return s;
  }

  it('records every applied command (and not rejected ones)', () => {
    const s = playSome(6);
    expect(s.history.length).toBeGreaterThanOrEqual(6);
    expect(s.history.every((h) => h.command.type)).toBe(true);
    const before = s.history.length;
    expect(applyCommand(s, { type: 'DECIDE', cardId: null }).ok).toBe(false); // no decision pending
    expect(s.history).toHaveLength(before);
    expect(turnBoundaries(s)).toHaveLength(6);
  });

  it('replaying the recorded commands from the origin reproduces the exact state', () => {
    const s = playSome(15);
    expect(replayGame(s)).toEqual(s);
    const mid = replayGame(s, turnBoundaries(s)[5]!.end)!;
    expect(mid.turnNumber).toBe(7);
  });

  it('replay survives save/load; older saves have no origin and cannot be replayed', () => {
    const s = playSome(4);
    const loaded = deserializeGame(serializeGame(s));
    expect(replayGame(loaded)).toEqual(loaded);
    const old = JSON.parse(serializeGame(s));
    old.schemaVersion = 3;
    delete old.origin;
    delete old.history;
    delete old.status;
    const migrated = deserializeGame(JSON.stringify(old));
    expect(migrated.status).toBe('playing');
    expect(migrated.history).toEqual([]);
    expect(replayGame(migrated)).toBeNull();
  });
});
