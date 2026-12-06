import { getArtifact, getCard, getMastery } from '../data/cards';
import { PROFESSION_RETURN_REWARD, SEGMENT_BY_ID, getSpace } from '../data/board';
import type { Direction, Mechanism, WorkerSpaceDef } from '../types/board';
import type { ActionChoice, Command, CommandResult, GameState, LogEntry, MoveTarget, PlayerState, TilePicks, Worker } from '../types/game';
import { applyTimelineAction, validateActionChoice } from './ActionEngine';
import { playFromHand, resolveDecision } from './DecisionEngine';
import { RuleError, applyEffects } from './EffectEngine';
import { performCardOperation } from './LabCardEngine';
import { discardRedundantTokens } from './ScientificDependencyEngine';
import { MAX_MASTERY_CHARGES } from '../data/phase4Cards';
import { getLegalMoves, noMoveReason, recalibrateOptions, sameTarget, type MoveOption } from './MovementEngine';
import { collectBonusFor, deployBonusFor, exchangePrice, hasTfShield, masteryCapacityOf, returnBonusFor } from './PassiveEngine';
import { addPiles, canAfford, collectSettled, depositFresh, emptyPile, formatPile, pileIsEmpty, pileOf, settleSlot, subtractResources } from './ResourceEngine';
import {
  applyRotationPlan,
  planRotation,
  selectedGate,
  selectedGateSector,
  selectedProfession,
  selectedProfessionSector,
  type RotationPlan,
} from './RotationEngine';
import { contaminateOnPass, gainPersonalTf, removePersonalTf } from './TemporalFractureEngine';
import { chargedWithHook, spendCharge, triggerEffects, useInstant } from './MasteryEngine';
import { sectorEnhancement, selectedEffects, tileChoicesNeeded } from './EnhancementEngine';
import { claimAchievement, claimableAchievements, claimAchievements } from './ObjectiveEngine';
import { checkEndgame } from './EndgameEngine';
import { roomFor } from './CardLimits';
import { MARKET_IDS, refillAtRoundStart, replaceMarket, rotateMarkets } from './CardEngine';
import { cloneState } from '../utils/clone';
import { toPile } from './EffectEngine';
import type { Pile } from '../types/resources';

const clone = cloneState;

function log(draft: GameState, kind: LogEntry['kind'], text: string): void {
  draft.log.push({ turn: draft.turnNumber, player: draft.currentPlayer, kind, text });
}

const MECH_LABEL: Record<Mechanism, string> = { gate: 'Gate wheel', profession: 'Profession wheel', future: 'Future ring' };

// ── Rotation validation ─────────────────────────────────────────────────────
export type RotationCheck =
  | { ok: true; plan: RotationPlan; after: GameState }
  | { ok: false; error: string; plan?: RotationPlan };

/** Validate a rotation and return the resulting (uncommitted) state. Used by the UI for previews. */
/** RD-63: can any affordable single rotation lead to a legal worker move this turn? */
/** RD-76: the free exchanges (any time on your turn). */
export const EXCHANGES = [
  { give: 'materials', pay: 2, get: 'credits' },
  { give: 'knowledge', pay: 2, get: 'credits' },
  { give: 'credits', pay: 1, get: 'materials' },
  { give: 'credits', pay: 1, get: 'knowledge' },
] as const;

export function canPlaceWorker(state: GameState): boolean {
  if (state.turn.phase !== 'rotate') return false;
  if (state.config.freeRotation) {
    // RD-76: a move now, or after one affordable rotation.
    if (getLegalMoves(state).length) return true;
    for (const mechanism of ['gate', 'profession', 'future'] as const)
      for (const direction of ['cw', 'ccw'] as const)
        for (let n = 1; n <= state.config.maxNotches[mechanism]; n++) {
          const v = validateRotation(state, mechanism, direction, n);
          if (v.ok && getLegalMoves(v.after).length) return true;
        }
    return false;
  }
  for (const mechanism of ['gate', 'profession', 'future'] as const)
    for (const direction of ['cw', 'ccw'] as const)
      for (let n = 1; n <= state.config.maxNotches[mechanism]; n++) if (validateRotation(state, mechanism, direction, n).ok) return true;
  return false;
}

