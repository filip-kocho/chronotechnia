import type { GameState, PlayerState } from '../types/game';
import { sectorEnhancement } from './EnhancementEngine';
import { depositFresh, pileOf } from './ResourceEngine';
import { selectedGateSector, selectedProfessionSector } from './RotationEngine';

/** Personal TF supply helpers. Mutate a draft player. */
export function gainPersonalTf(player: PlayerState, amount: number): void {
  player.inventory.tf += amount;
}

/** Removes up to `amount` personal TF; returns how many were actually removed (RD-11). */
export function removePersonalTf(player: PlayerState, amount: number): number {
  const removed = Math.min(amount, player.inventory.tf);
  player.inventory.tf -= removed;
  return removed;
}

/**
 * Pass contamination (RD-08): 1 machine Fracture on the selected Gate sector, the selected
 * Profession sector, and the Future Portal. Goes into the fresh buckets. A 'tfGuard' Enhancement on
 * a sector keeps its Fracture off (RD-35). Mutates the draft; returns the number of guarded sectors.
 */
export function contaminateOnPass(draft: GameState): number {
  const player = draft.players[draft.currentPlayer] as PlayerState;
  let guarded = 0;
  const gs = selectedGateSector(player);
  if (sectorEnhancement(player, 'gate', gs)?.effect.kind === 'tfGuard') guarded++;
  else depositFresh(player.gateWheel.sectors[gs]!, pileOf('tf', 1));
  const ps = selectedProfessionSector(draft);
  if (sectorEnhancement(player, 'profession', ps)?.effect.kind === 'tfGuard') guarded++;
  else depositFresh(player.professionWheel.sectors[ps]!, pileOf('tf', 1));
  depositFresh(draft.board.portal, pileOf('tf', 1));
  return guarded;
}
