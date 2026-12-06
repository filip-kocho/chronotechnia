import { SEGMENT_BY_ID, getSpace } from "../data/board";
import { getCard, getFacility, getMastery, getProject, getTechnology } from "../data/cards";
import { missingRequirements, nextStageName, ownedTypes, stageCost } from "../engine/ScientificDependencyEngine";
import {
  recruitOffer,
  choiceKindFor,
  exchangeRate,
  spotTokenDiscount,
} from "../engine/ActionEngine";
import { canAfford } from "../engine/ResourceEngine";
import { acquireOffers, decisionOptions, playableFromHand, tokenBlocked, tokenPrice, tokensOf, TOKEN_TYPES, type DecisionOption, type TokenHow } from "../engine/DecisionEngine";
import {
  getLegalMoves,
  type MoveOption,
  recalibrateOptions,
} from "../engine/MovementEngine";
import { scoreBreakdown } from "../engine/ScoringEngine";
import { applyCommand } from "../engine/TurnEngine";
import { claimableAchievements } from "../engine/ObjectiveEngine";
import { roomFor } from "../engine/CardLimits";
import { PROFESSIONS, type Direction, type Mechanism } from "../types/board";
import type { ActionChoice, Command, GameState, PlayerState } from "../types/game";
import { RESOURCE_TYPES } from "../types/resources";

/**
 * Greedy one-ply heuristic player for playtesting and balance simulations (Phase 6).
 * For every candidate rotation it tries every distinct legal move (and passing), resolves card
 * decisions greedily, and keeps the turn whose resulting position evaluates best for itself.
 * It does not model opponents. Deterministic: ties keep the first candidate.
 */

export interface BotWeights {
  resource: number;
  artifact: number;
  technology: number;
  facility: number;
  facilityLevel2: number;
  projectStage: number;
  mastery: number;
  masteryCharge: number;
  worker: number;
  /** Per distinct Artifact type owned. */
  workerProgress: number;
  enhancement: number;
  /**
   * Science planning ("smart" players, 0 = off): value cards by how much they complete the requirement links of
   * the cards on offer and in hand — Artifact types for Technologies, Technology types for Facilities,
   * Facility types for Projects — and keep Scientists ready in the Future for Projects that can develop.
   */
  science?: number;
  /**
   * Project planning (0 = off): work backwards from the Projects the player holds (hand or started) — the
   * Facility types they need, the Technology types those Facilities need, the Artifact types those
   * Technologies need — and value owning (or reserving) exactly those types.
   */
  projectPlan?: number;
}

/** Value share of a Technology / Facility whose type the player already owns. */
const DUPLICATE_SHARE = 0.25;

/** The earlier plain bot (no planning), kept for comparisons. */
/** Share of a card's price an owned card keeps in the bot's valuation (see evaluate). */
const PRICE_KEPT = 0.6;

export const BASIC_WEIGHTS: BotWeights = {
  resource: 0.35,
  artifact: 1.2,
  technology: 2.5,
  facility: 3,
  facilityLevel2: 1.5,
  projectStage: 2.2,
  mastery: 1,
  masteryCharge: 0.4,
  worker: 1.2,
  workerProgress: 1,
  enhancement: 1.5,
};

/**
 * Every rotation up to 4 notches in both directions. Under the two-wheel movement rule (RD-48/RD-50)
 * a move needs both wheels aligned, so paid multi-notch turns are often the only way to act;
 * unaffordable ones are rejected by the engine and skipped.
 */
const ROTATIONS: {
  mechanism: Mechanism;
  direction: Direction;
  notches: number;
}[] = (["gate", "profession", "future"] as const).flatMap((mechanism) =>
  (["cw", "ccw"] as const).flatMap((direction) =>
    [1, 2, 3, 4, 5, 6].map((notches) => ({ mechanism, direction, notches })),
  ),
);

