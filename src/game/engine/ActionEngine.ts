import { PROJECT_DECK_OF } from '../types/cards';
import { ACTIONS, PROFESSION_RETURN_REWARD, SEGMENT_BY_ID } from '../data/board';
import { removePersonalTf } from './TemporalFractureEngine';
import { PROFESSIONS, type Profession, type Specialization, type WorkerSpaceDef } from '../types/board';
import type { ActionChoice, GameState, PlayerState } from '../types/game';
import type { Pile } from '../types/resources';
import { addPiles, canAfford, emptyPile, formatPile, pileIsEmpty, pileOf, subtractResources } from './ResourceEngine';
import { selectedProfession } from './RotationEngine';
import { acquire, acquireOffers, gainToken, marketActionPossible, startCardAction, tokenBlocked, tokenPrice, validateAcquire } from './DecisionEngine';
import type { RuleConfig } from '../rules/config';
import { actionBonusFor } from './PassiveEngine';
import { chargedWithHook, spendCharge } from './MasteryEngine';
import { toPile } from './EffectEngine';

/** Which kind of player decision an action needs, if any. */
export type ChoiceKind = ActionChoice['kind'];

export function choiceKindFor(space: WorkerSpaceDef, config?: RuleConfig): ChoiceKind | null {
  const action = SEGMENT_BY_ID.get(space.segmentId)!.actionId;
  // RD-85: Ancient Archives / Material Recovery spots 1–4 may Examine / Acquire instead of gaining.
  if (config?.typeTokens && !space.takeBasin && (action === 'P3' || action === 'P4')) return action === 'P4' ? 'examine' : 'acquire';
  // RD-69: Scientific Council recruits when the move carries a recruit choice, else draws Agendas.
  if (action === 'M5') return space.value === 0 ? null : 'recruit';
  // RD-72: Lost Outpost's free-worker spot asks which worker to take.
  if (action === 'P5') return space.bonus?.worker ? 'recruit' : null;
  return null;
}

// ── Exchange (RD-53, P5 Lost Outpost) ─────────────────────────────────────
/** Materials / Knowledge received per Energy or Credit paid on this spot (its own counter, else by specialization). */
export function exchangeRate(specialization: Specialization, space?: WorkerSpaceDef): number {
  if (space?.value !== undefined) return space.value;
  const def = ACTIONS.P5;
  return def.kind === 'exchange' ? def.rates[specialization] : 0;
}

const isCount = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;

/** Validate an exchange against the player's inventory. Returns an error message or null. */
export function validateExchange(
  player: PlayerState,
  specialization: Specialization,
  choice: Extract<ActionChoice, { kind: 'exchange' }>,
  space?: WorkerSpaceDef,
  mandatory = false,
): string | null {
  const { pay, gain } = choice;
  if (![pay?.energy, pay?.credits, gain?.materials, gain?.knowledge].every(isCount)) return 'Invalid exchange amounts.';
  if (pay.energy > player.inventory.energy) return `Only ${player.inventory.energy} Energy to exchange.`;
  if (pay.credits > player.inventory.credits) return `Only ${player.inventory.credits} Credits to exchange.`;
  if (mandatory && pay.energy + pay.credits === 0) return 'Exchanging is this spot\'s action: pay at least 1 Energy or Credit.';
  const total = (pay.energy + pay.credits) * exchangeRate(specialization, space);
  if (gain.materials + gain.knowledge !== total) return `The exchange gives exactly ${total} Materials / Knowledge.`;
  return null;
}

// ── Recruitment (RD-18, RD-19) ─────────────────────────────────────────────
export interface RecruitOffer {
  /** Workers this action may add, already capped by remaining workforce room. */
  count: number;
  cost: Pile;
  affordable: boolean;
  /** Professions that still have room (per-profession cap) and are allowed by config. */
  eligible: Profession[];
  /** Workers of each profession the player currently owns. */
  owned: Record<Profession, number>;
  /** Why nothing can be recruited, if so. */
  blocked: string | null;
}

/**
 * Recruitment terms at Scientific Council (RD-69): the price by specialization (3/4/5 Credits); the spot's own
 * counter is the Agenda draw, not a price.
 */
