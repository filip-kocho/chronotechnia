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

/** Apply effects to the given player in a draft state. Returns log lines. */
export function applyEffects(draft: GameState, playerIndex: number, effects: Effect[]): string[] {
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
        const times = Math.min(e.max, ownedCount(player, e.per));
        const base = toPile(e.pile);
        const p = emptyPile();
        for (const k of PILE_KEYS) p[k] = base[k] * times;
        player.inventory = addPiles(player.inventory, p);
        lines.push(`+${formatPile(p)} (${times}× per ${e.per})`);
        break;
      }
    }
  }
  return lines;
}
