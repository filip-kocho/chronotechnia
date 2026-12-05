import { getCard, getEnhancement, getFacility, getMastery, getProject, getTechnology } from '../data/cards';
import type { EnhancementCard } from '../types/cards';
import type { CardMode, GameState, PlayerState, Worker } from '../types/game';
import type { Pile } from '../types/resources';
import { refillMarkets } from './CardEngine';
import { applyEffects, payCost, RuleError, toPile } from './EffectEngine';
import { triggerEffects } from './MasteryEngine';
import { formatPile } from './ResourceEngine';
import { tileFits } from './EnhancementEngine';
import { discardHandCard, giveUpCard, workerDiscardOptions } from './CardLimits';
import { nextStageName, stageCost } from './ScientificDependencyEngine';

/**
 * Lab worker spots (RD-25, RD-36). A returning worker may take, instead of its profession track:
 *  • Engineer     → an owned Technology      → activation
 *  • Architect    → an owned Facility        → operate (Level I/II), or upgrade a Level I Facility
 *  • Scientist    → an owned Project         → develop it one stage (requires its Facility types)
 *  • Chronomancer → an owned Temporal Mastery not at full charge → recharge it
 *  • Explorer     → a Wheel Enhancement from the market → install it on a sector of the matching wheel
 * Each card has one spot; the worker stays there until redeployed.
 */
export interface CardSpotOption {
  cardId: string;
  mode: CardMode;
  cost: Pile;
  label: string;
  /** Enhancement install only: target sector on the matching wheel. */
  sector?: number;
  /** RD-96: the hand card / Artifact (DC) or worker id (DW) the player chose to discard for the tile. */
  discard?: string;
}

/** RD-61: each player's Explorer worker spot between their wheels (used to install a Wheel Enhancement). */
export const explorerSpotId = (owner: number) => `explorer-spot-p${owner}`;

export function occupiedCards(state: GameState): Set<string> {
  const s = new Set<string>();
  for (const w of state.workers) if (w.location.zone === 'lab-card') s.add(w.location.cardId);
  return s;
}

/** Card spots this worker could return to (prerequisites checked; affordability is checked by the caller). */
export function cardSpotsFor(state: GameState, worker: Worker): CardSpotOption[] {
  const pi = worker.owner;
  const player = state.players[pi] as PlayerState;
  const occupied = occupiedCards(state);
  const out: CardSpotOption[] = [];
  switch (worker.profession) {
    case 'engineer':
      for (const id of player.assets.technologies) {
        if (occupied.has(id)) continue;
        const t = getTechnology(id);
        out.push({ cardId: id, mode: 'operate', cost: toPile(t.activation.cost), label: `activate ${t.name}` });
      }
      break;
    case 'architect':
      for (const f of player.assets.facilities) {
        if (occupied.has(f.id)) continue;
        const card = getFacility(f.id);
        const op = f.level === 1 ? card.level1 : card.level2;
        out.push({ cardId: f.id, mode: 'operate', cost: toPile(op.cost), label: `operate ${card.name} (Level ${f.level === 1 ? 'I' : 'II'})` });
        if (f.level === 1) out.push({ cardId: f.id, mode: 'upgrade', cost: toPile(card.upgradeCost), label: `upgrade ${card.name} to Level II` });
      }
      break;
    case 'scientist':
      for (const p of player.assets.projects) {
        if (occupied.has(p.id)) continue;
        const stage = nextStageName(p.stage);
        if (!stage) continue;
        if (stage === 'completion' && state.config.projectCompletion !== 'lab') continue; // UR-07
        const card = getProject(p.id);
        // RD-66 / RD-81: Facility types are a requirement to START a Project only (a Contract may have stood in).
        out.push({ cardId: p.id, mode: 'operate', cost: stageCost(state, pi, card, stage), label: `develop ${card.name}: ${stage}` });
      }
      break;
    case 'chronomancer':
      for (const m of player.assets.masteries) {
        if (occupied.has(m.id)) continue;
        const card = getMastery(m.id);
        if (m.charges >= card.capacity) continue;
        out.push({ cardId: m.id, mode: 'operate', cost: toPile(card.recharge.cost), label: `recharge ${card.name}` });
      }
      break;
    case 'explorer':
      // RD-61: one Explorer spot per player; it stays occupied until that Explorer is deployed again.
      if (occupied.has(explorerSpotId(pi))) break;
      // RD-90: no more installed Enhancements than Explorers — at the limit a tile can only replace one of yours.
      const installed = [...player.gateWheel.enhancements, ...player.professionWheel.enhancements].filter(Boolean).length;
      const explorers = state.workers.filter((w) => w.owner === pi && w.profession === 'explorer').length;
      const atLimit = !!state.config.cardLimits && installed >= explorers;
      for (const id of state.supply.enhancementMarket) {
        const card = getEnhancement(id);
        const discards = discardChoices(state, worker, card.discard);
        if (!discards.length) continue;
        const size = card.type === 'gate' ? 6 : 5;
        // RD-62: resources are paid; `tf` in the cost is taken as personal Fractures.
        const cost = { ...toPile(card.cost), tf: 0 };
        for (let sector = 0; sector < size; sector++) {
          if (!tileFits(player, card, sector)) continue; // a tile replaces a sector showing one of its symbols
          if (atLimit && !(card.type === 'gate' ? player.gateWheel : player.professionWheel).enhancements[sector]) continue;
          for (const d of discards)
            out.push({ cardId: id, mode: 'install', cost, sector, label: `install ${card.name} on ${card.type} sector ${sector}`, ...(d ? { discard: d } : {}) });
        }
      }
      break;
  }
  return out;
}