export function recruitTerms(state: GameState, specialization: Specialization, space?: WorkerSpaceDef) {
  // RD-72: a spot's free-worker bonus (Lost Outpost) recruits for nothing.
  if (space && space.bonus?.worker && SEGMENT_BY_ID.get(space.segmentId)!.actionId !== 'M5') return { count: space.bonus.worker, cost: emptyPile() };
  const base = state.config.recruitment[specialization];
  // RD-60: free extra workers of the player's choice on this spot (only the paid one costs Credits).
  return { count: base.count + (space?.bonus?.worker ?? 0), cost: base.cost };
}

export function recruitOffer(state: GameState, playerIndex: number, specialization: Specialization, space?: WorkerSpaceDef): RecruitOffer {
  const { config } = state;
  const player = state.players[playerIndex] as PlayerState;
  const terms = recruitTerms(state, specialization, space);
  const mine = state.workers.filter((w) => w.owner === playerIndex);
  const owned = Object.fromEntries(PROFESSIONS.map((p) => [p, mine.filter((w) => w.profession === p).length])) as Record<Profession, number>;
  const room = Math.max(0, config.maxWorkersTotal - mine.length);
  const allowed = config.recruitProfession === 'selected' ? [selectedProfession(state, playerIndex)] : [...PROFESSIONS];
  const eligible = allowed.filter((p) => owned[p] < config.maxWorkersPerProfession);
  const affordable = canAfford(player.inventory, terms.cost);
  const count = Math.min(terms.count, room);
  const blocked =
    space?.value === 0
      ? 'This spot forfeits the action'
      : room === 0
      ? `Workforce full (${config.maxWorkersTotal} workers)`
      : eligible.length === 0
        ? 'No eligible profession has room'
        : !affordable
          ? `Cannot afford ${formatPile(terms.cost)}`
          : null;
  return { count, cost: terms.cost, affordable, eligible, owned, blocked };
}

/** Validate a recruitment selection against an offer. Returns an error message or null. */
export function validateRecruit(offer: RecruitOffer, professions: Profession[], maxPerProfession: number, mandatory = false): string | null {
  if (professions.length === 0) return mandatory ? 'Recruiting is this spot\'s action: choose the worker(s).' : null; // RD-60
  if (mandatory && professions.length < offer.count) return `Recruit all ${offer.count} worker(s) this spot gives.`;
  if (offer.blocked) return offer.blocked;
  if (professions.length > offer.count) return `This space recruits at most ${offer.count} worker(s).`;
  const add: Partial<Record<Profession, number>> = {};
  for (const p of professions) {
    if (!PROFESSIONS.includes(p)) return `Unknown profession ${String(p)}.`;
    if (!offer.eligible.includes(p)) return `Cannot recruit a ${p}.`;
    add[p] = (add[p] ?? 0) + 1;
    if (offer.owned[p] + add[p]! > maxPerProfession) return `At most ${maxPerProfession} ${p}s.`;
  }
  return null;
}

// ── RD-85: Examination price / Acquisition Credits by spot ───────────────────
/** Spot adjustment of the type-token price on spots 1–4: −2/−1/0/+1. */
export const spotTokenDiscount = (space: WorkerSpaceDef) => 3 - space.index;
/** Credits an Acquisition gives on spots 1–4: 3/2/1/0. */
export const acquireCredits = (space: WorkerSpaceDef) => Math.max(0, 4 - space.index);

// ── Choice validation ──────────────────────────────────────────────────────
export function validateActionChoice(
  state: GameState,
  space: WorkerSpaceDef | null,
  specialization: Specialization | undefined,
  choice: ActionChoice | undefined,
): string | null {
  const needed = space ? choiceKindFor(space, state.config) : null;
  if (!choice) {
    // RD-60: mandatory actions need their choice; the Expedition defaults to 1 + 1.
    if (state.config.mandatoryActions && needed === 'exchange') return 'Choose what to exchange.';
    return null; // defaults: Expedition → mixed, Recruitment / Exchange → declined
  }
  if (choice.kind !== needed) return `This move takes no "${choice.kind}" choice.`;
  if (choice.kind === 'exchange') {
    return validateExchange(state.players[state.currentPlayer] as PlayerState, specialization ?? 'neutral', choice, space ?? undefined, state.config.mandatoryActions);
  }
  if (choice.kind === 'expedition') {
    return ['materials', 'knowledge', 'mixed'].includes(choice.option) ? null : 'Invalid Expedition choice.';
  }
  const me = state.players[state.currentPlayer] as PlayerState;
  if (choice.kind === 'examine') {
    const blocked = tokenBlocked(me, 'examine', choice.type);
    if (blocked) return blocked;
    const cost = tokenPrice(state, 'examine', spotTokenDiscount(space!));
    return canAfford(me.inventory, cost) ? null : `Cannot afford ${formatPile(cost)}`;
  }
  if (choice.kind === 'acquire') return validateAcquire(state, state.currentPlayer, choice.cardId, choice.from);
  // RD-69: no recruits chosen = the Council's Agenda draw instead.
  if (choice.professions.length === 0) return null;
  const offer = recruitOffer(state, state.currentPlayer, specialization ?? 'neutral', space ?? undefined);
  return validateRecruit(offer, choice.professions, state.config.maxWorkersPerProfession, state.config.mandatoryActions);
}

