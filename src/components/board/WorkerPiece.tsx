import type { Worker } from '../../game/types/game';
import { PROFESSION_ICON, PROFESSION_LABEL } from '../ui/icons';

/** A worker meeple drawn in SVG at (0,0) — position it with a parent transform. */
export function WorkerPiece({
  worker,
  color,
  selected,
  movable,
  onClick,
  size = 15,
  highlight = false,
}: {
  worker: Worker;
  color: string;
  selected: boolean;
  movable: boolean;
  onClick?: () => void;
  size?: number;
  /** Profession currently selected on the Profession wheel: gold halo, like the selected Gate. */
  highlight?: boolean;
}) {
  const Icon = PROFESSION_ICON[worker.profession];
  const interactive = movable && !!onClick;
  return (
    <g
      className={`worker-pop ${interactive ? 'cursor-pointer' : ''}`}
      onClick={interactive ? onClick : undefined}
      tabIndex={interactive ? 0 : -1}
      role={interactive ? 'button' : undefined}
      aria-label={`${PROFESSION_LABEL[worker.profession]} worker${interactive ? ' — select to move' : ''}`}
      onKeyDown={(e) => interactive && (e.key === 'Enter' || e.key === ' ') && onClick?.()}
    >
      <title>{`${PROFESSION_LABEL[worker.profession]} (${worker.id})${movable ? '\nHas legal moves — click to select' : ''}`}</title>
      {highlight && !selected && (
        <circle r={size + 4} fill="#f3d27a" fillOpacity={0.18} stroke="#f3d27a" strokeWidth={2.5} filter="url(#glow)" className="active-blink" />
      )}
      {selected && <circle r={size + 7} fill="none" stroke="#f3d27a" strokeWidth={3} filter="url(#glow)" />}
      {movable && !selected && (
        <circle r={size + 5} fill="none" stroke="#6ff2e0" strokeWidth={2} strokeDasharray="4 4" className="spin-slow" />
      )}
      {/* Designer ruling: all of a player's tokens share one solid colour; the icon shows the profession. */}
      <circle r={size} fill={color} stroke="#0a0d18" strokeWidth={2.5} />
      <circle r={size - 2.5} fill="none" stroke="#ffffff" strokeOpacity={0.35} strokeWidth={1} />
      <Icon x={-size * 0.6} y={-size * 0.6} width={size * 1.2} height={size * 1.2} color="#0a0d18" strokeWidth={2.6} pointerEvents="none" />
    </g>
  );
}