/** Resolve a card-spot operation for the worker's owner (mutates the draft). Returns log lines. */
export function performCardOperation(draft: GameState, worker: Worker, cardId: string, mode: CardMode, sector?: number, discard?: string): string[] {
  const pi = worker.owner;
  const player = draft.players[pi] as PlayerState;
  const spots = cardSpotsFor(draft, worker).filter((o) => o.cardId === cardId && o.mode === mode && o.sector === sector);
  if (!spots.length) throw new RuleError('That card spot is not available to this worker.');
  // RD-96: a tile that costs a card or a worker — the player names which.
  const spot = spots.find((o) => o.discard === discard);
  if (!spot) throw new RuleError('Choose which card or worker to discard for this tile.');
  payCost(player, spot.cost, spot.label);
  // The Explorer sits on its wheel spot; every other worker sits on the card it used.
  worker.location = { zone: 'lab-card', cardId: worker.profession === 'explorer' ? explorerSpotId(pi) : cardId };
  const paid = formatPile(spot.cost);

  switch (worker.profession) {
    case 'engineer': {
      const fx = applyEffects(draft, pi, getTechnology(cardId).activation.effects);
      return [`Engineer activated ${getTechnology(cardId).name} (paid ${paid}): ${fx.join(', ')}`];
    }
    case 'architect': {
      const owned = player.assets.facilities.find((f) => f.id === cardId)!;
      const card = getFacility(cardId);
      if (mode === 'upgrade') {
        owned.level = 2;
        return [`Architect upgraded ${card.name} to Level II (paid ${paid}); advanced ability now active`];
      }
      const fx = applyEffects(draft, pi, (owned.level === 1 ? card.level1 : card.level2).effects);
      return [`Architect operated ${card.name} (paid ${paid}): ${fx.join(', ')}`];
    }
    case 'chronomancer': {
      const owned = player.assets.masteries.find((m) => m.id === cardId)!;
      const card = getMastery(cardId);
      owned.charges = card.capacity;
      const fx = applyEffects(draft, pi, card.recharge.effects);
      return [`Chronomancer recharged ${card.name} to ${card.capacity} (paid ${paid})${fx.length ? `: ${fx.join(', ')}` : ''}`];
    }
    case 'explorer': {
      const card = getEnhancement(cardId);
      const extra = installExtras(draft, worker, card, spot.discard);
      const wheel = card.type === 'gate' ? player.gateWheel : player.professionWheel;
      const replaced = wheel.enhancements[sector!];
      wheel.enhancements[sector!] = cardId;
      if (replaced) draft.supply.enhancementDeck.push(replaced); // RD-62: the replaced tile goes under the deck
      draft.supply.enhancementMarket = draft.supply.enhancementMarket.filter((id) => id !== cardId);
      if (draft.config.marketRefill === 'immediate') refillMarkets(draft); // RD-55: else at round start
      return [
        `Explorer installed ${card.name} on ${card.type} sector ${sector} (paid ${paid}${extra})${replaced ? `, replacing ${getEnhancement(replaced).name}` : ''}`,
      ];
    }
    case 'scientist': {
      const owned = player.assets.projects.find((p) => p.id === cardId)!;
      const card = getProject(cardId);
      const stage = nextStageName(owned.stage)!;
      owned.stage = (owned.stage + 1) as 2 | 3 | 4;
      const fx = applyEffects(draft, pi, card.stages[stage].effects);
      const lines = [`Scientist developed ${card.name}: ${stage} (paid ${paid})${fx.length ? `: ${fx.join(', ')}` : ''}`];
      if (owned.stage === 4) {
        player.legacyPoints += card.lp;
        draft.temporalRestoration += card.tr;
        lines.push(`Project ${card.name} COMPLETED: +${card.lp} LP, Temporal Restoration +${card.tr}`);
        lines.push(...triggerEffects(draft, pi, 'onProjectComplete'));
      }
      return lines;
    }
  }
}

// ── RD-62: Enhancement install extras ───────────────────────────────────────
/**
 * RD-96: what the player may discard for a tile — DC: any hand card or owned Artifact; DW: one of their other Lab
 * workers (one per profession). [undefined] when the tile costs no discard; [] when it cannot be paid.
 */
function discardChoices(state: GameState, explorer: Worker, discard?: 'card' | 'worker'): (string | undefined)[] {
  const player = state.players[explorer.owner] as PlayerState;
  if (discard === 'card') return [...(player.assets.hand ?? []).map((h) => h.id), ...player.assets.artifacts];
  if (discard === 'worker') return workerDiscardOptions(state, explorer.owner, explorer.id);
  return [undefined];
}

/** Take the Fractures and make the discard the tile costs. Returns a log suffix. */
function installExtras(draft: GameState, explorer: Worker, card: EnhancementCard, choice?: string): string {
  const player = draft.players[explorer.owner] as PlayerState;
  const parts: string[] = [];
  const tf = card.cost.tf ?? 0;
  if (tf > 0) {
    player.inventory = { ...player.inventory, tf: player.inventory.tf + tf };
    parts.push(`took ${tf} TF`);
  }
  if (card.discard === 'card') {
    // RD-96: the card the player chose — a hand card or an owned Artifact (to the bottom of its deck).
    if ((player.assets.hand ?? []).some((h) => h.id === choice)) parts.push(discardHandCard(draft, explorer.owner, choice!));
    else parts.push(`discarded Artifact ${getCard(choice!).name} (${giveUpCard(draft, explorer.owner, choice!)})`);
  }
  if (card.discard === 'worker') {
    const idx = draft.workers.findIndex((w) => w.id === choice);
    const [gone] = draft.workers.splice(idx, 1);
    parts.push(`discarded a worker (${gone!.profession})`);
  }
  return parts.length ? `; ${parts.join(', ')}` : '';
}