// ── Resolution ─────────────────────────────────────────────────────────────
export interface ActionOutcome {
  lines: string[];
  placeholder: boolean;
}

/**
 * Resolve the timeline action of `space` for the active player, mutating the draft.
 * The choice must already have been validated.
 */
export function applyTimelineAction(
  draft: GameState,
  space: WorkerSpaceDef,
  specialization: Specialization,
  choice: ActionChoice | undefined,
): ActionOutcome {
  const outcome = resolveBaseAction(draft, space, specialization, choice);
  // Passive action bonuses (Technology learned abilities, Level II Facility advanced abilities).
  const seg = SEGMENT_BY_ID.get(space.segmentId)!;
  const bonus = actionBonusFor(draft, draft.currentPlayer, seg.actionId);
  const player = draft.players[draft.currentPlayer] as PlayerState;
  if (!pileIsEmpty(bonus)) {
    player.inventory = addPiles(player.inventory, bonus);
    outcome.lines.push(`Passive bonus: +${formatPile(bonus)}`);
  }
  // Permanent Masteries with an action bonus spend one charge each time they apply.
  for (const { owned, card, hook } of chargedWithHook(player, 'actionBonus', (h) => h.action === seg.actionId)) {
    spendCharge(player, owned.id);
    player.inventory = addPiles(player.inventory, toPile(hook.pile));
    outcome.lines.push(`Mastery ${card.name}: +${formatPile(toPile(hook.pile))} (${owned.charges} left)`);
  }
  return outcome;
}