export function validateRotation(
  state: GameState,
  mechanism: Mechanism,
  direction: Direction,
  notches: number,
): RotationCheck {
  if (state.turn.phase !== 'rotate') return { ok: false, error: 'A mechanism has already been rotated this turn.' };
  if (direction !== 'cw' && direction !== 'ccw') return { ok: false, error: 'Unknown direction.' };
  const max = state.config.maxNotches[mechanism];
  if (!Number.isInteger(notches) || notches < 1) return { ok: false, error: 'Rotate at least one notch.' };
  if (notches > max) return { ok: false, error: `At most ${max} notches per manipulation.` };
  // RD-78: a wheel turns in one direction per turn (several wheels may turn).
  const before = state.turn.rotated?.[mechanism];
  if (state.config.freeRotation && before && before !== direction) {
    return { ok: false, error: 'Each wheel turns in one direction per turn.' };
  }

  const plan = planRotation(state, mechanism, direction, notches);
  const player = state.players[state.currentPlayer] as PlayerState;
  if (!canAfford(player.inventory, plan.cost)) {
    return { ok: false, plan, error: `Cannot afford ${formatPile(plan.cost)}.` };
  }

  const after = clone(state);
  applyRotationPlan(after, plan);
  if (state.config.freeRotation) {
    // RD-76: more wheels may turn; the turn still waits for a worker move (or Recalibrate / Pass).
    after.turn = {
      ...state.turn,
      phase: 'rotate',
      rotation: { mechanism, direction, notches, cost: plan.cost },
      mustQualify: false,
      pending: null,
      rotated: { ...state.turn.rotated, [mechanism]: direction },
    };
    return { ok: true, plan, after };
  }
  after.turn = {
    phase: 'move',
    rotation: { mechanism, direction, notches, cost: plan.cost },
    mustQualify: mechanism === 'future',
    pending: null,
  };
  if (mechanism === 'future' && getLegalMoves(after).length === 0) {
    return {
      ok: false,
      plan,
      error: 'Future ring may only turn if you then move a worker Present → Future or return one Future → Origin → Lab.',
    };
  }
  // RD-51: a rotation commits the turn to a move; with no move to make, pass instead of rotating.
  if (state.config.passRule === 'insteadOfRotation' && getLegalMoves(after).length === 0) {
    return { ok: false, plan, error: `${noMoveReason(after)}\nChoose another rotation, or pass without rotating (+1 TF).` };
  }
  return { ok: true, plan, after };
}

// ── Command application ─────────────────────────────────────────────────────
export function applyCommand(state: GameState, command: Command): CommandResult {
  if (state.status === 'finished') return { ok: false, error: 'The game is over.' };
  try {
    const result = applyCommandUnsafe(state, command);
    // RD-103: once a player owns a card of a type, their token of that type is discarded.
    if (result.ok) {
      result.state.players.forEach((p, pi) => {
        // RD-107: a Mastery from an older save keeps at most 3 charges.
        for (const m of (p as PlayerState).assets.masteries) m.charges = Math.min(m.charges, MAX_MASTERY_CHARGES);
        for (const text of discardRedundantTokens(p as PlayerState)) result.state.log.push({ turn: result.state.turnNumber, player: pi, kind: 'card', text });
      });
    }
    // Every applied command is recorded for deterministic replay (Phase 5).
    if (result.ok) result.state.history.push({ turn: state.turnNumber, player: state.currentPlayer, command: structuredClone(command) });
    return result;
  } catch (e) {
    if (e instanceof RuleError) return { ok: false, error: e.message };
    throw e;
  }
}