/** Position value for player `pi` (higher is better). */
export function evaluate(
  state: GameState,
  pi: number,
  w: BotWeights = DEFAULT_WEIGHTS,
): number {
  const p = state.players[pi]!;
  let v = scoreBreakdown(state, pi).total;
  // Machine Fractures on this player's own wheel sectors (and a share of the Portal) will be collected
  // as personal Fractures later, so they count against the position now (passing puts them there).
  const wheelTf = [...p.gateWheel.sectors, ...p.professionWheel.sectors].reduce(
    (n, x) => n + x.settled.tf + x.fresh.tf,
    0,
  );
  const portalTf = state.board.portal.settled.tf + state.board.portal.fresh.tf;
  v -= (wheelTf * 0.7 + portalTf * 0.4) * state.config.tfPenaltyPerFracture;
  for (const k of RESOURCE_TYPES)
    v += Math.min(p.inventory[k], 12) * w.resource;
  v += p.assets.artifacts.length * w.artifact;
  // Designer request 2026-12-04: a second Technology / Facility of a type already owned adds little (its type
  // opens nothing new) — Artifacts are exempt. Bots take a token for a type they need instead.
  // RD-103 (prices ×3): an owned card also keeps part of what it cost, so a fair price never looks like a loss —
  // otherwise bots stop buying and only reserve cards into a hand they never play (designer report 2026-12-06).
  const paid = (cost: Partial<Record<string, number>>) => RESOURCE_TYPES.reduce((n, k) => n + (cost[k] ?? 0), 0) * w.resource * PRICE_KEPT;
  const seenT = new Set<string>();
  for (const id of p.assets.technologies) {
    const t = getTechnology(id).type;
    v += (seenT.has(t) ? DUPLICATE_SHARE : 1) * (w.technology + paid(getTechnology(id).cost));
    seenT.add(t);
  }
  const seenF = new Set<string>();
  for (const f of p.assets.facilities) {
    const card = getFacility(f.id);
    const t = card.type;
    v += (seenF.has(t) ? DUPLICATE_SHARE : 1) * (w.facility + paid(card.cost)) + (f.level === 2 ? w.facilityLevel2 + paid(card.upgradeCost) : 0);
    seenF.add(t);
  }
  // Project stages paid so far (stage 2 = researched, 3 = implemented, 4 = completed).
  for (const pr of p.assets.projects) {
    const st = getProject(pr.id).stages;
    if (pr.stage >= 2) v += paid(st.research.cost);
    if (pr.stage >= 3) v += paid(st.implementation.cost);
    if (pr.stage >= 4) v += paid(st.completion.cost);
  }
  // RD-57: a card in hand is worth part of a played one, by what it leads to: a Project by its LP; a Technology /
  // Facility of a type not owned yet more than a duplicate.
  // Designer request 2026-12-06: a hand card is worth what the bot can make of it — one it is far from playing
  // (requirements missing, nowhere on offer) is worth little, so the bot swaps or trades it for a better card
  // instead of sitting on a full hand.
  // Each further Project in hand is worth half the one before: Projects are only started with Facility types the
  // bot must first build, so a hand of Projects alone leads nowhere — the room is better kept for those cards.
  const handProjects = (p.assets.hand ?? [])
    .filter((h) => getCard(h.id).category === "project")
    .map((h) => handReach(state, p, h.id) * (0.35 * (w.projectStage + 1) * (getProject(h.id).lp / 10) + 0.5))
    .sort((a, b) => b - a);
  handProjects.forEach((x, i) => (v += x / 2 ** i));
  for (const h of p.assets.hand ?? []) {
    const card = getCard(h.id);
    const reach = handReach(state, p, h.id);
    if (card.category === "project") continue; // valued above
    else if (card.category === "technology") v += reach * (seenT.has(card.type as string) ? 0.1 : 0.4) * w.technology;
    else if (card.category === "facility") v += reach * (seenF.has(card.type as string) ? 0.1 : 0.4) * w.facility;
  }
  // RD-81: a started Project develops without its Facility types (they only gate the start).
  for (const pr of p.assets.projects) {
    if (pr.stage >= 4) continue;
    const card = getProject(pr.id);
    // Worth a growing share of its LP (25% / 50% / 75% at stages 1–3 with the default weight), always below the LP
    // that completing it scores — otherwise a bot would never finish a Project (simulation 2026-12-05).
    v += Math.min(0.85, (pr.stage / 4) * (w.projectStage / 4)) * card.lp + 0.5;
  }
  // RD-81: Licenses / Contracts are worth more when they cover a type a reachable card still lacks.
  const facTypes = ownedTypes(p, "facility");
  const { examine: wantedArt, license: wantedTech, contract: wantedFac } = wantedTokenTypes(state, p);
  // RD-85: a token that completes the requirements of a reachable card is worth nearly what an owned card of
  // that type would be (it opens that card), otherwise a share of it.
  const done = completingTokens(state, p);
  for (const t of p.assets.examinations ?? [])
    v += done.examine.has(t) ? 0.8 * (w.artifact + w.workerProgress) : wantedArt.has(t) ? 0.5 * w.artifact : 0.1;
  for (const t of p.assets.licenses ?? [])
    v += done.license.has(t) ? 0.8 * w.technology : wantedTech.has(t) ? 0.5 * w.technology : 0.15;
  for (const t of p.assets.contracts ?? [])
    v += done.contract.has(t) ? 0.8 * w.facility : wantedFac.has(t) && !facTypes.has(t) ? 0.6 * w.facility : 0.15;
  // Technologies that unlock Facilities on offer are worth more than unrelated ones.
  const techTypes = new Set([...ownedTypes(p, "technology"), ...(p.assets.licenses ?? [])]);
  for (const id of state.supply.facilityMarket) {
    const req = getFacility(id).requires;
    v += (0.4 * req.filter((t) => techTypes.has(t)).length) / req.length;
  }
  for (const m of p.assets.masteries)
    v += w.mastery + m.charges * w.masteryCharge;
  v +=
    [...p.gateWheel.enhancements, ...p.professionWheel.enhancements].filter(
      Boolean,
    ).length * w.enhancement;
  // Workers: flat value. No positional value — any fixed value along the cyclic journey
  // (Lab → Past → Present → Future → Lab) penalises one of its steps; moves are judged by what they yield.
  v += state.workers.filter((wk) => wk.owner === pi).length * w.worker;
  // Diverse Artifacts unlock more Technologies.
  v +=
    new Set(p.assets.artifacts.map((id) => getCard(id).type)).size *
    w.workerProgress;
  if (w.science) v += w.science * sciencePlan(state, pi);
  if (w.projectPlan) v += w.projectPlan * projectPlan(state, pi);
  return v;
}