function resolveBaseAction(
  draft: GameState,
  space: WorkerSpaceDef,
  specialization: Specialization,
  choice: ActionChoice | undefined,
): ActionOutcome {
  const player = draft.players[draft.currentPlayer] as PlayerState;
  const seg = SEGMENT_BY_ID.get(space.segmentId)!;
  const def = ACTIONS[seg.actionId];

  // RD-69: Scientific Council — recruit (when workers were chosen) instead of drawing Agendas.
  const recruits = seg.actionId === 'M5' && choice?.kind === 'recruit' ? choice.professions : [];
  if (recruits.length > 0) {
    const terms = recruitTerms(draft, specialization, space);
    player.inventory = subtractResources(player.inventory, terms.cost);
    const added = recruits.map((p) => recruitWorker(draft, draft.currentPlayer, p));
    return {
      lines: [`Scientific Council (${specialization}): recruited instead of an Agenda — paid ${formatPile(terms.cost)}, recruited ${added.join(', ')}`],
      placeholder: false,
    };
  }

  if (def.kind === 'card') {
    return { lines: startCardAction(draft, seg.actionId, def.source, specialization, space), placeholder: false };
  }

  if (def.kind === 'basin') {
    // RD-72 / RD-83: every spot takes everything in the Outpost basin (its Fractures become personal), then any free worker.
    const lines: string[] = [];
    const got = draft.board.outpost ?? emptyPile();
    player.inventory = addPiles(player.inventory, got);
    draft.board.outpost = emptyPile();
    lines.push(pileIsEmpty(got) ? 'Lost Outpost: the basin was empty' : `Lost Outpost: took ${formatPile(got)} from the basin`);
    const free = choice?.kind === 'recruit' ? choice.professions : [];
    if (free.length) lines.push(`Lost Outpost: free worker ${free.map((p) => recruitWorker(draft, draft.currentPlayer, p)).join(', ')}`);
    return { lines, placeholder: false };
  }

  if (def.kind === 'exchange') {
    if (choice?.kind !== 'exchange' || choice.pay.energy + choice.pay.credits === 0) return { lines: ['Lost Outpost: nothing exchanged'], placeholder: false };
    const paid = { ...emptyPile(), energy: choice.pay.energy, credits: choice.pay.credits };
    const got = { ...emptyPile(), materials: choice.gain.materials, knowledge: choice.gain.knowledge };
    player.inventory = addPiles(subtractResources(player.inventory, paid), got);
    return { lines: [`Lost Outpost (${specialization}): paid ${formatPile(paid)}, gained ${formatPile(got)}`], placeholder: false };
  }

  switch (def.kind) {
    case 'gain': {
      // RD-73: Material Recovery / Ancient Archives — the hand spot takes the basin; every other use adds 1 to it.
      const basinId = seg.id === 'P3' || seg.id === 'P4' ? seg.id : null;
      if (basinId && space.takeBasin) {
        draft.board.basins ??= { P3: 0, P4: 0 };
        const got = draft.board.basins[basinId];
        draft.board.basins[basinId] = 0;
        if (got) player.inventory = addPiles(player.inventory, pileOf(def.resource, got));
        return { lines: [got ? `${seg.name}: took ${got} ${def.resource} from the basin` : `${seg.name}: the basin was empty`], placeholder: false };
      }
      const amount = space.value ?? def.amounts[specialization];
      const lines: string[] = [];
      // RD-85: Examine (Ancient Archives) / Acquisition (Material Recovery) instead of the gain.
      if (choice?.kind === 'examine') lines.push(`${seg.name}: ${gainToken(player, 'examine', choice.type, tokenPrice(draft, 'examine', spotTokenDiscount(space)))}`);
      else if (choice?.kind === 'acquire') lines.push(`${seg.name}: ${acquire(draft, draft.currentPlayer, choice.cardId, choice.from, acquireCredits(space))}`);
      else if (amount === 0) lines.push(`${seg.name}: this spot forfeits the action`);
      else {
        player.inventory = addPiles(player.inventory, pileOf(def.resource, amount));
        lines.push(`${def.summary}: +${amount} ${def.resource}`);
      }
      if (basinId) {
        draft.board.basins ??= { P3: 0, P4: 0 };
        draft.board.basins[basinId] += 1;
        lines.push(`${seg.name}: +1 ${def.resource} into the basin (${draft.board.basins[basinId]})`);
      }
      return { lines, placeholder: false };
    }
    case 'choice': {
      const option = choice?.kind === 'expedition' ? choice.option : 'mixed';
      const gain =
        option === 'materials'
          ? pileOf('materials', 2)
          : option === 'knowledge'
            ? pileOf('knowledge', 2)
            : { ...emptyPile(), materials: 1, knowledge: 1 };
      player.inventory = addPiles(player.inventory, gain);
      return { lines: [`Historical Expedition: +${formatPile(gain)}`], placeholder: false };
    }
    case 'placeholder': {
      const draw = def.draws ? ` — draw ${def.draws[specialization]}, keep 1` : '';
      return { lines: [`${def.summary}${draw} (placeholder: arrives in Phase 4)`], placeholder: true };
    }
    default:
      return { lines: [`${seg.name}: no action`], placeholder: false };
  }
}

/**
 * Adds a new worker to the player's Lab. RD-74: like the starting workers, it stands on the lowest free spot
 * of its profession's return track and gives that spot's reward (spot n = n of the profession's resource, or
 * n Fractures removed for a Chronomancer). Workers in the Lab are only ever on that track or on card spots.
 * Older setups (Lab entrance start) keep the entrance. Returns a short description for the log.
 */
export function recruitWorker(draft: GameState, owner: number, profession: Profession): string {
  const existing = draft.workers.filter((w) => w.owner === owner && w.profession === profession);
  let n = existing.length + 1;
  const ids = new Set(draft.workers.map((w) => w.id));
  while (ids.has(`p${owner}-${profession}-${n}`)) n++;
  const id = `p${owner}-${profession}-${n}`;
  if (draft.config.startingWorkerSpot !== 'returnTrack') {
    draft.workers.push({ id, owner, profession, location: { zone: 'lab-start' } });
    return id;
  }
  const taken = new Set(
    existing.filter((w) => w.location.zone === 'lab-return').map((w) => (w.location as { spot: number }).spot),
  );
  let spot = 0;
  while (taken.has(spot)) spot++;
  draft.workers.push({ id, owner, profession, location: { zone: 'lab-return', spot } });
  const player = draft.players[owner] as PlayerState;
  const amount = spot + 1;
  const reward = PROFESSION_RETURN_REWARD[profession];
  if (reward === 'removeTf') return `${id} (Lab spot ${amount}: removed ${removePersonalTf(player, amount)} TF)`;
  player.inventory = addPiles(player.inventory, pileOf(reward, amount));
  return `${id} (Lab spot ${amount}: +${amount} ${reward})`;
}