function applyCommandUnsafe(state: GameState, command: Command): CommandResult {
  switch (command.type) {
    case 'ROTATE': {
      const check = validateRotation(state, command.mechanism, command.direction, command.notches);
      if (!check.ok) return { ok: false, error: check.error };
      const draft = check.after;
      const { plan } = check;
      const player = draft.players[draft.currentPlayer] as PlayerState;
      const sel =
        plan.mechanism === 'gate'
          ? ` → selected Gate ${selectedGate(player)}`
          : plan.mechanism === 'profession'
            ? ` → selected profession ${selectedProfession(draft, draft.currentPlayer)}`
            : '';
      log(
        draft,
        'rotate',
        `${MECH_LABEL[plan.mechanism]} ${plan.notches} notch${plan.notches > 1 ? 'es' : ''} ${plan.direction.toUpperCase()}, paid ${formatPile(plan.cost)}${sel}`,
      );
      return { ok: true, state: draft };
    }
    case 'MOVE_WORKER': {
      if (state.turn.phase !== 'move' && !(state.config.freeRotation && state.turn.phase === 'rotate')) {
        return { ok: false, error: state.turn.phase === 'decide' ? 'Resolve the card decision first.' : 'Rotate a mechanism first.' };
      }
      const option = getLegalMoves(state).find((m) => m.workerId === command.workerId && sameTarget(m.to, command.to));
      if (!option) {
        return {
          ok: false,
          error: state.turn.mustQualify
            ? 'After a Future rotation you must move Present → Future or return Future → Lab.'
            : 'That worker cannot legally move there.',
        };
      }
      const choiceError = validateActionChoice(
        state,
        option.to.zone === 'board' ? getSpace(option.to.spaceId) : null,
        option.specialization,
        command.choice,
      );
      if (choiceError) return { ok: false, error: choiceError };
      const pickError = validateTilePicks(state, command.tilePicks);
      if (pickError) return { ok: false, error: pickError };
      const draft = clone(state);
      const wasQuick = state.turn.quickReturn;
      resolveMove(draft, option, command.choice);
      if (!wasQuick) applyTileGains(draft, command.tilePicks); // RD-62: rewards of the selected Enhancement tiles, once per turn
      if (wasQuick) draft.turn.quickReturn = undefined; // the quick return is done
      if (draft.turn.phase !== 'decide') {
        collectFromSelectedSectors(draft);
        openBonusDecision(draft); // RD-96
      }
      if (draft.turn.phase !== 'decide' && !draft.turn.quickReturn) endTurn(draft);
      return { ok: true, state: draft };
    }
    case 'DECIDE': {
      if (state.turn.phase !== 'decide' || !state.turn.pending) return { ok: false, error: 'There is no card decision to make.' };
      const draft = clone(state);
      for (const line of resolveDecision(draft, command.cardId, command.how, command.replace)) log(draft, 'card', line);
      draft.turn.phase = 'move';
      collectFromSelectedSectors(draft);
      openBonusDecision(draft); // RD-96: a bonus card waiting for the player's choice
      if ((draft.turn.phase as string) !== 'decide' && !draft.turn.quickReturn) endTurn(draft);
      return { ok: true, state: draft };
    }
    case 'EXCHANGE': {
      // RD-76: free exchanges at any time on your turn — 2 Materials or 2 Knowledge → 1 Credit; 1 Credit → 1 Materials or 1 Knowledge.
      if (!state.config.freeRotation) return { ok: false, error: 'This game has no free exchanges.' };
      if (state.turn.quickReturn) return { ok: false, error: 'Return your worker first.' };
      // RD-101: Technologies add personal 1 → 1 exchanges (better rates or new routes).
      const rate = EXCHANGES.find((x) => x.give === command.give && x.get === command.get);
      const pay = exchangePrice(state, state.currentPlayer, command.give, command.get, rate?.pay ?? null);
      if (pay === null) return { ok: false, error: 'That exchange is not offered.' };
      const draft = clone(state);
      const player = draft.players[draft.currentPlayer] as PlayerState;
      if (player.inventory[command.give] < pay) return { ok: false, error: `Exchanging needs ${pay} ${command.give}.` };
      player.inventory = addPiles(subtractResources(player.inventory, pileOf(command.give, pay)), pileOf(command.get, 1));
      log(draft, 'action', `Exchange: ${pay} ${command.give} → 1 ${command.get}`);
      return { ok: true, state: draft };
    }
    case 'CLAIM_ACHIEVEMENT': {
      // RD-87: any time on your turn, as soon as you meet it (the end-of-turn check still claims what is left).
      if (!claimableAchievements(state, state.currentPlayer).includes(command.achievementId)) {
        return { ok: false, error: 'You do not meet that Achievement now, or it is not on display.' };
      }
      const draft = clone(state);
      log(draft, 'achievement', claimAchievement(draft, draft.currentPlayer, command.achievementId));
      return { ok: true, state: draft };
    }
    case 'PLAY_FROM_HAND': {
      // RD-79: any time on your turn (not in the middle of a card decision or a worker return), as often as you can.
      if (!state.config.cardHand || !state.config.freeHandPlay) return { ok: false, error: 'This game plays hand cards only at the board actions.' };
      if (state.turn.phase !== 'rotate' && state.turn.phase !== 'move') return { ok: false, error: 'Finish the card decision first.' };
      if (state.turn.quickReturn) return { ok: false, error: 'Return your worker first.' };
      const draft = clone(state);
      log(draft, 'card', playFromHand(draft, draft.currentPlayer, command.cardId, command.replace));
      return { ok: true, state: draft };
    }
    case 'RECALIBRATE': {
      if (!state.config.recalibrate) return { ok: false, error: 'This game has no Recalibrate.' };
      if (state.turn.phase !== 'rotate') return { ok: false, error: state.config.freeRotation ? 'Recalibrate replaces your worker move.' : 'Recalibrate replaces your rotation: do it before turning a wheel.' };
      const ok = recalibrateOptions(state).some((o) => o.workerId === command.workerId && o.via === command.via);
      if (!ok) return { ok: false, error: 'That worker cannot Recalibrate through that selection.' };
      const draft = clone(state);
      const player = draft.players[draft.currentPlayer] as PlayerState;
      const worker = draft.workers.find((w) => w.id === command.workerId) as Worker;
      const from = worker.location.zone === 'board' ? worker.location.spaceId : 'Lab';
      log(draft, 'move', `Recalibrate: ${worker.profession} ${from} comes home (through the selected ${command.via === 'gate' ? 'Gate' : 'profession'})`);
      labReturn(draft, player, worker, from, { zone: 'lab-return' });
      // 1 TF on the selected sector of the wheel used.
      const slot =
        command.via === 'gate' ? player.gateWheel.sectors[selectedGateSector(player)]! : player.professionWheel.sectors[selectedProfessionSector(draft)]!;
      depositFresh(slot, pileOf('tf', 1));
      log(draft, 'tf', `1 TF placed on the selected ${command.via === 'gate' ? 'Gate' : 'Profession'} sector`);
      endTurn(draft);
      return { ok: true, state: draft };
    }
    case 'PASS_MOVEMENT': {
      if (state.turn.quickReturn) return { ok: false, error: 'Your worker is on a quick Origin spot: return it to the Lab.' };
      // RD-63: passing is only allowed when the player can neither place a worker nor Recalibrate.
      if (state.config.recalibrate && state.turn.phase === 'rotate' && canPlaceWorker(state)) {
        return { ok: false, error: 'You can still place a worker (turn a wheel and move): passing is only allowed when you cannot.' };
      }
      if (recalibrateOptions(state).length) return { ok: false, error: 'You can Recalibrate (bring a worker home): passing is only allowed when you cannot.' };
      if (state.config.passRule === 'insteadOfRotation') {
        // RD-51: pass instead of rotating; once a wheel has turned, the worker must move.
        if (state.turn.phase !== 'rotate') {
          return { ok: false, error: state.turn.phase === 'decide' ? 'Resolve the card decision first.' : 'You rotated a wheel — now move a worker.' };
        }
      } else {
        if (state.turn.phase !== 'move') return { ok: false, error: 'Rotate a mechanism first.' };
        if (state.turn.mustQualify) return { ok: false, error: 'Passing is not allowed after rotating the Future ring.' };
      }
      const draft = clone(state);
      const parts: string[] = [];
      const tf = draft.config.passPersonalTf;
      if (tf > 0) {
        const passer = draft.players[draft.currentPlayer] as PlayerState;
        // A pass-TF guard Enhancement on a selected sector keeps the Fracture away (RD-35 / RD-51).
        const guard =
          sectorEnhancement(passer, 'gate', selectedGateSector(passer))?.effect.kind === 'tfGuard' ||
          sectorEnhancement(passer, 'profession', selectedProfessionSector(draft))?.effect.kind === 'tfGuard';
        if (guard) parts.push('Fracture blocked by Enhancement');
        else {
          gainPersonalTf(passer, tf);
          parts.push(`+${tf} TF`);
        }
      }
      if (!pileIsEmpty(draft.config.passIncome)) {
        const passer = draft.players[draft.currentPlayer] as PlayerState;
        passer.inventory = addPiles(passer.inventory, draft.config.passIncome);
        parts.push(`+${formatPile(draft.config.passIncome)}`);
      }
      if (draft.config.passContamination) {
        const guarded = contaminateOnPass(draft);
        parts.push(`1 TF placed on selected Gate sector, selected Profession sector and Future Portal${guarded ? ` (${guarded} blocked by Enhancement)` : ''}`);
      }
      log(draft, 'pass', parts.length ? `Passed — ${parts.join('; ')}` : 'Passed');
      for (const line of triggerEffects(draft, draft.currentPlayer, 'onPass')) log(draft, 'card', line);
      endTurn(draft);
      return { ok: true, state: draft };
    }
    case 'REFRESH_MARKET': {
      const per = state.config.marketRefreshCostPerCard;
      if (per <= 0) return { ok: false, error: 'Paid market refresh is off in this game.' };
      const key = `${command.market}Market` as 'technologyMarket' | 'facilityMarket' | 'enhancementMarket';
      const deckKey = `${command.market}Deck` as 'technologyDeck' | 'facilityDeck' | 'enhancementDeck';
      if (!MARKET_IDS.includes(command.market)) return { ok: false, error: 'Unknown market.' };
      const open = state.supply[key];
      if (open.length === 0) return { ok: false, error: 'That market is empty.' };
      if (state.supply[deckKey].length === 0) return { ok: false, error: 'No cards left in that deck to replace the market.' };
      const cost = pileOf('credits', open.length * per);
      const payer = state.players[state.currentPlayer] as PlayerState;
      if (!canAfford(payer.inventory, cost)) return { ok: false, error: `Replacing this market costs ${formatPile(cost)}.` };
      const draft = clone(state);
      const player = draft.players[draft.currentPlayer] as PlayerState;
      player.inventory = subtractResources(player.inventory, cost);
      replaceMarket(draft, command.market);
      // A market decision in progress sees the new cards.
      const p = draft.turn.pending;
      if (p && !p.fromDeck && ((command.market === 'technology' && p.kind === 'researchTechnology') || (command.market === 'facility' && p.kind === 'buildFacility'))) {
        p.options = [...draft.supply[key]];
      }
      log(draft, 'card', `Paid ${formatPile(cost)} to replace the ${command.market} market`);
      return { ok: true, state: draft };
    }
    case 'USE_MASTERY': {
      if (state.turn.phase !== 'rotate' && state.turn.phase !== 'move') {
        return { ok: false, error: 'Masteries can be invoked before or after rotating, not during a card decision.' };
      }
      // RD-88: one Instant Mastery per turn.
      if (state.turn.masteryUsed) return { ok: false, error: 'You have already invoked an Instant Mastery this turn (one per turn).' };
      const draft = clone(state);
      for (const line of useInstant(draft, command.cardId)) log(draft, 'card', line);
      draft.turn.masteryUsed = true;
      return { ok: true, state: draft };
    }
    default:
      // Unknown or retired commands (e.g. RD-57's free PLAY_CARD) are refused.
      return { ok: false, error: `Unknown command ${(command as { type?: string }).type ?? ''}.` };
  }
}

