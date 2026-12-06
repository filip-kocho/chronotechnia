import { getCard } from '../data/cards';
import { MAX_MASTERY_CHARGES } from '../data/phase4Cards';
import type { CardCategory, Effect, PileSpec } from '../types/cards';
import type { GameState, PlayerState } from '../types/game';
import { PILE_KEYS, type Pile } from '../types/resources';
import { addPiles, canAfford, emptyPile, formatPile, subtractResources } from './ResourceEngine';

/** Thrown inside command resolution for a rule violation; applyCommand turns it into { ok: false }. */
export class RuleError extends Error {}

export function toPile(spec: PileSpec): Pile {
  const p = emptyPile();
  for (const k of PILE_KEYS) p[k] = spec[k] ?? 0;
  return p;
}

export function payCost(player: PlayerState, cost: Pile, what: string): void {
  if (!canAfford(player.inventory, cost)) throw new RuleError(`Cannot afford ${formatPile(cost)} for ${what}.`);
  player.inventory = subtractResources(player.inventory, cost);
}

export function ownedCount(player: PlayerState, category: CardCategory): number {
  switch (category) {
    case 'artifact':
      return player.assets.artifacts.length;
    case 'technology':
      return player.assets.technologies.length;
    case 'facility':
      return player.assets.facilities.length;
    case 'project':
      return player.assets.projects.length;
  }
}

/** Remove machine Fractures from the player's own wheel sectors, settled before fresh. Returns removed count. */
function cleanseWheels(player: PlayerState, amount: number): number {
  let left = amount;
  const slots = [...player.gateWheel.sectors, ...player.professionWheel.sectors];
  for (const bucket of ['settled', 'fresh'] as const) {
    for (const slot of slots) {
      if (left === 0) return amount;
      const take = Math.min(left, slot[bucket].tf);
      slot[bucket].tf -= take;
      left -= take;
    }
  }
  return amount - left;
}

/** RD-101: extra Mastery charges from Technologies (inline: PassiveEngine imports this module). */
function capacityBonusOf(state: GameState, pi: number): number {
  const player = state.players[pi] as PlayerState;
  return player.assets.technologies.reduce((n, id) => {
    const p = (getCard(id) as { learned?: { kind: string; what?: string; amount?: number } }).learned;
    return n + (p?.kind === 'capacity' && p.what === 'masteryCharges' ? (p.amount ?? 0) : 0);
  }, 0);
}

/** Apply effects to the given player in a draft state. Returns log lines. */
export function applyEffects(draft: GameState, playerIndex: number, effects: Effect[], source?: string): string[] {
  const player = draft.players[playerIndex] as PlayerState;
  const lines: string[] = [];
  for (const e of effects) {
    switch (e.op) {
      case 'gain': {
        const p = toPile(e.pile);
        player.inventory = addPiles(player.inventory, p);
        lines.push(`+${formatPile(p)}`);
        break;
      }
      case 'removeTf': {
        const removed = Math.min(e.amount, player.inventory.tf);
        player.inventory.tf -= removed;
        lines.push(`removed ${removed} TF`);
        break;
      }
      case 'cleanseWheels':
        lines.push(`cleansed ${cleanseWheels(player, e.amount)} wheel TF`);
        break;
      case 'lp':
        player.legacyPoints += e.amount;
        lines.push(`+${e.amount} LP`);
        break;
      case 'tr':
        draft.temporalRestoration += e.amount;
        lines.push(`+${e.amount} TR`);
        break;
      case 'gainPer': {
        const times = Math.min(e.max ?? Infinity, ownedCount(player, e.per));
        const base = toPile(e.pile);
        const p = emptyPile();
        for (const k of PILE_KEYS) p[k] = base[k] * times;
        player.inventory = addPiles(player.inventory, p);
        lines.push(`+${formatPile(p)} (${times}× per ${e.per})`);
        break;
      }
      case 'rechargeMastery': {
        // RD-100: other Masteries regain charges (the one resolving this, if any, is skipped by the caller's source).
        let n = 0;
        for (const m of player.assets.masteries) {
          const cap = Math.min(MAX_MASTERY_CHARGES, (getCard(m.id) as { capacity: number }).capacity + capacityBonusOf(draft, playerIndex)); // RD-107
          const add = Math.min(e.amount, cap - m.charges);
          if (add > 0 && m.id !== source) { m.charges += add; n += add; }
        }
        lines.push(`recharged ${n} Mastery charge${n === 1 ? '' : 's'}`);
        break;
      }
      case 'tfToLp': {
        // RD-101: spend Fractures from your supply for Legacy.
        const n = Math.min(e.max, player.inventory.tf);
        player.inventory.tf -= n;
        player.legacyPoints += n;
        lines.push(`discarded ${n} TF for +${n} LP`);
        break;
      }
    }
  }
  return lines;
}
