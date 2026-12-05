import { SPACES } from '../../game/data/board';
import type { SegmentDef } from '../../game/types/board';
import { SECTOR_FIGURE } from './sectorFigures';

/**
 * Designer requests 2026-12-05: a discreet fine-art figurine on each action sector, calling up its action — a
 * pick and spade at the Excavation, a retort at the Research Institute, a clockwork beetle in the Future… One per
 * sector, engraved in the ring's own ink, set in the widest gap between the worker spots. It turns with the ring and
 * never covers a spot, a label or a basin.
 */
const SPOT_R = 23; // a spot's radius, including its legal-move halo

export function SectorArt({ seg, r, r0, labelR, color }: { seg: SegmentDef; r: number; r0: number; labelR: number; color: string }) {
  const Figure = SECTOR_FIGURE[seg.id];
  if (!Figure) return null;
  const angles = seg.spaceIds.map((id) => SPACES.find((s) => s.id === id)!.baseAngle);
  // The spots' part of the sector ends where a basin begins (RD-73).
  const end = seg.basin ? seg.basin.startDeg : seg.startDeg + seg.widthDeg;
  const radial = 2 * Math.min(r - r0 - 3, labelR - 13 - r);
  const toRad = Math.PI / 180;
  const bounds = [seg.startDeg, ...angles, end];
  let best = { a: 0, size: 0 };
  for (let i = 0; i < bounds.length - 1; i++) {
    const first = i === 0;
    const last = i === bounds.length - 2;
    // Free arc: clear of the spots (their radius) and of the dividers (a small margin).
    const left = bounds[i]! + (first ? 6 : SPOT_R + 4) / (r * toRad);
    const right = bounds[i + 1]! - (last ? 6 : SPOT_R + 4) / (r * toRad);
    const size = Math.min((right - left) * toRad * r, radial, 74);
    if (size > best.size) best = { a: (left + right) / 2, size };
  }
  // Crowded spots (Lost Outpost): the basin carries the figure instead (see BasinFigure).
  if (figureInBasin(seg)) return null;
  if (best.size < 18) return null;
  const s = best.size / 100;
  return (
    <g pointerEvents="none" aria-hidden opacity={0.3} style={{ color }}>
      {/* Bottom of the figure toward the board centre, like the spots. */}
      <g transform={`rotate(${best.a}) translate(0 ${-r}) scale(${s}) translate(-50 -50)`}>
        <Figure />
      </g>
    </g>
  );
}

/** Sectors whose spots leave no room: their figure is engraved on the basin floor, under its contents. */
export const figureInBasin = (seg: { id: string }) => seg.id === 'P5';

/** The figure on a basin floor, centred at angle `a` and radius `r`. */
export function BasinFigure({ id, a, r, size, color }: { id: string; a: number; r: number; size: number; color: string }) {
  const Figure = SECTOR_FIGURE[id];
  if (!Figure) return null;
  return (
    <g pointerEvents="none" aria-hidden opacity={0.32} style={{ color }}>
      <g transform={`rotate(${a}) translate(0 ${-r}) scale(${size / 100}) translate(-50 -50)`}>
        <Figure />
      </g>
    </g>
  );
}