// ── Move resolution (RD-14) ─────────────────────────────────────────────────
/**
 * Order: leave old space → occupy new space → space TF → action (may pause for a card decision) →
 * wheel-sector collection → portal collection (returns) → Lab return action (track bonus or card spot).
 */
function resolveMove(draft: GameState, option: MoveOption, choice: ActionChoice | undefined): void {
  const player = draft.players[draft.currentPlayer] as PlayerState;
  const worker = draft.workers.find((w) => w.id === option.workerId) as Worker;
  const fromLabel = worker.location.zone === 'board' ? worker.location.spaceId : 'Lab';

  if (option.to.zone === 'board') {
    const space = getSpace(option.to.spaceId);
    worker.location = { zone: 'board', timeline: space.timeline, spaceId: space.id };
    const seg = SEGMENT_BY_ID.get(space.segmentId)!;
    log(draft, 'move', `${worker.profession} ${fromLabel} → ${space.id} ${seg.name} (${option.specialization})`);

    if (space.tf > 0) {
      const ward = chargedWithHook(player, 'shieldSpaceTf')[0];
      if (hasTfShield(draft, draft.currentPlayer)) {
        log(draft, 'tf', `Crowded space ${space.id}: TF ignored (shield)`);
      } else if (ward) {
        spendCharge(player, ward.owned.id);
        log(draft, 'tf', `Crowded space ${space.id}: TF prevented by Mastery ${ward.card.name}`);
      } else {
        gainPersonalTf(player, space.tf);
        log(draft, 'tf', `Crowded space ${space.id}: +${space.tf} TF`);
      }
    }
    if (option.kind === 'deploy') {
      const bonus = selectedEffects(draft, draft.currentPlayer, 'deployBonus').reduce((p, e) => addPiles(p, toPile(e.pile)), pileOf('tf', 0));
      if (!pileIsEmpty(bonus)) {
        player.inventory = addPiles(player.inventory, bonus);
        log(draft, 'action', `Enhancement deploy bonus: +${formatPile(bonus)}`);
      }
      for (const line of triggerEffects(draft, draft.currentPlayer, 'onDeploy')) log(draft, 'card', line);
      // RD-101: a Technology rewarding workers that leave the return track.
      if (option.from.zone === 'lab-return') {
        const tech = deployBonusFor(draft, draft.currentPlayer);
        if (!pileIsEmpty(tech)) {
          player.inventory = addPiles(player.inventory, tech);
          log(draft, 'action', `Technology deploy bonus: +${formatPile(tech)}`);
        }
      }
    }
    applySpotBonus(draft, player, space);
    const outcome = applyTimelineAction(draft, space, option.specialization ?? 'neutral', choice);
    for (const line of outcome.lines) log(draft, 'action', line);
    if (space.quickReturn) {
      // RD-60: quick Origin spot — the worker returns to the Lab as the rest of this turn.
      draft.turn.quickReturn = worker.id;
      log(draft, 'move', `${worker.profession} reached a quick Origin spot: it returns to the Lab now`);
    }
    if (draft.turn.phase === 'decide') return; // resumed by DECIDE
  }

  collectFromSelectedSectors(draft);

  if (option.kind === 'return') {
    const got = absorbTf(draft, collectSettled(draft.board.portal));
    if (!pileIsEmpty(got)) {
      player.inventory = addPiles(player.inventory, got);
      log(draft, 'collect', `Collected ${formatPile(got)} from the Future Portal`);
    }
    labReturn(draft, player, worker, fromLabel, option.to);
  }
}

