import { getMastery } from '../data/cards';
import type { MasteryCard, MasteryHook, OwnedMastery } from '../types/cards';
import type { GameState, PlayerState } from '../types/game';
import { applyEffects, RuleError } from './EffectEngine';

/**
 * Temporal Masteries. Permanent and Triggered abilities fire automatically while charged, spending
 * one charge per use; Instant abilities are invoked with USE_MASTERY. A returning Chronomancer
 * recharges a Mastery to full capacity (LabCardEngine).
 */
export function chargedWithHook<K extends MasteryHook['kind']>(
  player: PlayerState,
  kind: K,
  match: (h: Extract<MasteryHook, { kind: K }>) => boolean = () => true,
): { owned: OwnedMastery; card: MasteryCard; hook: Extract<MasteryHook, { kind: K }> }[] {
  const out: { owned: OwnedMastery; card: MasteryCard; hook: Extract<MasteryHook, { kind: K }> }[] = [];
  for (const owned of player.assets.masteries) {
    if (owned.charges <= 0) continue;
    const card = getMastery(owned.id);
    const hook = card.hook;
    if (hook && hook.kind === kind && match(hook as Extract<MasteryHook, { kind: K }>)) {
      out.push({ owned, card, hook: hook as Extract<MasteryHook, { kind: K }> });
    }
  }
  return out;
}

export function spendCharge(player: PlayerState, masteryId: string): void {
  const m = player.assets.masteries.find((x) => x.id === masteryId);
  if (!m || m.charges <= 0) throw new RuleError('That Mastery has no charges.');
  m.charges -= 1;
}

/** Fire every charged Triggered Mastery with an effect-list hook of this kind. Returns log lines. */
export function triggerEffects(draft: GameState, playerIndex: number, kind: 'onProjectComplete' | 'onPass' | 'onDeploy' | 'onReturn'): string[] {
  const player = draft.players[playerIndex] as PlayerState;
  const lines: string[] = [];
  for (const { owned, card, hook } of chargedWithHook(player, kind)) {
    spendCharge(player, owned.id);
    const fx = applyEffects(draft, playerIndex, (hook as { effects: Parameters<typeof applyEffects>[2] }).effects, owned.id);
    lines.push(`Mastery ${card.name} triggered: ${fx.join(', ')} (${owned.charges} charge${owned.charges === 1 ? '' : 's'} left)`);
  }
  return lines;
}

/** USE_MASTERY: resolve an Instant Mastery for the active player. */
export function useInstant(draft: GameState, cardId: string): string[] {
  const player = draft.players[draft.currentPlayer] as PlayerState;
  const owned = player.assets.masteries.find((m) => m.id === cardId);
  if (!owned) throw new RuleError('You do not own that Mastery.');
  const card = getMastery(cardId);
  if (card.type !== 'instant' || !card.effects) throw new RuleError(`${card.name} is not an Instant Mastery.`);
  spendCharge(player, cardId);
  const fx = applyEffects(draft, draft.currentPlayer, card.effects, cardId);
  return [`Invoked Mastery ${card.name}: ${fx.join(', ')} (${owned.charges} left)`];
}