/** RD-90: the player already has a card of this card's type in play (Technology, Facility or Project). */
export function typeInPlay(p: PlayerState, cardId: string): boolean {
  const card = getCard(cardId);
  const t = card.type as string;
  if (card.category === "project") return p.assets.projects.some((x) => getProject(x.id).type === t);
  if (card.category === "technology") return p.assets.technologies.some((id) => getTechnology(id).type === t);
  if (card.category === "facility") return p.assets.facilities.some((f) => getFacility(f.id).type === t);
  return false;
}

/**
 * How close the player is to playing a hand card, 0.1–1: each required type neither owned nor covered by a token
 * lowers it — less when a card of that type is on offer (or in hand), so it can still be got.
 */
export function handReach(state: GameState, p: PlayerState, cardId: string): number {
  const card = getCard(cardId);
  if (card.category !== "project" && card.category !== "technology" && card.category !== "facility") return 1;
  // RD-90: one card per type — playing a card of a type already in play means giving up that card.
  if (typeInPlay(p, cardId)) return 0.1;
  const missing = missingRequirements(p, card as never);
  if (!missing.length) return 1;
  const hand = (p.assets.hand ?? []).map((h) => h.id).filter((id) => id !== cardId);
  const offer =
    card.category === "project" ? [...state.supply.facilityMarket, ...hand.filter((id) => getCard(id).category === "facility")]
    : card.category === "facility" ? [...state.supply.technologyMarket, ...hand.filter((id) => getCard(id).category === "technology")]
    : [];
  const onOffer = new Set(offer.map((id) => getCard(id).type as string));
  const gap = missing.reduce((n, t) => n + (onOffer.has(t) ? 0.5 : 1), 0);
  return Math.max(0.1, 1 - 0.35 * gap);
}

/**
 * Backward chain from held Projects (see BotWeights.projectPlan). The need sets are built from the cards the
 * player can actually get (hand + markets), independent of what is owned, so owning a needed type raises the
 * value and losing nothing when it is bought.
 */
function projectPlan(state: GameState, pi: number): number {
  const p = state.players[pi]!;
  // Designer request 2026-12-06: a hand card blocked by a card of its type in play plans nothing.
  const hand = (p.assets.hand ?? []).map((h) => h.id).filter((id) => !typeInPlay(p, id));
  const ofCat = (ids: string[], cat: string) =>
    ids.filter((id) => getCard(id).category === cat);
  // Plan from the started Projects and the two hand Projects closest to starting.
  const handProjects = ofCat(hand, "project")
    .sort((a, b) => handReach(state, p, b) - handReach(state, p, a))
    .slice(0, 2);
  const held = [
    ...handProjects,
    ...p.assets.projects.filter((x) => x.stage < 4).map((x) => x.id),
  ];
  if (!held.length) return 0;
  // Tokens stand in for types (RD-81 / RD-82): they count as owned for the plan.
  const ownedF = new Set([...ownedTypes(p, "facility"), ...(p.assets.contracts ?? [])]);
  const ownedT = new Set([...ownedTypes(p, "technology"), ...(p.assets.licenses ?? [])]);
  const ownedA = new Set([...ownedTypes(p, "artifact"), ...(p.assets.examinations ?? [])]);
  const needF = new Set(
    held.flatMap((id) => getProject(id).requires as string[]),
  );
  const facCards = [
    ...ofCat(hand, "facility"),
    ...state.supply.facilityMarket,
  ].filter(
    (id) =>
      needF.has(getFacility(id).type) && !ownedF.has(getFacility(id).type),
  );
  const needT = new Set(
    facCards.flatMap((id) => getFacility(id).requires as string[]),
  );
  const techCards = [
    ...ofCat(hand, "technology"),
    ...state.supply.technologyMarket,
  ].filter(
    (id) =>
      needT.has(getCard(id).type as string) &&
      !ownedT.has(getCard(id).type as string),
  );
  const needA = new Set(
    techCards.flatMap((id) => (getCard(id) as { requires: string[] }).requires),
  );
  let v = 0;
  v += 2.0 * [...needF].filter((t) => ownedF.has(t)).length;
  v += 1.2 * [...needT].filter((t) => ownedT.has(t)).length;
  v += 0.8 * [...needA].filter((t) => ownedA.has(t)).length;
  // Reserving the right cards keeps the plan alive.
  v +=
    0.6 *
    ofCat(hand, "facility").filter((id) => needF.has(getFacility(id).type))
      .length;
  v +=
    0.4 *
    ofCat(hand, "technology").filter((id) =>
      needT.has(getCard(id).type as string),
    ).length;
  v += 0.8 * held.length;
  return v;
}

/**
 * How far this player is along the science links of the cards they can get: for every Technology / Facility /
 * Project on offer or in hand, the share of its required types already owned (weighted by tier), plus
 * Scientists standing in the Future when an owned Project can develop.
 */