/**
 * RD-62: rewards of the Enhancement tiles on the selected Gate and Profession sectors, after the turn's move.
 * "Any resource" takes the one the player holds least of; "Artifact or Mastery" an Artifact (else a Mastery).
 */
function validateTilePicks(state: GameState, picks?: TilePicks): string | null {
  if (!picks) return null;
  for (const need of tileChoicesNeeded(state, state.currentPlayer)) {
    const p = picks[need.wheel];
    if (p === undefined) continue;
    const ok = need.kind === 'anyResource' ? ['materials', 'knowledge', 'credits', 'energy'].includes(p) : p === 'artifact' || p === 'mastery';
    if (!ok) return `Choose ${need.kind === 'anyResource' ? 'a resource' : 'an Artifact or a Mastery'} for the ${need.wheel} tile.`;
  }
  return null;
}

function applyTileGains(draft: GameState, picks?: TilePicks): void {
  const player = draft.players[draft.currentPlayer] as PlayerState;
  for (const wheel of ['gate', 'profession'] as const) {
    const sector = wheel === 'gate' ? selectedGateSector(player) : selectedProfessionSector(draft);
    const enh = sectorEnhancement(player, wheel, sector);
    if (enh?.effect.kind !== 'tile' || !enh.effect.gain) continue;
    const g = enh.effect.gain;
    const parts: string[] = [];
    if (g.pile) {
      player.inventory = addPiles(player.inventory, toPile(g.pile));
      parts.push(`+${formatPile(toPile(g.pile))}`);
    }
    if (g.removeTf) parts.push(`removed ${removePersonalTf(player, g.removeTf)} TF`);
    const pick = picks?.[wheel];
    if (g.choice === 'anyResource') {
      // The player's pick; without one, the resource the player holds least of.
      const k =
        pick && pick !== 'artifact' && pick !== 'mastery'
          ? pick
          : (['materials', 'knowledge', 'credits', 'energy'] as const).reduce((a, b) => (player.inventory[b] < player.inventory[a] ? b : a));
      player.inventory = addPiles(player.inventory, pileOf(k, 1));
      parts.push(`+1 ${k}`);
    }
    if (g.choice === 'artifactOrMastery') {
      // The player's pick; an empty deck falls back to the other one.
      const art = pick === 'mastery' && draft.supply.masteryDeck.length ? undefined : draft.supply.artifactDeck.shift();
      if (art) parts.push(gainBonusCard(draft, art));
      else {
        const m = draft.supply.masteryDeck.shift();
        if (m) parts.push(gainBonusCard(draft, m));
      }
    }
    if (parts.length) log(draft, 'action', `Enhancement ${enh.name}: ${parts.join(', ')}`);
  }
}

