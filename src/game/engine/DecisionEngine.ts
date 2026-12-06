import { PROJECT_DECK_OF } from '../types/cards';
import { ACTIONS, type CardSource } from '../data/board';
import { getArtifact, getCard, getFacility, getMastery, getProject, getTechnology } from '../data/cards';
import type { ActionId, Specialization, WorkerSpaceDef } from '../types/board';
import type { DecisionKind, GameState, PendingDecision, PlayerState } from '../types/game';
import { canAfford, emptyPile, formatPile } from './ResourceEngine';
import type { Pile, ResourceType } from '../types/resources';
import { applyEffects, payCost, RuleError } from './EffectEngine';
import { drawCards, refillMarkets } from './CardEngine';
import { buildCost, missingRequirements, ownedTypes, researchCost, spendTokens } from './ScientificDependencyEngine';
import { ARTIFACT_TYPES, FACILITY_TYPES, TECHNOLOGY_TYPES, type ArtifactType, type FacilityType, type TechnologyType } from '../types/cards';
import { gainPersonalTf } from './TemporalFractureEngine';
import { pileOf } from './ResourceEngine';
import { makeRoom, roomFor } from './CardLimits';
import { agendaLimitOf, capacityBonus, handLimitOf, masteryCapacityOf } from './PassiveEngine';

const KIND_BY_SOURCE: Record<CardSource, DecisionKind> = {
  artifactDraw: 'keepArtifact',
  techDraw: 'researchTechnology',
  techMarket: 'researchTechnology',
  facilityMarket: 'buildFacility',
  projectDraw: 'keepProject',
  masteryDraw: 'keepMastery',
  agendaDraw: 'keepAgenda',
};

/**
 * Start a card action for the active player: draw or expose cards and set `turn.pending`.
 * Returns log lines. Mutates the draft.
 */
export function startCardAction(
  draft: GameState,
  actionId: ActionId,
  source: CardSource,
  specialization: Specialization,
  space: WorkerSpaceDef,
): string[] {
  const def = ACTIONS[actionId];
  // RD-59: a spot's own counter overrides the draw count / market discount of its specialization.
  const n = space.value ?? (def.kind === 'card' && def.draws ? def.draws[specialization] : 0);
  const marketDiscount = space.value ?? draft.config.marketDiscount[specialization];
  if (n === 0 && source !== 'techMarket' && source !== 'facilityMarket') return [`${def.summary}: this spot forfeits the action`];
  const { supply } = draft;
  let options: string[] = [];
  let fromDeck = true;
  let discount = 0;
  switch (source) {
    case 'artifactDraw':
      options = drawCards(supply.artifactDeck, n + capacityBonus(draft, draft.currentPlayer, 'artifactDraw')); // RD-101
      break;
    case 'techDraw':
      options = drawCards(supply.technologyDeck, n);
      if (def.kind === 'card' && def.discountResource) discount = draft.config.marketDiscount[specialization];
      break;
    case 'projectDraw':
      options = drawCards(supply.projectDecks[PROJECT_DECK_OF[space.discipline!]], n + capacityBonus(draft, draft.currentPlayer, 'projectDraw'));
      break;
    case 'masteryDraw':
      options = drawCards(supply.masteryDeck, n + capacityBonus(draft, draft.currentPlayer, 'masteryDraw'));
      break;
    case 'agendaDraw':
      options = drawCards(supply.agendaDeck, n);
      break;
    case 'techMarket':
      options = [...supply.technologyMarket];
      fromDeck = false;
      discount = marketDiscount; // negative = surcharge (RD-59)
      break;
    case 'facilityMarket':
      options = [...supply.facilityMarket];
      fromDeck = false;
      discount = marketDiscount;
      break;
  }
  const kind = KIND_BY_SOURCE[source];
  // RD-58: an empty market or Project deck still lets the player play a card from their hand here.
  const handCategory = kind === 'researchTechnology' ? 'technology' : kind === 'buildFacility' ? 'facility' : kind === 'keepProject' ? 'project' : null;
  const handPlay =
    draft.config.cardHand && handCategory !== null && (draft.players[draft.currentPlayer]!.assets.hand ?? []).some((h) => getCard(h.id).category === handCategory);
  if (options.length === 0 && !handPlay) return [`${def.summary}: nothing left to draw`];
  const pending: PendingDecision = {
    kind,
    source: actionId,
    options,
    fromDeck,
    discount,
    discountResource: def.kind === 'card' ? def.discountResource : undefined,
    // RD-60: with mandatory actions a card must be taken whenever one can be.
    optional: !draft.config.mandatoryActions && (kind === 'researchTechnology' || kind === 'buildFacility' || kind === 'keepAgenda'),
    discipline: space.discipline,
  };
  draft.turn.pending = pending;
  draft.turn.phase = 'decide';
  const how = options.length === 0 ? `${fromDeck ? 'deck' : 'market'} empty, play from hand` : fromDeck ? `revealed ${options.length}` : `market of ${options.length}`;
  const res = def.kind === 'card' && def.discountResource ? ` ${def.discountResource}` : ' cost';
  return [`${def.summary}: ${how}${discount > 0 ? `, −${discount}${res} (${specialization})` : discount < 0 ? `, +${-discount}${res} surcharge` : ''}`];
}

