export const RESOURCE_TYPES = ['materials', 'knowledge', 'credits', 'energy'] as const;
export type ResourceType = (typeof RESOURCE_TYPES)[number];

/** A pile of the four core resources plus Temporal Fractures. */
export type Pile = Record<ResourceType, number> & { tf: number };
export type PileKey = keyof Pile;
export const PILE_KEYS: readonly PileKey[] = [...RESOURCE_TYPES, 'tf'];

/**
 * A place on a wheel or the Future Portal where payments/contamination accumulate.
 * `fresh` holds what was deposited during the current turn and cannot be collected
 * until it is settled at end of turn (RD-01, no same-turn recovery).
 */
export interface DepositSlot {
  settled: Pile;
  fresh: Pile;
}
