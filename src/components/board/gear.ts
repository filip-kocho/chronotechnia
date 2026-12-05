/**
 * Designer request 2026-12-05: the rings and wheels should read as gears. A toothed annulus: `teeth` trapezoid
 * teeth standing from `root` out to `tip`, with a hole of radius `hole` so whatever lies inside stays visible.
 * Angles follow the board's convention (degrees clockwise from the top, see geometry.polar). Use fillRule evenodd.
 */
export function gearPath(root: number, tip: number, teeth: number, hole: number): string {
  const pt = (r: number, deg: number) => {
    const a = (deg * Math.PI) / 180;
    return `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`;
  };
  const pitch = 360 / teeth;
  const base = pitch * 0.3; // half-width of a tooth at its root
  const top = pitch * 0.18; // half-width at its tip (flanks lean in)
  let d = '';
  for (let i = 0; i < teeth; i++) {
    const c = i * pitch;
    d += `${i ? 'L' : 'M'} ${pt(root, c - pitch / 2)} L ${pt(root, c - base)} L ${pt(tip, c - top)} L ${pt(tip, c + top)} L ${pt(root, c + base)} `;
  }
  d += 'Z';
  // The hole, drawn as a full circle (two arcs).
  d += ` M ${pt(hole, 0)} A ${hole} ${hole} 0 1 0 ${pt(hole, 180)} A ${hole} ${hole} 0 1 0 ${pt(hole, 0)} Z`;
  return d;
}
