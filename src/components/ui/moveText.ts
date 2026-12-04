import { SEGMENT_BY_ID, getSpace } from '../../game/data/board';
import { previewAction } from '../../game/engine/ActionEngine';
import type { MoveOption } from '../../game/engine/MovementEngine';
import { formatPile } from '../../game/engine/ResourceEngine';
import type { GameState } from '../../game/types/game';
import { PROFESSION_LABEL } from './icons';

export const moveKey = (m: MoveOption): string =>
  m.to.zone === 'board' ? m.to.spaceId : m.to.zone === 'lab-card' ? `${m.to.cardId}:${m.to.mode}` : 'track';

/** Plain-text description of a move (tooltips, debug panel). */
export function describeMove(game: GameState, m: MoveOption): string {
  const w = game.workers.find((x) => x.id === m.workerId)!;
  const from = w.location.zone === 'board' ? w.location.spaceId : 'Lab';
  if (m.to.zone === 'lab-return') return `${PROFESSION_LABEL[w.profession]}: ${from} → Origin → return track`;
  if (m.to.zone === 'lab-card') {
    return `${PROFESSION_LABEL[w.profession]}: ${from} → Origin → ${m.cardLabel} · pay ${m.cardCost ? formatPile(m.cardCost) : 'nothing'}`;
  }
  const space = getSpace(m.to.spaceId);
  const seg = SEGMENT_BY_ID.get(space.segmentId)!;
  const effect = previewAction(game, space, m.specialization ?? 'neutral');
  const tf = m.spaceTf ? ` · +${m.spaceTf} TF` : '';
  return `${PROFESSION_LABEL[w.profession]}: ${from} → ${space.id} ${seg.name} · ${m.specialization} · ${effect}${tf}`;
}