function sciencePlan(state: GameState, pi: number): number {
  const p = state.players[pi]!;
  const hand = (p.assets.hand ?? []).map((h) => h.id).filter((id) => !typeInPlay(p, id));
  const share = (req: string[], owned: Set<string>) =>
    req.length ? req.filter((t) => owned.has(t)).length / req.length : 1;
  const art = ownedTypes(p, "artifact");
  const tech = ownedTypes(p, "technology");
  const fac = ownedTypes(p, "facility");
  let v = 0;
  for (const id of [
    ...state.supply.technologyMarket,
    ...hand.filter((h) => getCard(h).category === "technology"),
  ]) {
    v +=
      0.8 *
      share(
        getCard(id).category === "technology"
          ? (getCard(id) as { requires: string[] }).requires
          : [],
        art,
      );
  }
  for (const id of [
    ...state.supply.facilityMarket,
    ...hand.filter((h) => getCard(h).category === "facility"),
  ]) {
    v += 1.0 * share(getFacility(id).requires as string[], tech);
  }
  const projects = [
    ...hand.filter((h) => getCard(h).category === "project"),
    ...p.assets.projects.filter((x) => x.stage < 4).map((x) => x.id),
  ];
  for (const id of projects)
    v += 1.6 * share(getProject(id).requires as string[], fac);
  // Projects that can develop: a Scientist in the Future is one Origin turn away from developing them.
  // RD-81: a started Project develops without its Facility types — every unfinished one can develop.
  const developable = p.assets.projects.some((x) => x.stage < 4);
  if (developable) {
    const scientistsInFuture = state.workers.filter(
      (wk) =>
        wk.owner === pi &&
        wk.profession === "scientist" &&
        wk.location.zone === "board" &&
        wk.location.timeline === "future",
    ).length;
    // Small: a Scientist waiting in the Future must not outweigh actually developing (designer request 2026-12-04).
    v += Math.min(2, scientistsInFuture) * 0.5;
  }
  return v;
}

/** "Smart" players: the basic weights plus science planning. */
export const SMART_WEIGHTS: BotWeights = {
  ...BASIC_WEIGHTS,
  science: 1,
  projectStage: 3.5,
};

/** Project planners: smart players who also chain their card choices backwards from the Projects they hold. */
export const PLANNER_WEIGHTS: BotWeights = {
  ...SMART_WEIGHTS,
  projectPlan: 1,
  projectStage: 4,
};

/**
 * Designer request 2026-12-04: bots play smart by default — they follow the plan Resources → Artifacts →
 * Technologies → Facilities → Projects backwards from the Projects they hold, and push those Projects on.
 */
export const DEFAULT_WEIGHTS: BotWeights = PLANNER_WEIGHTS;

/** Sensible defaults for moves that need an ActionChoice (Exchange, recruiting at Scientific Council). */
export function defaultChoice(
  state: GameState,
  m: MoveOption,
): ActionChoice | undefined {
  if (m.to.zone !== "board") return undefined;
  const kind = choiceKindFor(getSpace(m.to.spaceId));
  if (kind === "expedition") return { kind: "expedition", option: "mixed" };
  if (kind === "exchange") {
    // Spend surplus Energy / Credits (keep 1 Energy and 2 Credits), at least one unit when possible;
    // the gain goes to whichever of Materials / Knowledge is lower.
    const inv = state.players[state.currentPlayer]!.inventory;
    let energy = Math.max(0, inv.energy - 1);
    let credits = Math.max(0, inv.credits - 2);
    if (energy + credits === 0) {
      if (inv.energy > 0) energy = 1;
      else if (inv.credits > 0) credits = 1;
    }
    const total =
      (energy + credits) *
      exchangeRate(m.specialization ?? "neutral", getSpace(m.to.spaceId));
    const materials = Math.max(
      0,
      Math.min(total, Math.round((total + inv.knowledge - inv.materials) / 2)),
    );
    return {
      kind: "exchange",
      pay: { energy, credits },
      gain: { materials, knowledge: total - materials },
    };
  }
  if (kind === "recruit") {
    const offer = recruitOffer(
      state,
      state.currentPlayer,
      m.specialization ?? "neutral",
      getSpace(m.to.spaceId),
    );
    if (offer.blocked) return { kind: "recruit", professions: [] };
    const picks = [...offer.eligible].sort(
      (a, b) =>
        offer.owned[a] - offer.owned[b] ||
        PROFESSIONS.indexOf(a) - PROFESSIONS.indexOf(b),
    );
    const out = picks.slice(0, offer.count);
    while (out.length < offer.count && picks[0]) out.push(picks[0]);
    return { kind: "recruit", professions: out };
  }
  return undefined;
}

/**
 * Types a token of each kind would stand in for: Artifact types of Technologies on offer or in hand (Examination),
 * Technology types of Facilities on offer or in hand (License), Facility types of Projects in hand (Contract).
 */
function wantedTokenTypes(state: GameState, p: PlayerState, without?: string): Record<TokenHow, Set<string>> {
  const handIds = (p.assets.hand ?? []).map((h) => h.id).filter((id) => id !== without);
  const inHand = (c: string) => handIds.filter((id) => getCard(id).category === c);
  return {
    examine: new Set([...state.supply.technologyMarket, ...inHand("technology")].flatMap((id) => getTechnology(id).requires as string[])),
    license: new Set([...state.supply.facilityMarket, ...inHand("facility")].flatMap((id) => getFacility(id).requires as string[])),
    contract: new Set(inHand("project").flatMap((id) => getProject(id).requires as string[])),
  };
}