export type DecisionHow = 'take' | 'build' | 'reserve' | 'fromHand' | 'start' | 'license' | 'contract' | 'examine';

export interface DecisionOption {
  cardId: string;
  /**
   * take — keep a drawn card (Artifact, Mastery, Agenda; Projects without a hand);
   * build — research / build from the market (with the spot discount, RD-58);
   * reserve — a market or drawn card goes into the hand; fromHand — research / build / start a hand
   * card (full cost); start — start a drawn Project at once (its Facilities are owned);
   * license / contract / examine — RD-81 / RD-82: take a one-time Technology / Facility / Artifact type token
   * (cardId is the type).
   */
  how: DecisionHow;
  legal: boolean;
  reason: string | null;
  cost: Pile;
  /** RD-90: owned cards one of which is given up to take this card (empty / missing: nothing is given up). */
  replace?: string[];
}

/** RD-93: discard a hand card to the bottom of its deck. Returns where it went. */
function discardFromHand(draft: GameState, pi: number, cardId: string): string {
  const hand = handOf(draft.players[pi] as PlayerState);
  hand.splice(hand.findIndex((h) => h.id === cardId), 1);
  const card = getCard(cardId);
  const { supply } = draft;
  if (card.category === 'technology') supply.technologyDeck.push(cardId);
  else if (card.category === 'facility') supply.facilityDeck.push(cardId);
  else supply.projectDecks[getProject(cardId).type].push(cardId);
  return 'to the bottom of its deck';
}

/** RD-90: the ways of taking a card that put it into the laboratory (and so fall under the card limits). */
const GAINS = new Set<DecisionHow>(['take', 'build', 'fromHand', 'start']);

const handOf = (player: PlayerState) => (player.assets.hand ??= []);
const handFull = (state: GameState, player: PlayerState) => (player.assets.hand?.length ?? 0) >= handLimitOf(state, player.index);

/** Full or discounted price of a Technology / Facility for the player, and why it can't be bought (or null). */
function priced(state: GameState, pi: number, cardId: string, discount: number, resource?: ResourceType) {
  const player = state.players[pi] as PlayerState;
  const card = getCard(cardId);
  const target = card.category === 'technology' ? getTechnology(cardId) : getFacility(cardId);
  const cost =
    target.category === 'technology' ? researchCost(state, pi, target, discount, resource) : buildCost(state, pi, target, discount, resource);
  const missing = missingRequirements(player, target);
  const room = roomFor(state, pi, cardId);
  const reason = missing.length
    ? `Requires ${missing.join(' + ')}`
    : !room.ok
      ? room.reason
      : !canAfford(player.inventory, cost)
        ? `Cannot afford ${formatPile(cost)}`
        : null;
  return { cost, reason };
}

