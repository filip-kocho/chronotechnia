import { SEGMENTS, SPACES } from '../../game/data/board';
import { GATE_IDS, RING_STEP_DEG } from '../../game/types/board';
import { annularSector, polar } from '../../game/utils/geometry';
import { TYPE_ICON } from '../cards/cardIcons';
import { GATE_GLYPH } from '../ui/icons';
import { RotationArrow, type ArrowControl } from './RotationArrow';

const TRANSITION = 'transform 900ms cubic-bezier(0.45, 0.05, 0.2, 1)';

/** Miniature of the main-board Future ring with its rotation arrows. Rotating it never has a free notch. */
export function FutureDial({ futureSteps, arrows }: { futureSteps: number; arrows?: { cw: ArrowControl; ccw: ArrowControl } }) {
  const deg = futureSteps * RING_STEP_DEG;
  const future = SEGMENTS.filter((s) => s.timeline === 'future');
  // One sign per Project discipline (an action may hold several spaces), centred on its spaces.
  const disciplines = [...new Set(SPACES.filter((s) => s.timeline === 'future').map((s) => s.discipline!))].map((d) => {
    const own = SPACES.filter((s) => s.timeline === 'future' && s.discipline === d);
    return { d, angle: own.reduce((sum, s) => sum + s.baseAngle, 0) / own.length };
  });
  return (
    <svg viewBox="-182 -192 364 332" className="h-full w-full" role="group" aria-label="Future ring">
      <circle r={126} fill="#0b0f1c" stroke="#5a4a8f" strokeWidth={3} />
      {/* Fixed gate marks */}
      {GATE_IDS.map((g, i) => {
        const p = polar(113, i * RING_STEP_DEG);
        return (
          <text key={g} x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central" fontSize={14} fill="#d9b866" fontFamily="Cinzel, serif">
            {GATE_GLYPH[g]}
          </text>
        );
      })}
      <g style={{ transform: `rotate(${deg}deg)`, transition: TRANSITION }}>
        {future.map((seg, i) => (
          <path
            key={seg.id}
            d={annularSector(36, 98, seg.startDeg + 1, seg.startDeg + seg.widthDeg - 1)}
            fill={i % 2 ? '#251c3c' : '#2b2145'}
            stroke="#8f72d6"
            strokeWidth={1.5}
          />
        ))}
        {disciplines.map(({ d, angle }) => {
          const Icon = TYPE_ICON[d]!;
          const p = polar(68, angle);
          return (
            <g key={d} style={{ transform: `translate(${p.x}px, ${p.y}px) rotate(${angle}deg)`, transition: TRANSITION }}>
              <Icon x={-11} y={-11} width={22} height={22} color="#cdbcff" strokeWidth={2} />
            </g>
          );
        })}
      </g>
      <circle r={32} fill="#120f26" stroke="#b08d3c" strokeWidth={2} />
      <text textAnchor="middle" dominantBaseline="central" fontSize={22} fill="#e9cf8a">
        ⊙
      </text>
      {arrows && (
        <>
          <RotationArrow dir="cw" radius={150} control={arrows.cw} />
          <RotationArrow dir="ccw" radius={150} control={arrows.ccw} />
        </>
      )}
    </svg>
  );
}