/**
 * Tokens held that complete a reachable card: every required type of a Technology / Facility on offer or in hand,
 * or a Project in hand, is owned or covered by a held token, and this token covers one of them.
 */
function completingTokens(state: GameState, p: PlayerState): Record<TokenHow, Set<string>> {
  const out: Record<TokenHow, Set<string>> = { examine: new Set(), license: new Set(), contract: new Set() };
  const handIds = (p.assets.hand ?? []).map((h) => h.id);
  const check = (ids: string[], how: TokenHow, owned: Set<string>, held: string[], requires: (id: string) => readonly string[]) => {
    if (!held.length) return;
    for (const id of ids) {
      const missing = requires(id).filter((t) => !owned.has(t));
      if (missing.length && missing.every((t) => held.includes(t))) missing.forEach((t) => out[how].add(t));
    }
  };
  const cat = (c: string) => handIds.filter((id) => getCard(id).category === c);
  check([...state.supply.technologyMarket, ...cat("technology")], "examine", ownedTypes(p, "artifact"), p.assets.examinations ?? [], (id) => getTechnology(id).requires);
  check([...state.supply.facilityMarket, ...cat("facility")], "license", ownedTypes(p, "technology"), p.assets.licenses ?? [], (id) => getFacility(id).requires);
  check(cat("project"), "contract", ownedTypes(p, "facility"), p.assets.contracts ?? [], (id) => getProject(id).requires);
  return out;
}

/**
 * RD-85: extra choices worth trying on Ancient Archives / Material Recovery spots 1–4 — an Examination, or an
 * Acquisition (give up a card for a token), each only for a type the bot wants, does not own and does not hold.
 * The position evaluation then decides whether it beats the plain gain.
 */
export function tokenChoices(state: GameState, m: MoveOption): ActionChoice[] {
  if (m.to.zone !== "board") return [];
  const kind = choiceKindFor(getSpace(m.to.spaceId), state.config);
  if (kind !== "examine" && kind !== "acquire") return [];
  const p = state.players[state.currentPlayer]!;
  const wanted = wantedTokenTypes(state, p);
  const owned: Record<TokenHow, Set<string>> = {
    examine: ownedTypes(p, "artifact"),
    license: ownedTypes(p, "technology"),
    contract: ownedTypes(p, "facility"),
  };
  const useful = (how: TokenHow) =>
    // RD-104 allows a second token of a type; the bot does not buy one it already holds.
    TOKEN_TYPES[how].filter((t) => wanted[how].has(t) && !owned[how].has(t) && !tokenBlocked(p, how, t) && !tokensOf(p, how).includes(t));
  if (kind === "examine") {
    const price = tokenPrice(state, "examine", spotTokenDiscount(getSpace(m.to.spaceId)));
    if (!canAfford(p.inventory, price) && !exchangesFor(state, price)) return [];
    return useful("examine").slice(0, 3).map((type) => ({ kind: "examine", type }));
  }
  // RD-86: give up a card whose required types become tokens the bot wants.
  const out: ActionChoice[] = [];
  for (const o of acquireOffers(state, state.currentPlayer)) {
    // Only when the tokens help another reachable card: tokens wanted just by the card given up are useless.
    const others = wantedTokenTypes(state, p, o.cardId);
    // Designer request 2026-12-06: also trade away a hand card the bot is far from playing — it frees the hand.
    const dead = handReach(state, p, o.cardId) <= 0.35;
    if (!o.legal || (!dead && !o.types.some((t) => others[o.how].has(t)))) continue;
    out.push({ kind: "acquire", cardId: o.cardId, from: o.from });
    if (out.length >= 6) break;
  }
  return out;
}

/**
 * Designer request 2026-12-04: the free exchanges (RD-76: 2 Materials or 2 Knowledge → 1 Credit, 1 Credit → 1
 * Materials or 1 Knowledge) that make `cost` affordable, spending only surplus. Null when they cannot.
 */
export function exchangesFor(state: GameState, cost: Partial<Record<string, number>>): Command[] | null {
  if (!state.config.freeRotation) return null;
  const inv = { ...state.players[state.currentPlayer]!.inventory } as Record<string, number>;
  const need = (k: string) => (cost[k] ?? 0) - inv[k]!;
  const spare = (k: string) => inv[k]! - Math.max(0, cost[k] ?? 0);
  if (need("energy") > 0 || need("tf") > 0) return null;
  const out: Command[] = [];
  for (let i = 0; i < 12; i++) {
    if (need("credits") > 0) {
      const from = (["materials", "knowledge"] as const).filter((k) => spare(k) >= 2).sort((a, b) => spare(b) - spare(a))[0];
      if (!from) return null;
      inv[from]! -= 2; inv.credits! += 1;
      out.push({ type: "EXCHANGE", give: from, get: "credits" });
      continue;
    }
    const short = (["materials", "knowledge"] as const).find((k) => need(k) > 0);
    if (!short) return out;
    if (spare("credits") < 1) return null;
    inv.credits! -= 1; inv[short]! += 1;
    out.push({ type: "EXCHANGE", give: "credits", get: short });
  }
  return null;
}

