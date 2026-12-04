import { PILE_KEYS, RESOURCE_TYPES, type DepositSlot, type Pile, type ResourceType } from '../types/resources';

export const emptyPile = (): Pile => ({ materials: 0, knowledge: 0, credits: 0, energy: 0, tf: 0 });
export const emptySlot = (): DepositSlot => ({ settled: emptyPile(), fresh: emptyPile() });

export function pileOf(resource: ResourceType | 'tf', amount: number): Pile {
  const p = emptyPile();
  p[resource] = amount;
  return p;
}

export function addPiles(a: Pile, b: Pile): Pile {
  const out = emptyPile();
  for (const k of PILE_KEYS) out[k] = a[k] + b[k];
  return out;
}

export function subtractResources(a: Pile, b: Pile): Pile {
  const out = { ...a };
  for (const k of RESOURCE_TYPES) out[k] = a[k] - b[k];
  return out;
}

export function canAfford(inventory: Pile, cost: Pile): boolean {
  return RESOURCE_TYPES.every((k) => inventory[k] >= cost[k]);
}

export function pileIsEmpty(p: Pile): boolean {
  return PILE_KEYS.every((k) => p[k] === 0);
}

export function pileTotal(p: Pile): number {
  return PILE_KEYS.reduce((sum, k) => sum + p[k], 0);
}

const SHORT: Record<keyof Pile, string> = { materials: 'M', knowledge: 'K', credits: 'C', energy: 'E', tf: 'TF' };
export function formatPile(p: Pile): string {
  const parts = PILE_KEYS.filter((k) => p[k] !== 0).map((k) => `${p[k]}${SHORT[k]}`);
  return parts.length ? parts.join(' ') : 'nothing';
}

/** Deposit into the fresh (not-yet-collectable) bucket. Mutates the slot. */
export function depositFresh(slot: DepositSlot, pile: Pile): void {
  slot.fresh = addPiles(slot.fresh, pile);
}

/** Take everything settled from a slot. Mutates the slot, returns the collected pile. */
export function collectSettled(slot: DepositSlot): Pile {
  const taken = slot.settled;
  slot.settled = emptyPile();
  return taken;
}

/** End-of-turn: fresh deposits become collectable (RD-01). Mutates the slot. */
export function settleSlot(slot: DepositSlot): void {
  slot.settled = addPiles(slot.settled, slot.fresh);
  slot.fresh = emptyPile();
}