/** Why a Project cannot be started now (Facility types, RD-90 limits), or null. */
function projectReason(state: GameState, pi: number, cardId: string): string | null {
  const missing = missingRequirements(state.players[pi] as PlayerState, getProject(cardId));
  if (missing.length) return `Requires ${missing.join(' + ')}`;
  return roomFor(state, pi, cardId).reason;
}

/** Start a Project (free once its Facility types are owned): it stands at Initiated and resolves its initiation effects. */
function startProject(draft: GameState, pi: number, cardId: string, where: string): string {
  const player = draft.players[pi] as PlayerState;
  const card = getProject(cardId);
  // RD-81: Contracts covering unowned Facility types are spent.
  const spent = spendTokens(player, card);
  player.assets.projects.push({ id: cardId, stage: 1 });
  if (spent.length) where += ` (Contract${spent.length > 1 ? 's' : ''}: ${spent.join(', ')})`;
  const fx = applyEffects(draft, pi, card.initiation);
  return `Initiated Project ${card.name}${where}${fx.length ? `: ${fx.join(', ')}` : ''}`;
}

/** The pending decision's options with legality and the exact price for the active player. */
export function decisionOptions(state: GameState): DecisionOption[] {
  const pi = state.currentPlayer;
  const pending = state.turn.pending;
  const player = state.players[pi] as PlayerState;
  // RD-94 / RD-96: at the Agenda limit the player chooses which Agenda to return (or takes none).
  const agendaFull = pending?.kind === 'keepAgenda' && player.assets.agendas.length >= agendaLimitOf(state, player.index);
  return rawOptions(state).map((o) => {
    if (agendaFull) return { ...o, replace: [...player.assets.agendas] };
    if (!GAINS.has(o.how)) return o;
    const room = roomFor(state, pi, o.cardId);
    if (!room.ok) return o.legal ? { ...o, legal: false, reason: room.reason } : o;
    return room.replace.length ? { ...o, replace: room.replace } : o;
  });
}

function rawOptions(state: GameState): DecisionOption[] {
  const pending = state.turn.pending;
  if (!pending) return [];
  const pi = state.currentPlayer;
  const player = state.players[pi] as PlayerState;
  const hand = state.config.cardHand ? (player.assets.hand ?? []) : [];
  // RD-93: a full hand no longer blocks a reserve — one hand card is discarded (to the bottom of its deck) for it.
  const full = handFull(state, player);
  const discard = full ? (player.assets.hand ?? []).map((h) => h.id) : undefined;

  if (pending.kind === 'researchTechnology' || pending.kind === 'buildFacility') {
    const out: DecisionOption[] = [];
    for (const cardId of pending.options) {
      const p = priced(state, pi, cardId, pending.discount, pending.discountResource);
      out.push({ cardId, how: 'build', legal: p.reason === null, reason: p.reason, cost: p.cost });
      // RD-58: instead of building, reserve the card into the hand (no discount later).
      if (state.config.cardHand) out.push({ cardId, how: 'reserve', legal: true, reason: null, cost: emptyPile(), ...(discard ? { replace: discard } : {}) });
    }
    const category = pending.kind === 'researchTechnology' ? 'technology' : 'facility';
    out.push(...tokenOptions(state, pi, pending.kind, pending.discount, pending.fromDeck));
    for (const h of hand) {
      if (getCard(h.id).category !== category) continue;
      const p = priced(state, pi, h.id, 0); // RD-58: full cost from the hand
      out.push({ cardId: h.id, how: 'fromHand', legal: p.reason === null, reason: p.reason, cost: p.cost });
    }
    return out;
  }

  if (pending.kind === 'keepProject' && state.config.cardHand) {
    // RD-67: like Technologies and Facilities, every drawn Project can be started now (free; its Facility types
    // must be owned) or reserved into the hand.
    const out: DecisionOption[] = pending.options.flatMap((cardId) => {
      const reason = projectReason(state, pi, cardId);
      return [
        { cardId, how: 'start' as const, legal: reason === null, reason, cost: emptyPile() },
        { cardId, how: 'reserve' as const, legal: true, reason: null, cost: emptyPile(), ...(discard ? { replace: discard } : {}) },
      ];
    });
    for (const h of hand) {
      if (getCard(h.id).category !== 'project') continue;
      const reason = projectReason(state, pi, h.id);
      out.push({ cardId: h.id, how: 'fromHand', legal: reason === null, reason, cost: emptyPile() });
    }
    return out;
  }

  const takes = pending.options.map((cardId) => ({ cardId, how: 'take' as const, legal: true, reason: null, cost: emptyPile() }));
  return takes; // RD-85: Artifacts are discoveries — no Examination at Excavation
}