/**
 * A bonus Artifact / Mastery drawn from the top of its deck (spot bonus, Enhancement tile). RD-90 / RD-96: when taking
 * it means giving up one of the player's cards, it waits for the player's choice (give a card up, or leave the bonus
 * card) as a 'keepBonus' decision; with no room at all it goes back under its deck. Returns the log text.
 */
export function gainBonusCard(draft: GameState, id: string): string {
  const pi = draft.currentPlayer;
  const player = draft.players[pi] as PlayerState;
  const room = roomFor(draft, pi, id);
  const isArtifact = getCard(id).category === 'artifact';
  const name = isArtifact ? `Artifact ${getArtifact(id).name}` : `Temporal Mastery ${getMastery(id).name}`;
  if (!room.ok) {
    (isArtifact ? draft.supply.artifactDeck : draft.supply.masteryDeck).push(id);
    return `${name} not taken (${room.reason ?? 'card limit reached'})`;
  }
  if (room.replace.length) {
    (draft.turn.bonusQueue ??= []).push(id);
    return `${name} drawn — card limit reached: choose a card to give up, or leave it`;
  }
  if (!isArtifact) {
    player.assets.masteries.push({ id, charges: masteryCapacityOf(draft, pi, getMastery(id).capacity) });
    return name;
  }
  player.assets.artifacts.push(id);
  const fx = applyEffects(draft, pi, getArtifact(id).discovery);
  return `${name}${fx.length ? ` (${fx.join(', ')})` : ''}`;
}