/**
 * A wheel turn the bot cannot pay for as it stands: try the exchanges that would pay its cost (one resource per
 * notch, of the kind the wheel and direction take). Returns the commands and the state, or null.
 */
function rotationExchanges(state: GameState, rot: Command): { commands: Command[]; state: GameState } | null {
  if (rot.type !== "ROTATE") return null;
  for (const kind of ["materials", "knowledge", "credits"] as const) {
    const pre = exchangesFor(state, { [kind]: rot.notches });
    if (!pre?.length) continue;
    const after = applyAllOrNull(state, [...pre, rot]);
    if (after) return { commands: [...pre, rot], state: after };
  }
  return null;
}

/**
 * Develop moves a Scientist could make if the player exchanged first: the worker can return now (Origin is
 * selected) but the next stage of a started Project costs more than the supply holds. Returns exchange + move
 * command lists.
 */
function developByExchange(state: GameState, pi: number): Command[][] {
  if (!state.config.freeRotation || state.turn.phase !== "move") return [];
  const legal = getLegalMoves(state);
  const p = state.players[pi]!;
  const busy = new Set(state.workers.filter((wk) => wk.owner === pi && wk.location.zone === "lab-card").map((wk) => (wk.location as { cardId: string }).cardId));
  const out: Command[][] = [];
  for (const m of legal) {
    if (m.to.zone !== "lab-return") continue;
    const worker = state.workers.find((wk) => wk.id === m.workerId);
    if (worker?.profession !== "scientist") continue;
    for (const pr of p.assets.projects) {
      const stage = nextStageName(pr.stage);
      if (!stage || busy.has(pr.id)) continue;
      if (legal.some((x) => x.workerId === m.workerId && x.to.zone === "lab-card" && x.to.cardId === pr.id)) continue; // affordable already
      const pre = exchangesFor(state, stageCost(state, pi, getProject(pr.id), stage));
      if (!pre?.length) continue;
      out.push([...pre, { type: "MOVE_WORKER", workerId: m.workerId, to: { zone: "lab-card", cardId: pr.id, mode: "operate" } }]);
    }
  }
  return out;
}

/** Apply commands in order; null if any is refused. */
function applyAllOrNull(state: GameState, cmds: Command[]): GameState | null {
  let s = state;
  for (const c of cmds) {
    const r = applyCommand(s, c);
    if (!r.ok) return null;
    s = r.state;
  }
  return s;
}

