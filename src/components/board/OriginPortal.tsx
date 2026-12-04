import { PILE_KEYS } from '../../game/types/resources';
import type { GameState } from '../../game/types/game';
import { RESOURCE_LABEL, ResourceIcon } from '../ui/icons';

/** Central Origin ⊙ with the shared Future Portal deposit pool. */
export function OriginPortal({
  game,
  highlighted,
  originSelected,
  onClick,
}: {
  game: GameState;
  highlighted: boolean;
  originSelected: boolean;
  onClick: () => void;
}) {
  const { settled, fresh } = game.board.portal;
  const rows = PILE_KEYS.filter((k) => settled[k] > 0 || fresh[k] > 0);
  const tip = [
    'Origin ⊙ — Future Portal (shared)',
    ...PILE_KEYS.map((k) => `${RESOURCE_LABEL[k]}: ${settled[k]} collectable${fresh[k] ? `, ${fresh[k]} paid this turn` : ''}`),
    highlighted ? 'Click to return the selected worker through Origin' : '',
  ].join('\n');

  return (
    <g
      onClick={highlighted ? onClick : undefined}
      className={highlighted ? 'cursor-pointer' : undefined}
      tabIndex={highlighted ? 0 : -1}
      role={highlighted ? 'button' : undefined}
      aria-label={highlighted ? 'Return selected worker through Origin' : 'Future Portal'}
      onKeyDown={(e) => highlighted && (e.key === 'Enter' || e.key === ' ') && onClick()}
    >
      <title>{tip}</title>
      <circle r={106} fill="#0a0c18" stroke="url(#brass)" strokeWidth={4} />
      <circle
        r={98}
        fill={highlighted ? '#14373b' : '#4d3f80' /* RD-59: same light purple as the forfeit Future spots */}
        stroke={highlighted ? '#6ff2e0' : originSelected ? '#f3d27a' : '#5a4a8f'}
        strokeWidth={highlighted || originSelected ? 3 : 1.5}
        filter={highlighted || originSelected ? 'url(#glow)' : undefined}
        className={highlighted ? 'legal-pulse' : undefined}
      />
      {/* A slow vortex of light (designer request 2026-12-04). */}
      <circle r={98} fill="url(#portal-swirl)" pointerEvents="none" />
      <circle r={88} fill="none" stroke="#b9a3ff" strokeOpacity={0.35} strokeWidth={1} strokeDasharray="22 10 4 10" className="spin-slow" pointerEvents="none" />
      <circle r={78} fill="none" stroke="#3d3270" strokeDasharray="3 5" className="spin-slow" />
      <circle r={66} fill="none" stroke="#e9cf8a" strokeOpacity={0.3} strokeWidth={0.8} strokeDasharray="12 8" className="spin-rev" pointerEvents="none" />
      <text y={-44} textAnchor="middle" fontSize={34} fill="#e9cf8a" fontFamily="Cinzel, serif">
        ⊙
      </text>
      <text y={-18} textAnchor="middle" fontSize={11} fill="#b7a6ee" letterSpacing={3} fontFamily="Cinzel, serif">
        FUTURE PORTAL
      </text>
      {rows.length === 0 && (
        <text y={14} textAnchor="middle" fontSize={11} fill="#6d6a8a">
          empty
        </text>
      )}
      {rows.map((k, i) => (
        <g key={k} transform={`translate(4 ${8 + i * 19})`}>
          {/* Count, then the Resource / Fracture icon. */}
          <text x={0} textAnchor="end" dominantBaseline="central" fontSize={15} fontWeight={600} fill="#e8e4f8" fontFamily="JetBrains Mono, monospace">
            {settled[k]}
            {fresh[k] > 0 && <tspan fill="#8a84a8">{`+${fresh[k]}`}</tspan>}
          </text>
          <ResourceIcon kind={k} size={16} x={2} y={-8} />
        </g>
      ))}
    </g>
  );
}
