import { NATURAL_DIRECTION } from '../../game/engine/RotationEngine';
import { validateRotation } from '../../game/engine/TurnEngine';
import { applyPreviews, useGameStore } from '../../game/state/gameStore';
import type { Direction, Mechanism } from '../../game/types/board';
import type { GameState } from '../../game/types/game';
import type { PileKey } from '../../game/types/resources';
import { RESOURCE_LABEL } from '../ui/icons';
import type { ArrowControl } from './RotationArrow';

/** RD-76: natural Gate notches cost Materials, natural Future notches Energy. */
const COST_KIND_FREE: Record<Mechanism, Record<Direction, PileKey>> = {
  gate: { cw: 'materials', ccw: 'knowledge' },
  profession: { ccw: 'credits', cw: 'knowledge' },
  future: { cw: 'energy', ccw: 'knowledge' },
};
const COST_KIND: Record<Mechanism, Record<Direction, PileKey>> = {
  gate: { cw: 'energy', ccw: 'knowledge' },
  profession: { ccw: 'credits', cw: 'knowledge' },
  future: { cw: 'materials', ccw: 'knowledge' },
};
const MECH_NAME: Record<Mechanism, string> = { gate: 'Gate wheel', profession: 'Profession wheel', future: 'Future ring' };

/**
 * Rotation-arrow controls for a player's mechanisms. When the board is not interactive (a bot's turn, another
 * player's board) the arrows stay drawn — greyed and unclickable — so the wheels always show their costs.
 */
export function useWheelArrows(game: GameState, interactive: boolean) {
  const { preview, previews, nudge } = useGameStore();
  // RD-78: the state after the previewed turns of all wheels (to know whether one more notch can be paid).
  const after = game.config.freeRotation && previews.length ? applyPreviews(game, previews).state : game;
  const canRotate = interactive && game.turn.phase === 'rotate';
  return (mech: Mechanism): { cw: ArrowControl; ccw: ArrowControl } | undefined => {
    const make = (dir: Direction): ArrowControl => {
      const mine = !interactive
        ? null
        : game.config.freeRotation ? previews.find((p) => p.mechanism === mech) : preview?.mechanism === mech ? preview : null;
      const pending = mine && mine.direction === dir ? mine.notches : 0;
      const takesBack = !!mine && mine.direction !== dir; // the opposite arrow removes a previewed notch
      const natural = NATURAL_DIRECTION[mech] === dir;
      const free = game.config.freeRotation;
      const firstFree = natural && mech !== 'future' && game.config.freeNaturalNotches > 0;
      const kind = (free ? COST_KIND_FREE : COST_KIND)[mech][dir];
      // RD-76: an arrow is usable only while one more notch can be paid (red and disabled otherwise).
      const blocked = free && canRotate && !takesBack && !validateRotation(after, mech, dir, 1).ok;
      return {
        costKind: kind,
        natural,
        firstFree,
        pending,
        disabled: !canRotate || blocked || pending >= game.config.maxNotches[mech],
        blocked,
        onClick: () => nudge(mech, dir),
        label: `${MECH_NAME[mech]} ${dir === 'cw' ? 'clockwise' : 'counter-clockwise'}: ${firstFree ? 'first notch free, then ' : ''}1 ${RESOURCE_LABEL[kind]} per notch${pending ? ` (${pending} previewed)` : ''}`,
      };
    };
    return { cw: make('cw'), ccw: make('ccw') };
  };
}