/** Keep one representative of moves that are interchangeable (same worker, segment, specialization, TF). */
function distinctMoves(moves: MoveOption[]): MoveOption[] {
  const seen = new Set<string>();
  return moves.filter((m) => {
    const key =
      m.to.zone === "board"
        ? `${m.workerId}|${getSpace(m.to.spaceId).segmentId}|${m.specialization}|${m.spaceTf}|${getSpace(m.to.spaceId).discipline ?? ""}`
        : `${m.workerId}|${m.to.zone}|${m.to.zone === "lab-card" ? `${m.to.cardId}|${m.to.mode}|${m.to.sector ?? ""}|${m.to.discard ?? ""}` : ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

interface Candidate {
  commands: Command[];
  state: GameState;
  value: number;
}

/** RD-60: pick the best return for a worker on a quick Origin spot. */
function quickReturnGreedy(
  state: GameState,
  pi: number,
  w: BotWeights,
): Candidate | null {
  let best: Candidate | null = null;
  for (const m of getLegalMoves(state)) {
    const cmd: Command = {
      type: "MOVE_WORKER",
      workerId: m.workerId,
      to: m.to,
    };
    const r = applyCommand(state, cmd);
    if (!r.ok) continue;
    let next: Candidate = {
      commands: [cmd],
      state: r.state,
      value: evaluate(r.state, pi, w),
    };
    if (r.state.turn.phase === "decide" && r.state.currentPlayer === pi) {
      const d = decideGreedy(r.state, pi, w);
      if (d)
        next = {
          commands: [cmd, ...d.commands],
          state: d.state,
          value: d.value,
        };
    }
    if (!best || next.value > best.value) best = next;
  }
  return best;
}

/** Resolve a pending card decision greedily. */
export function decideGreedy(
  state: GameState,
  pi: number,
  w: BotWeights,
  depth = 0,
): Candidate | null {
  // RD-58: each option is a card plus how it is taken (build, reserve, from hand, start).
  const options: { cardId: string | null; how?: DecisionOption["how"]; pre?: Command[]; replace?: string }[] = [];
  for (const o of decisionOptions(state)) {
    // RD-90: at a card limit, try giving up each card that could make room.
    // RD-96: giving up a card is always the player's choice — even a forced same-type swap names the card.
    if (o.legal && (o.replace?.length ?? 0) > 0) for (const r of o.replace!) options.push({ cardId: o.cardId, how: o.how, replace: r });
    else if (o.legal) options.push({ cardId: o.cardId, how: o.how });
    // Designer request 2026-12-04: exchange resources when that pays for the card or token.
    else if (o.reason?.startsWith("Cannot afford")) {
      const pre = exchangesFor(state, o.cost);
      if (pre?.length) options.push({ cardId: o.cardId, how: o.how, pre });
    }
  }
  // Taking nothing (illegal ones are skipped below): RD-96 allows it whenever every card costs one of the bot's.
  options.push({ cardId: null });
  let best: Candidate | null = null;
  for (const { cardId, how, pre = [], replace } of options) {
    const cmd: Command = replace ? { type: "DECIDE", cardId, how, replace } : { type: "DECIDE", cardId, how };
    const after = applyAllOrNull(state, [...pre, cmd]);
    if (!after) continue;
    let cand: Candidate = { commands: [...pre, cmd], state: after, value: evaluate(after, pi, w) };
    // RD-96: another decision may follow (a bonus card waiting for a give-up choice) — decide it too.
    if (after.turn.phase === "decide" && after.currentPlayer === pi && depth < 4) {
      const next = decideGreedy(after, pi, w, depth + 1);
      if (!next) continue;
      cand = { commands: [...cand.commands, ...next.commands], state: next.state, value: next.value };
    } else if (after.turn.quickReturn && after.currentPlayer === pi && depth < 4) {
      const q = quickReturnGreedy(after, pi, w);
      if (!q) continue;
      cand = { commands: [...cand.commands, ...q.commands], state: q.state, value: q.value };
    }
    if (!best || cand.value > best.value) best = cand;
  }
  return best;
}

/** The commands the bot plays for the current player's whole turn. */
export function chooseTurn(
  state: GameState,
  w: BotWeights = DEFAULT_WEIGHTS,
): Command[] {
  const pi = state.currentPlayer;
  let start = state;
  const prefix: Command[] = [];
  // RD-96: a turn left waiting on a card decision (e.g. a bonus card) — decide it.
  if (state.turn.phase === "decide") {
    const d = decideGreedy(state, pi, w);
    if (d) return d.commands;
  }

  // Invoke the best Instant Mastery first if that improves the position (RD-88: one Instant per turn).
  if (state.turn.phase === "rotate") {
    let best: { id: string; state: GameState; value: number } | null = null;
    for (const m of state.players[pi]!.assets.masteries) {
      if (m.charges <= 0 || getMastery(m.id).type !== "instant") continue;
      const r = applyCommand(start, { type: "USE_MASTERY", cardId: m.id });
      if (!r.ok) continue;
      const value = evaluate(r.state, pi, w);
      if (value > evaluate(start, pi, w) + 0.5 && (!best || value > best.value)) best = { id: m.id, state: r.state, value };
    }
    if (best) {
      start = best.state;
      prefix.push({ type: "USE_MASTERY", cardId: best.id });
    }
  }

  // RD-79: play every ready hand card that does not worsen the position (Projects are free).
  if (start.config.freeHandPlay && start.config.cardHand && (start.turn.phase === "rotate" || start.turn.phase === "move")) {
    let again = true;
    while (again) {
      again = false;
      for (const id of playableFromHand(start, pi)) {
        // RD-90: with a choice of card to give up, try each; a forced (same-type) swap needs no choice.
        const room = roomFor(start, pi, id);
        const tries: Command[] = room.replace.length > 0
          ? room.replace.map((r) => ({ type: "PLAY_FROM_HAND", cardId: id, replace: r }) as Command)
          : [{ type: "PLAY_FROM_HAND", cardId: id }];
        let pick: { cmd: Command; state: GameState; value: number } | null = null;
        for (const cmd of tries) {
          const r = applyCommand(start, cmd);
          if (!r.ok) continue;
          const value = evaluate(r.state, pi, w);
          if (!pick || value > pick.value) pick = { cmd, state: r.state, value };
        }
        // A swap must clearly pay off, or the bot would trade cards back and forth.
        const margin = room.replace.length ? 1 : 0;
        if (pick && pick.value >= evaluate(start, pi, w) + margin) {
          start = pick.state;
          prefix.push(pick.cmd);
          again = true;
          break;
        }
      }
    }
  }

  const rotated: { commands: Command[]; state: GameState }[] = [];
  if (start.turn.phase === "rotate") {
    for (const rot of ROTATIONS) {
      const cmd: Command = { type: "ROTATE", ...rot };
      const r = applyCommand(start, cmd);
      if (r.ok) rotated.push({ commands: [cmd], state: r.state });
      else {
        // Designer request 2026-12-04: use the wheels the plan needs — exchange to pay for the turn.
        const pre = rotationExchanges(start, cmd);
        if (pre) rotated.push(pre);
      }
    }
    // RD-76: turning is optional and may involve two wheels. Try no rotation, and Gate + Profession pairs of
    // 1–2 notches (a bounded search: the rules allow more).
    if (start.config.freeRotation) {
      rotated.push({ commands: [], state: start });
      const small = ROTATIONS.filter((r) => r.notches <= 2);
      for (const a of small.filter((r) => r.mechanism === "gate")) {
        const ra = applyCommand(start, { type: "ROTATE", ...a });
        if (!ra.ok) continue;
        for (const b of small.filter((r) => r.mechanism === "profession")) {
          const rb = applyCommand(ra.state, { type: "ROTATE", ...b });
          if (rb.ok) rotated.push({ commands: [{ type: "ROTATE", ...a }, { type: "ROTATE", ...b }], state: rb.state });
        }
      }
    }
  } else {
    rotated.push({ commands: [], state: start });
  }

  let best: Candidate | null = null;
  const consider = (c: Candidate) => {
    if (!best || c.value > best.value) best = c;
  };
  // RD-63: Recalibrate (bring a worker home) also replaces the rotation.
  if (start.turn.phase === "rotate") {
    for (const o of recalibrateOptions(start)) {
      const cmd: Command = {
        type: "RECALIBRATE",
        workerId: o.workerId,
        via: o.via,
      };
      const r = applyCommand(start, cmd);
      if (r.ok)
        consider({
          commands: [cmd],
          state: r.state,
          value: evaluate(r.state, pi, w) - 0.1,
        });
    }
  }
  // RD-51: passing replaces the rotation (and costs a personal Fracture).
  if (
    start.turn.phase === "rotate" &&
    start.config.passRule === "insteadOfRotation"
  ) {
    const p = applyCommand(start, { type: "PASS_MOVEMENT" });
    if (p.ok)
      consider({
        commands: [{ type: "PASS_MOVEMENT" }],
        state: p.state,
        value: evaluate(p.state, pi, w) - 0.25,
      });
  }
  for (const base of rotated) {
    if (
      !base.state.turn.mustQualify &&
      base.state.config.passRule === "afterRotation"
    ) {
      const p = applyCommand(base.state, { type: "PASS_MOVEMENT" });
      if (p.ok)
        consider({
          commands: [...base.commands, { type: "PASS_MOVEMENT" }],
          state: p.state,
          value: evaluate(p.state, pi, w) - 0.25,
        });
    }
    // Designer request 2026-12-04: push started Projects on — a Scientist returning through Origin develops one;
    // exchange resources when that pays for the stage.
    for (const d of developByExchange(base.state, pi)) {
      const after = applyAllOrNull(base.state, d);
      if (after) consider({ commands: [...base.commands, ...d], state: after, value: evaluate(after, pi, w) });
    }
    for (const m of distinctMoves(getLegalMoves(base.state))) {
      // RD-69: at Scientific Council try both — recruiting and the Agenda draw (an empty recruit choice).
      const first = defaultChoice(base.state, m);
      const choices: (ActionChoice | undefined)[] =
        first?.kind === "recruit" && first.professions.length > 0
          ? [first, { kind: "recruit" as const, professions: [] }]
          : [first, ...tokenChoices(base.state, m)]; // RD-85: also Examine / Acquire
      for (const choice of choices) {
        const move: Command = {
          type: "MOVE_WORKER",
          workerId: m.workerId,
          to: m.to,
          choice,
        };
        // An Examination the bot is short of Credits for: exchange first.
        const pre =
          choice?.kind === "examine" && m.to.zone === "board"
            ? (exchangesFor(base.state, tokenPrice(base.state, "examine", spotTokenDiscount(getSpace(m.to.spaceId)))) ?? [])
            : [];
        const preState = pre.length ? applyAllOrNull(base.state, pre) : base.state;
        if (!preState) continue;
        const r = applyCommand(preState, move);
        if (!r.ok) continue;

        if (r.state.turn.phase === "decide") {
          const d = decideGreedy(r.state, pi, w);
          if (d)
            consider({
              commands: [...base.commands, ...pre, move, ...d.commands],
              state: d.state,
              value: d.value,
            });
        } else if (r.state.turn.quickReturn) {
          // RD-60: a quick Origin spot — choose the best return right away.
          const q = quickReturnGreedy(r.state, pi, w);
          if (q)
            consider({
              commands: [...base.commands, ...pre, move, ...q.commands],
              state: q.state,
              value: q.value,
            });
        } else {
          consider({
            commands: [...base.commands, ...pre, move],
            state: r.state,
            value: evaluate(r.state, pi, w),
          });
        }
      }
    }
  }
  if (!best)
    throw new Error(
      `Bot found no legal turn for player ${pi} on turn ${state.turnNumber}`,
    );
  return [...prefix, ...(best as Candidate).commands];
}

/** Apply the bot's whole turn. */
export function playBotTurn(
  state: GameState,
  w: BotWeights = DEFAULT_WEIGHTS,
): GameState {
  return applyBotTurn(state, w).state;
}

/**
 * Plays a bot's whole turn and returns the commands applied. RD-87: like a person, a bot scores an Achievement
 * the moment it meets it during its turn (CLAIM_ACHIEVEMENT after any command that made one claimable).
 */
export function applyBotTurn(state: GameState, w: BotWeights = DEFAULT_WEIGHTS): { state: GameState; commands: Command[] } {
  let s = state;
  const applied: Command[] = [];
  const apply = (c: Command) => {
    const r = applyCommand(s, c);
    if (!r.ok) throw new Error(`Bot command rejected: ${r.error}`);
    s = r.state;
    applied.push(c);
  };
  const claimNow = () => {
    if (s.status === 'finished' || s.turnNumber !== state.turnNumber) return;
    for (const id of claimableAchievements(s, s.currentPlayer)) apply({ type: 'CLAIM_ACHIEVEMENT', achievementId: id });
  };
  for (const c of chooseTurn(s, w)) {
    apply(c);
    claimNow();
  }
  return { state: s, commands: applied };
}

/** Name of the action a move would use, for debugging bot behaviour. */
export const actionOf = (spaceId: string) =>
  SEGMENT_BY_ID.get(getSpace(spaceId).segmentId)!.actionId;