/** RD-96: open the next queued bonus-card choice as a decision (when no other decision is open). */
export function openBonusDecision(draft: GameState): void {
  const queue = draft.turn.bonusQueue;
  while (!draft.turn.pending && queue?.length) {
    const id = queue.shift()!;
    const room = roomFor(draft, draft.currentPlayer, id);
    const deck = getCard(id).category === 'artifact' ? draft.supply.artifactDeck : draft.supply.masteryDeck;
    if (!room.ok) {
      deck.push(id);
      log(draft, 'card', `${getCard(id).name} not taken (${room.reason ?? 'card limit reached'})`);
      continue;
    }
    if (!room.replace.length) {
      // Room was made meanwhile: take it at once.
      draft.turn.pending = { kind: 'keepBonus', options: [id], fromDeck: true, discount: 0, optional: true };
      for (const line of resolveDecision(draft, id, 'take')) log(draft, 'card', line);
      continue;
    }
    draft.turn.pending = { kind: 'keepBonus', options: [id], fromDeck: true, discount: 0, optional: true };
    draft.turn.phase = 'decide';
  }
}

/** RD-60: rewards of the spot itself — resources, a random Artifact / Mastery, removed Fractures. */
function applySpotBonus(draft: GameState, player: PlayerState, space: WorkerSpaceDef): void {
  const b = space.bonus;
  if (!b) return;
  const pile = { ...emptyPile(), materials: b.materials ?? 0, knowledge: b.knowledge ?? 0, credits: b.credits ?? 0, energy: b.energy ?? 0 };
  if (!pileIsEmpty(pile)) {
    player.inventory = addPiles(player.inventory, pile);
    log(draft, 'action', `Spot bonus: +${formatPile(pile)}`);
  }
  for (let i = 0; i < (b.artifact ?? 0); i++) {
    const id = draft.supply.artifactDeck.shift();
    if (!id) break;
    log(draft, 'card', `Spot bonus: ${gainBonusCard(draft, id)}`);
  }
  for (let i = 0; i < (b.mastery ?? 0); i++) {
    const id = draft.supply.masteryDeck.shift();
    if (!id) break;
    log(draft, 'card', `Spot bonus: ${gainBonusCard(draft, id)}`);
  }
  if (b.removeTf) {
    const n = removePersonalTf(player, b.removeTf);
    if (n) log(draft, 'tf', `Spot bonus: removed ${n} TF`);
  }
}

/** 'absorbCollectedTf' Masteries discard collected machine Fractures (one charge each). */
function absorbTf(draft: GameState, got: Pile): Pile {
  const player = draft.players[draft.currentPlayer] as PlayerState;
  const out = { ...got };
  for (const { owned, card, hook } of chargedWithHook(player, 'absorbCollectedTf')) {
    if (out.tf <= 0) break;
    const n = Math.min(out.tf, hook.amount);
    out.tf -= n;
    spendCharge(player, owned.id);
    log(draft, 'tf', `Mastery ${card.name} absorbed ${n} collected TF`);
  }
  return out;
}

/**
 * RD-95 (designer ruling 2026-12-05, amends RD-09): a worker move collects the settled contents of the selected
 * sector of BOTH of the player's wheels (Gate and Profession), whether or not they were turned this turn.
 * Once per turn (a quick return does not collect again).
 */
function collectFromSelectedSectors(draft: GameState): void {
  if (draft.turn.collected) return;
  draft.turn.collected = true;
  const player = draft.players[draft.currentPlayer] as PlayerState;
  for (const mech of ['gate', 'profession'] as const) {
    const sector = mech === 'gate' ? selectedGateSector(player) : selectedProfessionSector(draft);
    const slot = mech === 'gate' ? player.gateWheel.sectors[sector]! : player.professionWheel.sectors[sector]!;
    let got = absorbTf(draft, collectSettled(slot));
    // A 'collectBonus' Enhancement on the collected sector adds its bonus (RD-35).
    const enh = sectorEnhancement(player, mech, sector);
    if (enh?.effect.kind === 'collectBonus') got = addPiles(got, toPile(enh.effect.pile));
    // RD-101: Technologies — a bonus on collecting, or the next sector collected too.
    const tech = collectBonusFor(draft, player.index, mech);
    got = addPiles(got, tech.pile);
    if (tech.next) {
      const sectors = mech === 'gate' ? player.gateWheel.sectors : player.professionWheel.sectors;
      got = addPiles(got, absorbTf(draft, collectSettled(sectors[(sector + 1) % sectors.length]!)));
    }
    if (!pileIsEmpty(got)) {
      player.inventory = addPiles(player.inventory, got);
      log(draft, 'collect', `Collected ${formatPile(got)} from selected ${mech === 'gate' ? 'Gate' : 'Profession'} sector${enh?.effect.kind === 'collectBonus' ? ' (incl. Enhancement bonus)' : ''}`);
    }
  }
}

