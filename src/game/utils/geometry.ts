/** SVG geometry helpers. Angles are degrees clockwise from 12 o'clock; centre is (0, 0). */

export function polar(r: number, deg: number): { x: number; y: number } {
  const rad = (deg * Math.PI) / 180;
  return { x: r * Math.sin(rad), y: -r * Math.cos(rad) };
}

const f = (n: number) => n.toFixed(2);

/** Closed annular sector from angle a0 to a1 (clockwise) between radii r0 < r1. */
export function annularSector(r0: number, r1: number, a0: number, a1: number): string {
  const large = a1 - a0 > 180 ? 1 : 0;
  const o0 = polar(r1, a0);
  const o1 = polar(r1, a1);
  const i1 = polar(r0, a1);
  const i0 = polar(r0, a0);
  return [
    `M ${f(o0.x)} ${f(o0.y)}`,
    `A ${r1} ${r1} 0 ${large} 1 ${f(o1.x)} ${f(o1.y)}`,
    `L ${f(i1.x)} ${f(i1.y)}`,
    `A ${r0} ${r0} 0 ${large} 0 ${f(i0.x)} ${f(i0.y)}`,
    'Z',
  ].join(' ');
}

/**
 * Open arc for textPath. When `flip` is true the path runs counter-clockwise so text placed on the
 * lower half of a ring reads upright.
 */
export function textArc(r: number, a0: number, a1: number, flip: boolean): string {
  const large = a1 - a0 > 180 ? 1 : 0;
  if (!flip) {
    const s = polar(r, a0);
    const e = polar(r, a1);
    return `M ${f(s.x)} ${f(s.y)} A ${r} ${r} 0 ${large} 1 ${f(e.x)} ${f(e.y)}`;
  }
  const s = polar(r, a1);
  const e = polar(r, a0);
  return `M ${f(s.x)} ${f(s.y)} A ${r} ${r} 0 ${large} 0 ${f(e.x)} ${f(e.y)}`;
}

/** True if an absolute angle sits on the lower half of the circle (text would be upside down). */
export function isLowerHalf(deg: number): boolean {
  const m = ((deg % 360) + 360) % 360;
  return m > 90 && m < 270;
}