/** Resolve the pending decision (mutates the draft). Throws RuleError for an illegal pick. */
export function resolveDecision(draft: GameState, cardId: string | null, how?: DecisionHow, replace?: string): string[] {
  const pending = draft.turn.pending;
  if (!pending) throw new RuleError('There is no card decision to make.');
  const pi = draft.currentPlayer;
  const player = draft.players[pi] as PlayerState;
  const options = decisionOptions(draft);
  const lines: string[] = [];
  let chosen: DecisionOption | undefined;

  if (cardId === null) {
    // RD-96: the player may always refuse a card that would cost them one of theirs.
    if (!pending.optional && options.some((o) => o.legal && !o.replace?.length)) throw new RuleError('You must keep one of the revealed cards.');
    lines.push(pending.kind === 'keepBonus' ? `Left ${getCard(pending.options[0]!).name} (to the bottom of its deck): kept all own cards` : 'Took nothing');
  } else {
    const matching = options.filter((o) => o.cardId === cardId && (!how || o.how === how));
    // Without a choice of card to give up, prefer a way that needs none (RD-90 / RD-93).
    const opt = matching.find((o) => o.legal && (replace || !o.replace?.length)) ?? matching.find((o) => o.legal) ?? matching[0];
    if (!opt) throw new RuleError('That card is not one of the options.');
    if (!opt.legal) throw new RuleError(opt.reason ?? 'Illegal choice.');
    chosen = opt;
    if (opt.how === 'license' || opt.how === 'contract' || opt.how === 'examine') {
      lines.push(gainToken(player, opt.how, opt.cardId, opt.cost));
      draft.turn.pending = null;
      return lines;
    }
    const name = getCard(cardId).name;
    const category = getCard(cardId).category;
    const kindName = category === 'project' ? 'Project' : category === 'technology' ? 'Technology' : 'Facility';
    // RD-90: make room first (the card of the same type, or the one the player chose, goes to its deck bottom).
    const gaveUp = GAINS.has(opt.how) && pending.kind !== 'keepAgenda' ? makeRoom(draft, pi, cardId, replace) : '';
    const before = lines.length;
    if (opt.how === 'fromHand') {
      const hand = handOf(player);
      hand.splice(hand.findIndex((h) => h.id === cardId), 1);
    }
    if (opt.how === 'reserve') {
      // RD-93: with a full hand, the chosen hand card is discarded first.
      let dropped = '';
      if (handFull(draft, player)) {
        const hand = handOf(player);
        const pick = replace && hand.some((h) => h.id === replace) ? replace : null;
        if (!pick) throw new RuleError(`Your hand is full (${handLimitOf(draft, pi)}): choose a hand card to discard.`);
        dropped = ` (discarded ${getCard(pick).name}: ${discardFromHand(draft, pi, pick)})`;
      }
      handOf(player).push({ id: cardId, discount: 0 });
      lines.push(`Reserved ${kindName} ${name} into hand${dropped}`);
    } else if (opt.how === 'fromHand' && category === 'technology') {
      payCost(player, opt.cost, name);
      lines.push(`Researched Technology ${name} from hand for ${formatPile(opt.cost)}${addTechnology(player, cardId)}`);
    } else if (opt.how === 'fromHand' && category === 'facility') {
      payCost(player, opt.cost, name);
      lines.push(`Constructed Facility ${name} from hand for ${formatPile(opt.cost)}${addFacility(player, cardId)}`);
    } else if (opt.how === 'fromHand' && category === 'project') {
      lines.push(startProject(draft, pi, cardId, ' from hand'));
    } else switch (pending.kind) {
      case 'keepArtifact': {
        player.assets.artifacts.push(cardId);
        const fx = applyEffects(draft, pi, getArtifact(cardId).discovery);
        lines.push(`Discovered Artifact ${name}: ${fx.join(', ')}`);
        break;
      }
      case 'researchTechnology':
        payCost(player, opt.cost, name);
        lines.push(`Researched Technology ${name} for ${formatPile(opt.cost)}${addTechnology(player, cardId)}`);
        break;
      case 'buildFacility':
        payCost(player, opt.cost, name);
        lines.push(`Constructed Facility ${name} for ${formatPile(opt.cost)}${addFacility(player, cardId)}`);
        break;
      case 'keepProject':
        lines.push(startProject(draft, pi, cardId, ''));
        break;
      case 'keepMastery': {
        const capacity = masteryCapacityOf(draft, pi, getMastery(cardId).capacity);
        player.assets.masteries.push({ id: cardId, charges: capacity });
        lines.push(`Discovered Temporal Mastery ${name} (${capacity} charge${capacity === 1 ? '' : 's'})`);
        break;
      }
      case 'keepBonus': {
        // RD-96: a bonus Artifact / Mastery the player chose to make room for.
        if (category === 'artifact') {
          player.assets.artifacts.push(cardId);
          const fx = applyEffects(draft, pi, getArtifact(cardId).discovery);
          lines.push(`Took bonus Artifact ${name}${fx.length ? `: ${fx.join(', ')}` : ''}`);
        } else {
          const capacity = masteryCapacityOf(draft, pi, getMastery(cardId).capacity);
          player.assets.masteries.push({ id: cardId, charges: capacity });
          lines.push(`Took bonus Temporal Mastery ${name}`);
        }
        break;
      }
      case 'keepAgenda': {
        // RD-94 / RD-96: at the limit, the player chooses which Agenda returns to the deck bottom.
        if (player.assets.agendas.length >= agendaLimitOf(draft, pi)) {
          if (!replace || !player.assets.agendas.includes(replace)) throw new RuleError('You hold the most Agendas: choose one to return (or take none).');
          player.assets.agendas = player.assets.agendas.filter((x) => x !== replace);
          draft.supply.agendaDeck.push(replace);
          lines.push('A private Agenda returned to the deck');
        }
        player.assets.agendas.push(cardId);
        lines.push('Took a private Research Agenda');
        break;
      }
    }
    if (gaveUp && lines.length > before) lines[lines.length - 1] += gaveUp;
  }

  // Unchosen drawn cards go to the bottom of their deck; a market card taken leaves its place empty.
  const fromHandPick = chosen?.how === 'fromHand';
  const rest = pending.options.filter((id) => fromHandPick || id !== cardId);
  const { supply } = draft;
  if (pending.fromDeck) {
    const deck =
      pending.kind === 'keepArtifact' || (pending.kind === 'keepBonus' && getCard(pending.options[0]!).category === 'artifact')
        ? supply.artifactDeck
        : pending.kind === 'keepBonus'
          ? supply.masteryDeck
        : pending.kind === 'researchTechnology'
          ? supply.technologyDeck
          : pending.kind === 'keepMastery'
            ? supply.masteryDeck
            : pending.kind === 'keepAgenda'
              ? supply.agendaDeck
              : supply.projectDecks[PROJECT_DECK_OF[pending.discipline!]];
    deck.push(...rest);
  } else if (cardId && !fromHandPick) {
    if (pending.kind === 'researchTechnology') supply.technologyMarket = supply.technologyMarket.filter((id) => id !== cardId);
    else supply.facilityMarket = supply.facilityMarket.filter((id) => id !== cardId);
    // RD-55: the empty place is filled at the start of the next round.
    if (draft.config.marketRefill === 'immediate') refillMarkets(draft);
  }
  draft.turn.pending = null;
  return lines;
}