function labReturn(draft: GameState, player: PlayerState, worker: Worker, fromLabel: string, target: MoveTarget): void {
  if (target.zone === 'lab-card') {
    log(draft, 'move', `${worker.profession} ${fromLabel} → Origin → Lab card spot`);
    for (const line of performCardOperation(draft, worker, target.cardId, target.mode, target.sector, target.discard)) {
      log(draft, line.includes('COMPLETED') ? 'complete' : 'card', line);
    }
    return;
  }
  const taken = new Set(
    draft.workers
      .filter((w) => w.owner === worker.owner && w.profession === worker.profession && w.location.zone === 'lab-return')
      .map((w) => (w.location as { spot: number }).spot),
  );
  let spot = 0;
  while (taken.has(spot)) spot++;
  if (spot > 4) throw new RuleError('Return track full — exceeds max workers per profession');
  worker.location = { zone: 'lab-return', spot };
  const amount = spot + 1;
  const reward = PROFESSION_RETURN_REWARD[worker.profession];
  if (reward === 'removeTf') {
    const removed = removePersonalTf(player, amount);
    log(draft, 'move', `${worker.profession} ${fromLabel} → Origin → Lab spot ${amount}: removed ${removed} TF`);
  } else {
    player.inventory = addPiles(player.inventory, pileOf(reward, amount));
    log(draft, 'move', `${worker.profession} ${fromLabel} → Origin → Lab spot ${amount}: +${amount} ${reward}`);
  }
  const bonus = returnBonusFor(draft, player.index, worker.profession);
  if (!pileIsEmpty(bonus)) {
    player.inventory = addPiles(player.inventory, bonus);
    log(draft, 'action', `Passive return bonus: +${formatPile(bonus)}`);
  }
  for (const { owned, card, hook } of chargedWithHook(player, 'returnBonus', (h) => h.profession === worker.profession)) {
    spendCharge(player, owned.id);
    player.inventory = addPiles(player.inventory, toPile(hook.pile));
    log(draft, 'card', `Mastery ${card.name}: +${formatPile(toPile(hook.pile))} (${owned.charges} left)`);
  }
  // RD-100: time Masteries that trigger when a worker comes home.
  for (const line of triggerEffects(draft, player.index, 'onReturn')) log(draft, 'card', line);
}

function endTurn(draft: GameState): void {
  // Public Achievements are checked for the player whose turn is ending (RD-32).
  for (const line of claimAchievements(draft, draft.currentPlayer)) log(draft, 'achievement', line);
  for (const p of draft.players) {
    p.gateWheel.sectors.forEach(settleSlot);
    p.professionWheel.sectors.forEach(settleSlot);
  }
  settleSlot(draft.board.portal);
  const next = (draft.currentPlayer + 1) % draft.players.length;
  if (next === 0 && draft.config.marketRefill === 'roundStart') {
    // RD-55: markets are refilled up to their size at the start of each round.
    const n = refillAtRoundStart(draft);
    if (n) log(draft, 'system', `New round: markets refilled with ${n} new card${n > 1 ? 's' : ''}`);
  }
  if (next === 0 && draft.config.marketRotation && rotateMarkets(draft)) log(draft, 'system', 'End of round: the oldest market cards were replaced');
  for (const line of checkEndgame(draft, next).lines) log(draft, 'endgame', line);
  draft.currentPlayer = next;
  draft.turnNumber += 1;
  draft.turn = { phase: 'rotate', rotation: null, mustQualify: false, pending: null };
}

/** Convenience: apply a sequence, throwing on the first illegal command (tests, replays). */
export function applyAll(state: GameState, commands: Command[]): GameState {
  return commands.reduce((s, c, i) => {
    const r = applyCommand(s, c);
    if (!r.ok) throw new Error(`Command ${i} (${c.type}) rejected: ${r.error}`);
    return r.state;
  }, state);
}
