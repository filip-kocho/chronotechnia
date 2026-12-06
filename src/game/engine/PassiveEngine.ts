import { getFacility, getTechnology } from '../data/cards';
import { MAX_MASTERY_CHARGES } from '../data/phase4Cards';
import type { ActionId, Mechanism, Profession } from '../types/board';
import type { ExchangeResource, Passive } from '../types/cards';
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

/** RD-100: Technology bonus when a worker of `profession` takes a card spot in the owner's laboratory. */
export function cardSpotBonusFor(state: GameState, playerIndex: number, profession: Profession): Pile {
  return sumPiles(
    activePassives(state, playerIndex).flatMap(({ passive: p }) =>
      p.kind === 'cardSpotBonus' && p.profession === profession ? [toPile(p.pile)] : [],
    ),
  );
}

/** RD-101: the player's personal 1 → 1 exchanges from Technologies. */
export function personalExchanges(state: GameState, playerIndex: number): { give: ExchangeResource; get: ExchangeResource }[] {
  return activePassives(state, playerIndex).flatMap(({ passive: p }) => (p.kind === 'exchange' ? [{ give: p.give, get: p.get }] : []));
}

/** What exchanging `give` for 1 `get` costs this player: the board rate, or 1 with a Technology (null: not offered). */
export function exchangePrice(state: GameState, playerIndex: number, give: string, get: string, base: number | null): number | null {
  const own = personalExchanges(state, playerIndex).some((x) => x.give === give && x.get === get);
  return own ? 1 : base;
}

type Capacity = Extract<Passive, { kind: 'capacity' }>['what'];
/** RD-101: extra card capacity from Technologies. */
export function capacityBonus(state: GameState, playerIndex: number, what: Capacity): number {
  return activePassives(state, playerIndex).reduce((n, { passive: p }) => n + (p.kind === 'capacity' && p.what === what ? p.amount : 0), 0);
}
export const handLimitOf = (state: GameState, pi: number) => state.config.handLimit + capacityBonus(state, pi, 'hand');
export const agendaLimitOf = (state: GameState, pi: number) => state.config.maxActiveAgendas + capacityBonus(state, pi, 'agendas');
/** A Mastery's charge capacity for this player (RD-101: + Technology bonus). */
/** RD-107: never above MAX_MASTERY_CHARGES (3), whatever a Technology adds. */
export const masteryCapacityOf = (state: GameState, pi: number, base: number) =>
  Math.min(MAX_MASTERY_CHARGES, base + capacityBonus(state, pi, 'masteryCharges'));

/** RD-101: Technology bonus when collecting the selected sector of a wheel, and whether the next sector is collected too. */
export function collectBonusFor(state: GameState, playerIndex: number, mechanism: 'gate' | 'profession'): { pile: Pile; next: boolean } {
  const ps = activePassives(state, playerIndex);
  return {
    pile: sumPiles(ps.flatMap(({ passive: p }) => (p.kind === 'collectBonus' && p.mechanism === mechanism ? [toPile(p.pile)] : []))),
    next: ps.some(({ passive: p }) => p.kind === 'collectNext' && p.mechanism === mechanism),
  };
}
export function deployBonusFor(state: GameState, playerIndex: number): Pile {
  return sumPiles(activePassives(state, playerIndex).flatMap(({ passive: p }) => (p.kind === 'deployBonus' ? [toPile(p.pile)] : [])));
}
export function cardSpotDiscountFor(state: GameState, playerIndex: number): number {
  return activePassives(state, playerIndex).reduce((n, { passive: p }) => n + (p.kind === 'cardSpotDiscount' ? p.amount : 0), 0);
}

export function hasTfShield(state: GameState, playerIndex: number): boolean {
  return activePassives(state, playerIndex).some(({ passive: p }) => p.kind === 'tfShield');
}
