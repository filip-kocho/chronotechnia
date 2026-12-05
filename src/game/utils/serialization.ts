import { emptyPile } from '../engine/ResourceEngine';
import { SPACE_BY_ID } from '../data/board';
import { createPhase4Decks, createSupply, emptyAssets, revealAchievements } from '../engine/CardEngine';
import { assignPlayerColors } from '../engine/GameEngine';
import { makeConfig, type RuleConfig } from '../rules/config';
import type { GameState, PlayerState } from '../types/game';

/**
 * Rules added by later designer rulings are absent from older saves. Those games continue under the
 * rules they were started with, so their recorded history still replays exactly:
 *  RD-44 spotRestriction → 'any' · RD-48 movementColumn → 'any' · RD-49 startingWorkerSpot → 'labEntrance' ·
 *  RD-50 originGateDeployment → 'wild' · RD-51 passRule → 'afterRotation', no personal pass TF.
 */
function keepOriginalRules(cfg: RuleConfig): Partial<RuleConfig> {
  const c = cfg as Partial<RuleConfig>;
  return {
    ...cfg,
    spotRestriction: c.spotRestriction ?? 'any',
    movementColumn: c.movementColumn ?? 'any',
    startingWorkerSpot: c.startingWorkerSpot ?? 'labEntrance',
    originGateDeployment: c.originGateDeployment ?? 'wild',
    passRule: c.passRule ?? 'afterRotation',
    passPersonalTf: c.passPersonalTf ?? 0,
    marketRefill: c.marketRefill ?? 'immediate',
    achievementMode: c.achievementMode ?? 'fixedTiers',
    cardHand: c.cardHand ?? false,
    freeHandPlay: c.freeHandPlay ?? false,
    typeTokens: c.typeTokens ?? false,
    // RD-85: older saves had one price for every token.
    typeTokenCosts: c.typeTokenCosts ?? ((n: number) => ({ examine: n, license: n, contract: n }))((c as { typeTokenCost?: number }).typeTokenCost ?? 3),
    freeRotation: c.freeRotation ?? false,
    mandatoryActions: c.mandatoryActions ?? false,
    recalibrate: c.recalibrate ?? false,
    enhancementMarketSize: c.enhancementMarketSize ?? 4,
  };
}

export function serializeGame(state: GameState): string {
  return JSON.stringify(state);
}

/**
 * Parse and migrate a save.
 *  • schema 1 (Phases 1–2): gains a dealt card supply, empty assets, no pending decision.
 *  • schema 2 (Phase 3): gains Mastery / Agenda / Enhancement decks, revealed Achievements,
 *    starting Agendas, empty Masteries and wheel Enhancement slots.
 *  • schema 3 (Phase 4): gains endgame status and an empty history (no replay origin).
 */
export function deserializeGame(json: string): GameState {
  const data = JSON.parse(json) as Record<string, unknown> & Partial<GameState>;
  if (!data || typeof data !== 'object') throw new Error('Save data is not an object');
  const version = data.schemaVersion as number | undefined;
  if (version !== 1 && version !== 2 && version !== 3 && version !== 4) throw new Error(`Unsupported save schema ${String(version)}`);
  const required = ['config', 'players', 'workers', 'board', 'turn', 'currentPlayer', 'turnNumber'] as const;
  for (const key of required) if (data[key] === undefined) throw new Error(`Save data missing "${key}"`);

  // RD-64 and RD-90 changed the science card catalog (now 5 types × 6 cards in every deck). Saves dealt from an older
  // catalog name cards that no longer exist or now mean other cards, so they are refused rather than loaded wrongly.
  const decks = (data.supply as { projectDecks?: Record<string, unknown> } | undefined)?.projectDecks;
  if (decks && !('structural' in decks)) {
    throw new Error('this game was saved with the card catalog from before five types per deck (RD-90); please start a new game');
  }
  // RD-68 rebuilt the Future (three actions, nine spots): a worker standing on a spot that no longer exists
  // cannot be placed, so such saves are refused.
  const workers = (data.workers ?? []) as { location?: { zone?: string; spaceId?: string } }[];
  const savedPlayers = (data.players ?? []) as { gateWheel?: { tiles?: string[] } }[];
  if (savedPlayers.some((p) => p.gateWheel?.tiles?.includes('epsilon'))) {
    throw new Error('this game was saved on the five-Gate board (before RD-69 removed Gate Epsilon); please start a new game');
  }
  if (workers.some((w) => w.location?.zone === 'board' && w.location.spaceId && !SPACE_BY_ID.has(w.location.spaceId))) {
    throw new Error('this game was saved on the board from before the three Future actions (RD-68); please start a new game');
  }
  const state = data as unknown as GameState;
  const config = makeConfig({ ...keepOriginalRules(state.config), playerCount: state.players.length });
  let { rngState } = state;

  let supply = state.supply;
  if (!supply) {
    const dealt = createSupply(rngState, config);
    supply = dealt.supply;
    rngState = dealt.rngState;
  } else if (!supply.masteryDeck) {
    const extra = createPhase4Decks(rngState, config);
    supply = { ...supply, ...extra.decks };
    rngState = extra.rngState;
  }

  let achievements = state.achievements;
  if (!achievements) {
    const r = revealAchievements(rngState, config);
    achievements = r.achievements;
    rngState = r.rngState;
  }

  const players: PlayerState[] = state.players.map((p) => {
    const assets = { ...emptyAssets(), ...(p.assets ?? {}) };
    if (!p.assets?.agendas) assets.agendas = supply.agendaDeck.splice(0, config.startingAgendas);
    return {
      ...p,
      assets,
      gateWheel: { ...p.gateWheel, enhancements: p.gateWheel.enhancements ?? p.gateWheel.sectors.map(() => null) },
      professionWheel: { ...p.professionWheel, enhancements: p.professionWheel.enhancements ?? p.professionWheel.sectors.map(() => null) },
    };
  });
  // Player colours are always the red / blue / green / yellow palette.
  const colors = assignPlayerColors(players.map((p) => p.color));
  players.forEach((p, i) => (p.color = colors[i]!));
  const origin = state.origin
    ? {
        ...state.origin,
        // Games saved before RD-44 keep the rules they were played with, so their history still replays.
        config: makeConfig({ ...keepOriginalRules(state.origin.config), playerCount: state.origin.players.length }),
        players: state.origin.players.map((p, i) => ({ ...p, color: colors[i]! })),
      }
    : null;

  return {
    ...state,
    schemaVersion: 4,
    // Phase 5 (schema 4): endgame state and history. Older games cannot be replayed (no origin).
    status: state.status ?? 'playing',
    finalRoundFrom: state.finalRoundFrom ?? null,
    standings: state.standings ?? null,
    origin,
    history: state.history ?? [],
    config,
    rngState,
    supply,
    achievements,
    players,
    turn: { ...state.turn, pending: state.turn.pending ?? null },
    board: { ...state.board, outpost: state.board.outpost ?? emptyPile(), basins: state.board.basins ?? { P3: 0, P4: 0 } }, // RD-72 / RD-73
  };
}