// ── RD-57 / RD-58: the hand ─────────────────────────────────────────────────
/**
 * Hand cards the player could research / build / start at their action right now (requirements owned,
 * full cost affordable) — the UI makes them blink. They are played only through M1 / M2 / the Future.
 */
/**
 * RD-79: play a hand card straight into the field (any time on your turn): a Technology / Facility at full
 * cost with its requirements, a Project free once its Facility types are owned. Returns the log line.
 */
export function playFromHand(draft: GameState, pi: number, cardId: string, replace?: string): string {
  const player = draft.players[pi] as PlayerState;
  const hand = handOf(player);
  const at = hand.findIndex((h) => h.id === cardId);
  if (at < 0) throw new RuleError('That card is not in your hand.');
  const card = getCard(cardId);
  if (card.category === 'project') {
    const reason = projectReason(draft, pi, cardId);
    if (reason) throw new RuleError(reason);
    const gaveUp = makeRoom(draft, pi, cardId, replace);
    hand.splice(at, 1);
    return startProject(draft, pi, cardId, ' from hand') + gaveUp;
  }
  const p = priced(draft, pi, cardId, 0);
  if (p.reason) throw new RuleError(p.reason);
  const gaveUp = makeRoom(draft, pi, cardId, replace);
  hand.splice(at, 1);
  payCost(player, p.cost, card.name);
  if (card.category === 'technology') {
    return `Researched Technology ${card.name} from hand for ${formatPile(p.cost)}${addTechnology(player, cardId)}${gaveUp}`;
  }
  return `Constructed Facility ${card.name} from hand for ${formatPile(p.cost)}${addFacility(player, cardId)}${gaveUp}`;
}

