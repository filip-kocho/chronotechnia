import type { ReactNode } from 'react';
import { Puzzle } from 'lucide-react';
import { PILE_KEYS, type DepositSlot } from '../../game/types/resources';
import { annularSector } from '../../game/utils/geometry';
import { RESOURCE_LABEL, ResourceIcon } from '../ui/icons';
import { RotationArrow, type ArrowControl } from './RotationArrow';
import { WheelArtDefs, WheelBezel, WheelHub, WheelTeeth } from './WheelArt';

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
        <WheelArtDefs id={id} accent={accent} />
      </defs>
      <WheelBezel id={id} notches={sectorCount} />

      <g style={{ transform: `rotate(${discDeg}deg)`, transition: TRANSITION }}>
        <WheelTeeth id={id} />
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
                fill={sel ? `url(#${id}-sel)` : i % 2 ? `url(#${id}-sector-b)` : `url(#${id}-sector-a)`}
                stroke={sel ? accent : '#4a5272'}
                strokeWidth={sel ? 2.5 : 1}
                strokeOpacity={sel ? 1 : 0.7}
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

      <WheelHub id={id} />
      {/* The fixed pointer: a cut gem in the wheel's accent, set in brass. */}
      <g filter={`url(#${id}-shadow)`}>
        <path d="M 0 -113 L -13 -140 L 13 -140 Z" fill={`url(#${id}-brass)`} stroke="#2a2010" strokeWidth={1.2} />
        <path d="M 0 -118 L -8.5 -136 L 8.5 -136 Z" fill={accent} stroke="#fff6d6" strokeOpacity={0.5} strokeWidth={0.8} />
      </g>

      {arrows && (
        <>
          <RotationArrow dir="cw" radius={150} control={arrows.cw} />
          <RotationArrow dir="ccw" radius={150} control={arrows.ccw} />
        </>
      )}
    </svg>
  );
}
