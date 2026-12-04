import { getFacility, getTechnology } from '../data/cards';
import type { ActionId, Mechanism, Profession } from '../types/board';
import type { Passive } from '../types/cards';
import type { GameState, PlayerState } from '../types/game';
import type { Pile } from '../types/resources';
import { toPile } from './EffectEngine';
import { addPiles, emptyPile } from './ResourceEngine';
import { selectedEffects } from './EnhancementEngine';

export interface ActivePassive {
  sourceId: string;
  passive: Passive;
}

/** Learned Technology abilities, plus advanced abilities of Level II Facilities. */
export function activePassives(state: GameState, playerIndex: number): ActivePassive[] {
  const player = state.players[playerIndex] as PlayerState | undefined;
  if (!player?.assets) return [];
  const out: ActivePassive[] = player.assets.technologies.map((id) => ({ sourceId: id, passive: getTechnology(id).learned }));
  for (const f of player.assets.facilities) if (f.level === 2) out.push({ sourceId: f.id, passive: getFacility(f.id).advanced });
  return out;
}

const sumPiles = (piles: Pile[]) => piles.reduce(addPiles, emptyPile());

/** Card passives plus Enhancements on the selected sectors (charge-free bonuses only; Masteries are separate). */
export function actionBonusFor(state: GameState, playerIndex: number, action: ActionId): Pile {
  return sumPiles([
    ...activePassives(state, playerIndex).flatMap(({ passive: p }) => (p.kind === 'actionBonus' && p.action === action ? [toPile(p.pile)] : [])),
    ...selectedEffects(state, playerIndex, 'actionBonus').flatMap((e) => (e.action === action ? [toPile(e.pile)] : [])),
  ]);
}

export function returnBonusFor(state: GameState, playerIndex: number, profession: Profession): Pile {
  return sumPiles(
    activePassives(state, playerIndex).flatMap(({ passive: p }) =>
      p.kind === 'returnBonus' && p.profession === profession ? [toPile(p.pile)] : [],
    ),
  );
}

export function freeNotches(state: GameState, playerIndex: number, mechanism: Mechanism): number {
  return activePassives(state, playerIndex).filter(({ passive: p }) => p.kind === 'freeNotch' && p.mechanism === mechanism).length;
}

export function passiveDiscount(state: GameState, playerIndex: number, category: 'technology' | 'facility' | 'project'): number {
  const cards = activePassives(state, playerIndex).reduce(
    (n, { passive: p }) => n + (p.kind === 'discount' && p.category === category ? p.amount : 0),
    0,
  );
  const enh = selectedEffects(state, playerIndex, 'scienceDiscount').reduce((n, e) => n + e.amount, 0);
  return cards + enh;
}

export function hasTfShield(state: GameState, playerIndex: number): boolean {
  return activePassives(state, playerIndex).some(({ passive: p }) => p.kind === 'tfShield');
}