export function playableFromHand(state: GameState, playerIndex: number): Set<string> {
  const player = state.players[playerIndex] as PlayerState;
  const out = new Set<string>();
  for (const h of player.assets.hand ?? []) {
    if (getCard(h.id).category === 'project') {
      if (projectReason(state, playerIndex, h.id) === null) out.add(h.id);
    } else if (priced(state, playerIndex, h.id, 0).reason === null) out.add(h.id);
  }
  return out;
}

/** RD-60: could the player research / build / reserve anything at M1 / M2 with this spot's discount? */
export function marketActionPossible(state: GameState, pi: number, kind: 'researchTechnology' | 'buildFacility', discount: number): boolean {
  const player = state.players[pi] as PlayerState;
  const market = kind === 'researchTechnology' ? state.supply.technologyMarket : state.supply.facilityMarket;
  const resource: ResourceType = kind === 'researchTechnology' ? 'knowledge' : 'materials';
  if (state.config.cardHand && market.length > 0) return true; // RD-93: a full hand discards to reserve
  if (market.some((id) => priced(state, pi, id, discount, resource).reason === null)) return true;
  if (tokenOptions(state, pi, kind, discount, false).some((o) => o.legal)) return true; // RD-81
  const category = kind === 'researchTechnology' ? 'technology' : 'facility';
  return (state.config.cardHand ? (player.assets.hand ?? []) : []).some((h) => getCard(h.id).category === category && priced(state, pi, h.id, 0).reason === null);
}

// ── RD-81: Licenses and Contracts ───────────────────────────────────────────
export type TokenHow = 'examine' | 'license' | 'contract';
/** The types each token kind can carry. */
export const TOKEN_TYPES: Record<TokenHow, readonly string[]> = { examine: ARTIFACT_TYPES, license: TECHNOLOGY_TYPES, contract: FACILITY_TYPES };

