import { GATE_WHEEL_SIZE, PROFESSION_WHEEL_SIZE } from './RotationEngine';
import { getEnhancement } from '../data/cards';
import type { EnhancementCard, EnhancementEffect, EnhancementWheel } from '../types/cards';
import type { GameState, PlayerState } from '../types/game';
import { mod } from '../utils/math';

/**
 * Wheel Enhancements modify a wheel-position tile; their effect applies while that sector is the
 * selected one (RD-35). They never change the number of positions, increments or gearing.
 * (Selected sectors are computed here directly to avoid an import cycle with RotationEngine.)
 */
export function sectorEnhancement(player: PlayerState, wheel: EnhancementWheel, sector: number): EnhancementCard | null {
  const id = wheel === 'gate' ? player.gateWheel.enhancements?.[sector] : player.professionWheel.enhancements?.[sector];
  return id ? getEnhancement(id) : null;
}

export function selectedSectors(state: GameState, playerIndex: number): { gate: number; profession: number } {
  const player = state.players[playerIndex] as PlayerState;
  return { gate: mod(-player.gateWheel.rotation, GATE_WHEEL_SIZE), profession: mod(-state.board.professionRotation, PROFESSION_WHEEL_SIZE) };
}

/** Enhancements on the currently selected Gate and Profession sectors. */
export function selectedEnhancements(state: GameState, playerIndex: number): EnhancementCard[] {
  const player = state.players[playerIndex] as PlayerState;
  const sel = selectedSectors(state, playerIndex);
  return [sectorEnhancement(player, 'gate', sel.gate), sectorEnhancement(player, 'profession', sel.profession)].filter(
    (e): e is EnhancementCard => e !== null,
  );
}

export function selectedEffects<K extends EnhancementEffect['kind']>(
  state: GameState,
  playerIndex: number,
  kind: K,
): Extract<EnhancementEffect, { kind: K }>[] {
  return selectedEnhancements(state, playerIndex)
    .map((e) => e.effect)
    .filter((e): e is Extract<EnhancementEffect, { kind: K }> => e.kind === kind);
}

/**
 * RD-62: the symbols usable through the selected sector of a wheel — the installed tile's symbols, else the
 * printed tile. Gate symbols are Gate ids (or 'origin'), profession symbols are professions.
 */
export function selectedSymbols(state: GameState, playerIndex: number, wheel: EnhancementWheel): string[] {
  const player = state.players[playerIndex] as PlayerState;
  const sel = selectedSectors(state, playerIndex);
  const sector = wheel === 'gate' ? sel.gate : sel.profession;
  const enh = sectorEnhancement(player, wheel, sector);
  if (enh?.effect.kind === 'tile') return enh.effect.symbols;
  return [wheel === 'gate' ? player.gateWheel.tiles[sector]! : player.professionWheel.tiles[sector]!];
}

/** RD-62: may this Enhancement tile replace the given sector (its printed tile is one of the tile's symbols)? */
export function tileFits(player: PlayerState, card: EnhancementCard, sector: number): boolean {
  if (card.effect.kind !== 'tile') return true;
  const printed = card.type === 'gate' ? player.gateWheel.tiles[sector] : player.professionWheel.tiles[sector];
  return printed !== undefined && card.effect.symbols.includes(printed);
}

/** RD-62: the reward choices the selected tiles ask for after this turn's move. */
export function tileChoicesNeeded(state: GameState, playerIndex: number): { wheel: EnhancementWheel; kind: 'anyResource' | 'artifactOrMastery' }[] {
  const player = state.players[playerIndex] as PlayerState;
  const sel = selectedSectors(state, playerIndex);
  const out: { wheel: EnhancementWheel; kind: 'anyResource' | 'artifactOrMastery' }[] = [];
  for (const wheel of ['gate', 'profession'] as const) {
    const enh = sectorEnhancement(player, wheel, wheel === 'gate' ? sel.gate : sel.profession);
    const choice = enh?.effect.kind === 'tile' ? enh.effect.gain?.choice : undefined;
    if (choice) out.push({ wheel, kind: choice });
  }
  return out;
}
