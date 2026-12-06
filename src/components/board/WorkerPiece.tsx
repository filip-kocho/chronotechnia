import type { Worker } from '../../game/types/game';
import { PROFESSION_ICON, PROFESSION_LABEL } from '../ui/icons';

/**
 * A worker drawn in SVG at (0,0) — position it with a parent transform.
 * Designer request 2026-12-04 ("feel like a real board game"): a painted wooden token seen from above — a cast
 * shadow, the token's edge, a bevelled top with a faint wood grain and the profession engraved into it. When it
 * arrives on a space it drops onto the table and settles.
 */
/** Radius of a worker token on the main board, in board units. */
export const BOARD_TOKEN_SIZE = 15;

/**
 * A worker token outside the main board (return track, card spots, Explorer spot, Lab entrance), drawn at the same
 * on-screen size as on the board: --worker-px, published by MainBoard (designer request 2026-12-06), at least 20 px.
 */
export function LabToken(props: Omit<Parameters<typeof WorkerPiece>[0], 'size'>) {
  // Never smaller than 20 px, so a token on a small board stays easy to click.
  const box = `calc(max(var(--worker-px, 24px), 20px) * ${(34 / (2 * BOARD_TOKEN_SIZE)).toFixed(4)})`;
  return (
    <svg viewBox="-17 -17 34 34" className="shrink-0 overflow-visible" style={{ width: box, height: box }} aria-hidden={!props.onClick}>
      <WorkerPiece {...props} size={BOARD_TOKEN_SIZE} />
    </svg>
  );
}

export function WorkerPiece({
  worker,
  color,
  selected,
  movable,
  onClick,
  size = BOARD_TOKEN_SIZE,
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
  const edge = Math.max(2.5, size * 0.22);
  const s = size;
  return (
    <g
      className={interactive ? 'cursor-pointer' : undefined}
      onClick={interactive ? onClick : undefined}
      tabIndex={interactive ? 0 : -1}
      role={interactive ? 'button' : undefined}
      aria-label={`${PROFESSION_LABEL[worker.profession]} worker${interactive ? ' — select to move' : ''}`}
      onKeyDown={(e) => interactive && (e.key === 'Enter' || e.key === ' ') && onClick?.()}
    >
      <title>{`${PROFESSION_LABEL[worker.profession]} (${worker.id})${movable ? '\nHas legal moves — click to select' : ''}`}</title>
      {highlight && !selected && (
        <circle r={s + 4} fill="#f3d27a" fillOpacity={0.18} stroke="#f3d27a" strokeWidth={2.5} filter="url(#glow)" className="active-blink" />
      )}
      {selected && <circle r={s + 7} fill="none" stroke="#f3d27a" strokeWidth={3} filter="url(#glow)" />}
      {movable && !selected && <circle r={s + 5} fill="none" stroke="#6ff2e0" strokeWidth={2} strokeDasharray="4 4" className="spin-slow" />}
      {/* Cast shadow on the board. */}
      <ellipse className="token-shadow" cx={s * 0.18} cy={edge + s * 0.22} rx={s * 1.02} ry={s * 0.98} fill="#000" opacity={0.5} pointerEvents="none" />
      <g className={selected ? 'token-lifted' : 'token-drop'}>
        {/* The token's edge (its thickness), then its painted top. All of a player's tokens share one colour. */}
        <circle cy={edge} r={s} fill={color} stroke="#0a0d18" strokeWidth={1.5} />
        <circle cy={edge} r={s} fill="#000" opacity={0.42} pointerEvents="none" />
        <circle r={s} fill={color} stroke="#0a0d18" strokeWidth={1.6} />
        {/* Wood grain and a bevel catching the lamp. */}
        <g pointerEvents="none" opacity={0.16} stroke="#000" strokeWidth={0.7} fill="none">
          <path d={`M ${-s * 0.8} ${-s * 0.35} Q 0 ${-s * 0.55} ${s * 0.8} ${-s * 0.3}`} />
          <path d={`M ${-s * 0.9} ${s * 0.1} Q 0 ${-s * 0.1} ${s * 0.9} ${s * 0.15}`} />
          <path d={`M ${-s * 0.75} ${s * 0.55} Q 0 ${s * 0.35} ${s * 0.75} ${s * 0.6}`} />
        </g>
        <path
          d={`M ${-s * 0.78} ${-s * 0.42} A ${s * 0.86} ${s * 0.86} 0 0 1 ${s * 0.5} ${-s * 0.72}`}
          fill="none"
          stroke="#fff"
          strokeOpacity={0.55}
          strokeWidth={1.4}
          strokeLinecap="round"
          pointerEvents="none"
        />
        <circle r={s - 2.2} fill="none" stroke="#000" strokeOpacity={0.18} strokeWidth={1} pointerEvents="none" />
        {/* The profession, engraved: a light lip below the dark cut. */}
        <Icon x={-s * 0.6} y={-s * 0.6 + 0.8} width={s * 1.2} height={s * 1.2} color="#ffffff" strokeOpacity={0.35} strokeWidth={2.6} pointerEvents="none" />
        <Icon x={-s * 0.6} y={-s * 0.6} width={s * 1.2} height={s * 1.2} color="#0a0d18" strokeWidth={2.6} pointerEvents="none" />
      </g>
    </g>
  );
}