/**
 * Credit price of a type token at this spot: the kind's base (Examination 3, License 4, Contract 5, RD-85)
 * adjusted by the spot (−2/−1/0/+1) → 1/2/3/4, 2/3/4/5, 3/4/5/6 Credits.
 */
export function tokenPrice(state: GameState, how: TokenHow, discount: number): Pile {
  return pileOf('credits', Math.max(0, state.config.typeTokenCosts[how] - discount));
}

/** The player's tokens of one kind. */
export function tokensOf(player: PlayerState, how: TokenHow): string[] {
  return (how === 'examine' ? player.assets.examinations : how === 'license' ? player.assets.licenses : player.assets.contracts) ?? [];
}

/** The card category whose type each token kind stands in for. */
const TOKEN_CARD = { examine: 'artifact', license: 'technology', contract: 'facility' } as const;

/**
 * RD-85 (4) / RD-86 (2) / RD-106: a token can be taken only if the player neither holds a token of that type (one per
 * type) nor has an Artifact / Technology / Facility of that type in play. Returns why it cannot be taken, or null.
 */
export function tokenBlocked(player: PlayerState, how: TokenHow, type: string): string | null {
  if (!TOKEN_TYPES[how].includes(type)) return `Unknown ${how} type ${type}.`;
  if (tokensOf(player, how).includes(type)) return `Already holds a ${TOKEN_NAME[how]} of this type (one per type)`;
  const cat = TOKEN_CARD[how];
  return ownedTypes(player, cat).has(type) ? `Already owns ${cat === 'artifact' ? 'an Artifact' : cat === 'technology' ? 'a Technology' : 'a Facility'} of this type` : null;
}

/** One option per type: take a License (Technology type, M1) or a Contract (Facility type, M2). */
function tokenOptions(state: GameState, pi: number, kind: string, discount: number, fromDeck: boolean): DecisionOption[] {
  if (!state.config.typeTokens) return [];
  // License / Contract only at the M1 / M2 markets (RD-85: Examinations are taken at Ancient Archives).
  const how = fromDeck ? null : kind === 'researchTechnology' ? ('license' as const) : kind === 'buildFacility' ? ('contract' as const) : null;
  if (!how) return [];
  const player = state.players[pi] as PlayerState;
  const cost = tokenPrice(state, how, discount);
  const ok = canAfford(player.inventory, cost);
  return TOKEN_TYPES[how].map((t) => {
    const reason = tokenBlocked(player, how, t) ?? (ok ? null : `Cannot afford ${formatPile(cost)}`);
    return { cardId: t, how, legal: reason === null, reason, cost };
  });
}

export const TOKEN_NAME = { examine: 'Examination', license: 'License', contract: 'Contract' } as const;

/** Pay for a type token (+1 TF) and add it. */
export function gainToken(player: PlayerState, how: string, type: string, cost: Pile): string {
  const name = TOKEN_NAME[how as TokenHow];
  payCost(player, cost, name);
  gainPersonalTf(player, 1);
  addToken(player, how as TokenHow, type);
  return `Took ${how === 'examine' ? 'an' : 'a'} ${name} (${type}) for ${formatPile(cost)} and +1 TF`;
}

function addToken(player: PlayerState, how: TokenHow, type: string) {
  if (how === 'examine') (player.assets.examinations ??= []).push(type as ArtifactType);
  else if (how === 'license') (player.assets.licenses ??= []).push(type as TechnologyType);
  else (player.assets.contracts ??= []).push(type as FacilityType);
}

// ── RD-85 / RD-86: Acquisition (P3 Material Recovery) ──────────────────────────
/** The token kind a given-up card's requirements become: Technology → Examinations, Facility → Licenses, Project → Contracts. */
export const ACQUIRE_TOKEN: Record<string, TokenHow> = { technology: 'examine', facility: 'license', project: 'contract' };

export interface AcquireOffer {
  cardId: string;
  from: 'display' | 'hand';
  how: TokenHow;
  /** The tokens it gives: every type the card requires that the player neither holds as a token nor has in play (RD-106). */
  types: string[];
  legal: boolean;
  reason: string | null;
}