/** Short preview of what an action would give, for move lists. */
export function previewAction(state: GameState, space: WorkerSpaceDef, specialization: Specialization): string {
  const seg = SEGMENT_BY_ID.get(space.segmentId)!;
  const def = ACTIONS[seg.actionId];
  if (seg.actionId === 'M5' && space.value !== 0) {
    const draws = def.kind === 'card' ? (space.value ?? def.draws?.[specialization] ?? 0) : 0;
    const o = recruitOffer(state, state.currentPlayer, specialization, space);
    const recruit = o.blocked ? `recruit — ${o.blocked.toLowerCase()}` : `recruit ${o.count} for ${formatPile(o.cost)}`;
    return `draw ${draws} Agenda(s), keep 1 — or ${recruit}`;
  }
  const forfeit = 'action forfeit on this spot';
  if (def.kind === 'gain') {
    const basin = seg.id === 'P3' || seg.id === 'P4' ? (state.board.basins?.[seg.id] ?? 0) : null;
    if (basin !== null && space.takeBasin) return `take the basin (${basin} ${def.resource})`;
    const n = space.value ?? def.amounts[specialization];
    // RD-85: the optional Examination / Acquisition.
    const alt = !state.config.typeTokens || basin === null
      ? ''
      : seg.id === 'P4'
        ? ` — or an Examination for ${formatPile(tokenPrice(state, 'examine', spotTokenDiscount(space)))} +1 TF`
        : acquireOffers(state, state.currentPlayer).some((o) => o.legal) ? ` — or Acquisition (a hand card for tokens of its types${acquireCredits(space) ? `, +${acquireCredits(space)} Credits` : ''})` : '';
    return `${n === 0 ? forfeit : `+${n} ${def.resource}`}${basin !== null ? ' (+1 into the basin)' : ''}${alt}`;
  }
  if (def.kind === 'choice') return '2M / 2K / 1M+1K';
  if (def.kind === 'basin') {
    const pile = state.board.outpost ?? emptyPile();
    return `take all from the Outpost basin (${pileIsEmpty(pile) ? 'empty' : formatPile(pile)})${space.bonus?.worker ? ' + a free worker' : ''}`;
  }
  if (def.kind === 'exchange') {
    const r = exchangeRate(specialization, space);
    return r === 0 ? forfeit : `each Energy / Credit → ${r} Materials / Knowledge`;
  }
  if (def.kind === 'card') {
    const draws = space.value ?? def.draws?.[specialization] ?? 0;
    const disc = space.value ?? state.config.marketDiscount[specialization];
    const discText = (res: string) => (disc > 0 ? `, −${disc} ${res}` : disc < 0 ? `, pay +${-disc} ${res}` : '');
    switch (def.source) {
      case 'artifactDraw':
        return draws === 0 ? forfeit : `draw ${draws} Artifact(s), keep 1`;
      case 'masteryDraw':
        return draws === 0 ? forfeit : `draw ${draws} Mastery card(s), keep 1`;
      case 'agendaDraw':
        return draws === 0 ? forfeit : `draw ${draws} Agenda(s), keep 1`;
      case 'techDraw':
        return draws === 0 ? forfeit : `draw ${draws} Technologies, may research 1`;
      case 'projectDraw':
        return draws === 0 ? forfeit : `draw ${draws} ${PROJECT_DECK_OF[space.discipline!]} Project(s), keep 1`;
      case 'techMarket':
        return `research from market${discText('Knowledge')}`;
      case 'facilityMarket':
        return `build from market${discText('Materials')}`;
    }
  }
  return 'placeholder (Phase 4)';
}

// ── RD-60: mandatory actions ────────────────────────────────────────────────
/**
 * Can the active player carry out this spot's action right now? With mandatory actions a worker may only
 * move to a spot whose action it can perform (forfeit spots are always allowed).
 */
export function actionPossible(state: GameState, space: WorkerSpaceDef, specialization: Specialization): boolean {
  if (!state.config.mandatoryActions) return true;
  const action = SEGMENT_BY_ID.get(space.segmentId)!.actionId;
  if (action === 'M1' || action === 'M2') {
    const discount = space.value ?? state.config.marketDiscount[specialization];
    return marketActionPossible(state, state.currentPlayer, action === 'M1' ? 'researchTechnology' : 'buildFacility', discount);
  }
  return true;
}
