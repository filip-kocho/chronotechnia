import type { ReactNode } from 'react';
import { Puzzle } from 'lucide-react';
import { PILE_KEYS, type DepositSlot } from '../../game/types/resources';
import { annularSector, polar } from '../../game/utils/geometry';
import { RESOURCE_LABEL, ResourceIcon } from '../ui/icons';
import { RotationArrow, type ArrowControl } from './RotationArrow';

const TRANSITION = 'transform 900ms cubic-bezier(0.45, 0.05, 0.2, 1)';

/**
 * A personal mechanical wheel with a fixed pointer at 12 o'clock and optional rotation arrows.
 * Sectors are numbered clockwise from the top at rotation 0; the disc turns by rotation × notchDeg.
 */
export function Wheel({
  title,
  sectorCount,
  rotation,
  selectedSector,
  sectors,
  renderTile,
  tileLabel,
  accent,
  id,
  arrows,
  enhancements,
}: {
  title: string;
  sectorCount: number;
  rotation: number;
  selectedSector: number;
  sectors: DepositSlot[];
  renderTile: (index: number) => ReactNode;
  tileLabel: (index: number) => string;
  accent: string;
  id: string;
  arrows?: { cw: ArrowControl; ccw: ArrowControl };
  /** Installed Wheel Enhancement per sector: [id, description] or null. */
  enhancements?: ([string, string] | null)[];
}) {
  const notch = 360 / sectorCount;
  const discDeg = rotation * notch;
  return (
    <svg viewBox="-182 -192 364 332" className="h-full w-full" role="group" aria-label={title}>
      <defs>
        <radialGradient id={`${id}-hub`} r="0.5">
          <stop offset="0%" stopColor="#f0d897" />
          <stop offset="100%" stopColor="#7d6127" />
        </radialGradient>
      </defs>
      <circle r={126} fill="#0b0f1c" stroke="#7a6332" strokeWidth={3} />
      {Array.from({ length: sectorCount }, (_, i) => {
        const a = i * notch + notch / 2;
        const p0 = polar(120, a);
        const p1 = polar(126, a);
        return <line key={i} x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="#7a6332" strokeWidth={2} />;
      })}

      <g style={{ transform: `rotate(${discDeg}deg)`, transition: TRANSITION }}>
        {sectors.map((slot, i) => {
          const a = i * notch;
          const sel = i === selectedSector;
          // Designer 2026-12-02: tiles, icons and deposits face the wheel centre (bottom toward the hub), turning with
          // their sector — the same orientation as an Enhancement tile card. An installed tile is laid out like its card:
          // symbols near the rim, the reward in the middle of the sector (deposits then sit nearer the hub).
          const enh = !!enhancements?.[i];
          const upright = { transform: `rotate(${a}deg) translate(0px, ${enh ? -84 : -92}px)`, transition: TRANSITION };
          const depUpright = { transform: `rotate(${a}deg) translate(0px, ${enh ? -40 : -58}px)`, transition: TRANSITION };
          const keys = PILE_KEYS.filter((k) => slot.settled[k] > 0 || slot.fresh[k] > 0);
          const tip = [
            `${tileLabel(i)}${sel ? ' (selected)' : ''}`,
            ...keys.map((k) => `${RESOURCE_LABEL[k]}: ${slot.settled[k]} collectable${slot.fresh[k] ? `, +${slot.fresh[k]} paid this turn` : ''}`),
          ].join('\n');
          return (
            <g key={i}>
              <path
                d={annularSector(26, 116, a - notch / 2 + 0.8, a + notch / 2 - 0.8)}
                fill={sel ? '#2a2611' : i % 2 ? '#141a2b' : '#111626'}
                stroke={sel ? accent : '#3b4258'}
                strokeWidth={sel ? 2.5 : 1}
              >
                <title>{tip}</title>
              </path>
              {/* An installed Enhancement tile: the sector takes the tile's frame, as on its card (RD-62). */}
              {enhancements?.[i] && (
                <path
                  d={annularSector(30, 112, a - notch / 2 + 3, a + notch / 2 - 3)}
                  fill="#1a2238"
                  fillOpacity={0.55}
                  stroke={accent}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  pointerEvents="none"
                />
              )}
              <g style={upright} pointerEvents="none">
                {renderTile(i)}
              </g>
              {enhancements?.[i] && (
                <g style={{ transform: `rotate(${a + notch / 2 - 9}deg) translate(0px, -104px) rotate(${-(notch / 2 - 9)}deg)`, transition: TRANSITION }}>
                  <title>{`Enhancement: ${enhancements[i]![0]} — ${enhancements[i]![1]}`}</title>
                  <circle r={9} fill="#0b0f1c" stroke="#8fb3a8" strokeWidth={1.5} />
                  <Puzzle x={-6} y={-6} width={12} height={12} color="#8fb3a8" />
                </g>
              )}
              <g style={depUpright} pointerEvents="none">
                {keys.map((k, j) => {
                  // One resource under another, centred on the sector.
                  return (
                    <g key={k} transform={`translate(4 ${(j - (keys.length - 1) / 2) * 13.5})`}>
                      {/* Count, then the Resource / Fracture icon (paid notches, pass Fractures). */}
                      <text x={0} textAnchor="end" dominantBaseline="central" fontSize={12.5} fontWeight={700} fill="#e5e8f2" fontFamily="JetBrains Mono, monospace">
                        {slot.settled[k]}
                        {slot.fresh[k] > 0 && <tspan fill="#9aa3bb">+{slot.fresh[k]}</tspan>}
                      </text>
                      <ResourceIcon kind={k} size={13} x={1.5} y={-6.5} />
                    </g>
                  );
                })}
              </g>
            </g>
          );
        })}
      </g>

      <circle r={24} fill={`url(#${id}-hub)`} stroke="#3e3014" strokeWidth={2} />
      <circle r={7} fill="#2a2010" />
      <path d="M 0 -116 L -11 -138 L 11 -138 Z" fill={accent} stroke="#2a2010" strokeWidth={1.5} />

      {arrows && (
        <>
          <RotationArrow dir="cw" radius={150} control={arrows.cw} />
          <RotationArrow dir="ccw" radius={150} control={arrows.ccw} />
        </>
      )}
    </svg>
  );
}