/**
 * RD-86 / RD-89: cards the player could give up at Material Recovery — Technologies, Facilities and Projects from
 * the hand only (RD-89: cards already in the player's laboratory can no longer be given up).
 */
export function acquireOffers(state: GameState, pi: number): AcquireOffer[] {
  const player = state.players[pi] as PlayerState;
  const out: AcquireOffer[] = [];
  const add = (cardId: string, from: 'display' | 'hand') => {
    const card = getCard(cardId);
    const how = ACQUIRE_TOKEN[card.category];
    if (!how) return;
    const types = [...new Set((card as { requires?: readonly string[] }).requires ?? [])].filter((t) => !tokenBlocked(player, how, t));
    // RD-104: the card can always be given up; it simply gives no token for a type already in play.
    out.push({ cardId, from, how, types, legal: true, reason: null });
  };
  for (const id of new Set((player.assets.hand ?? []).map((h) => h.id))) add(id, 'hand');
  return out;
}

/** Validate an Acquisition choice. Returns an error message or null. */
export function validateAcquire(state: GameState, pi: number, cardId: string, from: 'display' | 'hand'): string | null {
  const offer = acquireOffers(state, pi).find((o) => o.cardId === cardId && o.from === from);
  if (!offer) return 'That card cannot be given up here.';
  return offer.legal ? null : offer.reason;
}

/** Give up the card (to the bottom of its deck), take a token of each type it gives, and the Credits. Returns the log line. */
export function acquire(draft: GameState, pi: number, cardId: string, from: 'display' | 'hand', credits: number): string {
  const player = draft.players[pi] as PlayerState;
  const offer = acquireOffers(draft, pi).find((o) => o.cardId === cardId && o.from === from)!;
  const card = getCard(cardId);
  const drop = <T,>(list: T[], match: (x: T) => boolean) => { const k = list.findIndex(match); if (k >= 0) list.splice(k, 1); };
  if (from === 'hand') drop(player.assets.hand ?? [], (h) => h.id === cardId);
  else if (card.category === 'technology') drop(player.assets.technologies, (id) => id === cardId);
  else if (card.category === 'facility') drop(player.assets.facilities, (f) => f.id === cardId);
  else drop(player.assets.projects, (p) => p.id === cardId);
  const deck =
    card.category === 'technology' ? draft.supply.technologyDeck
    : card.category === 'facility' ? draft.supply.facilityDeck
    : draft.supply.projectDecks[getProject(cardId).type];
  deck.push(cardId);
  for (const t of offer.types) addToken(player, offer.how, t);
  if (credits > 0) player.inventory.credits += credits;
  const name = TOKEN_NAME[offer.how];
  const tokens = offer.types.length ? `${offer.types.length > 1 ? `${name}s` : name} (${offer.types.join(', ')})` : `no ${name} (its types are held or in play)`;
  return `Acquisition: gave up ${card.name}${from === 'hand' ? ' (hand)' : ''} for ${tokens}${credits > 0 ? ` and +${credits} Credits` : ''}`;
}

/** RD-82: add a researched Technology; Examinations covering its unowned Artifact types are spent. Returns a log suffix. */
function addTechnology(player: PlayerState, cardId: string): string {
  const spent = spendTokens(player, getTechnology(cardId));
  player.assets.technologies.push(cardId);
  return spent.length ? ` (Examination${spent.length > 1 ? 's' : ''}: ${spent.join(', ')})` : '';
}

/** Add a built Facility; Licenses covering its unowned Technology types are spent. Returns a log suffix. */
function addFacility(player: PlayerState, cardId: string): string {
  const spent = spendTokens(player, getFacility(cardId));
  player.assets.facilities.push({ id: cardId, level: 1 });
  return spent.length ? ` (License${spent.length > 1 ? 's' : ''}: ${spent.join(', ')})` : '';
}
