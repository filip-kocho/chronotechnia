import type { Direction } from '../../game/types/board';
import type { PileKey } from '../../game/types/resources';
import { polar } from '../../game/utils/geometry';
import { ResourceIcon } from '../ui/icons';

export interface ArrowControl {
  /** Resource paid per notch in this direction (icon only). */
  costKind: PileKey;
  natural: boolean;
  /** Whether the first notch in this direction is free. */
  firstFree: boolean;
  /** Notches currently previewed in this direction (0 = none). */
  pending: number;
  disabled: boolean;
  /** RD-76: the notch cannot be paid — drawn red. */
  blocked?: boolean;
  onClick: () => void;
  label: string;
}

const f = (n: number) => n.toFixed(1);

/**
 * Curved rotation arrow drawn around a wheel or ring centred at (0,0).
 * Clockwise arrows sit to the right of 12 o'clock, counter-clockwise to the left.
 */
export function RotationArrow({ dir, radius, control }: { dir: Direction; radius: number; control: ArrowControl }) {
  const sign = dir === 'cw' ? 1 : -1;
  const a0 = sign * 24;
  const a1 = sign * 66;
  const s = polar(radius, a0);
  const e = polar(radius, a1);
  const sweep = dir === 'cw' ? 1 : 0;
  const path = `M ${f(s.x)} ${f(s.y)} A ${radius} ${radius} 0 0 ${sweep} ${f(e.x)} ${f(e.y)}`;
  // Arrowhead along the tangent at the end of the arc.
  const rad = (a1 * Math.PI) / 180;
  const t = { x: Math.cos(rad) * sign, y: Math.sin(rad) * sign };
  const n = { x: Math.sin(rad), y: -Math.cos(rad) };
  const tip = { x: e.x + t.x * 11, y: e.y + t.y * 11 };
  const b1 = { x: e.x - t.x * 2 + n.x * 8, y: e.y - t.y * 2 + n.y * 8 };
  const b2 = { x: e.x - t.x * 2 - n.x * 8, y: e.y - t.y * 2 - n.y * 8 };
  const color = control.blocked ? '#c0504f' : control.disabled ? '#4b5163' : control.natural ? '#e9cf8a' : '#b7a6ee';
  const active = control.pending > 0;
  const iconAt = polar(radius + 20, sign * 45);
  const badgeAt = polar(radius, sign * 45);

  return (
    <g
      role="button"
      tabIndex={control.disabled ? -1 : 0}
      aria-label={control.label}
      aria-disabled={control.disabled}
      className={control.disabled ? undefined : 'cursor-pointer rot-arrow'}
      onClick={control.disabled ? undefined : control.onClick}
      onKeyDown={(ev) => {
        if (!control.disabled && (ev.key === 'Enter' || ev.key === ' ')) {
          ev.preventDefault();
          control.onClick();
        }
      }}
    >
      <title>{control.label}</title>
      <path d={path} stroke="transparent" strokeWidth={30} fill="none" />
      {active && <path d={path} stroke={color} strokeWidth={14} strokeOpacity={0.25} fill="none" strokeLinecap="round" />}
      <path d={path} stroke={color} strokeWidth={active ? 5 : 3.5} fill="none" strokeLinecap="round" />
      <path d={`M ${f(tip.x)} ${f(tip.y)} L ${f(b1.x)} ${f(b1.y)} L ${f(b2.x)} ${f(b2.y)} Z`} fill={color} />
      <g transform={`translate(${f(iconAt.x - 8)} ${f(iconAt.y - 8)})`} opacity={control.disabled ? 0.4 : 1}>
        <circle cx={8} cy={8} r={11} fill="#0b0f1c" stroke={color} strokeWidth={1} />
        <ResourceIcon kind={control.costKind} size={16} />
        {control.firstFree && <circle cx={17} cy={-1} r={3.5} fill="#7be3a0" stroke="#0b0f1c" strokeWidth={1}><title>First notch free</title></circle>}
      </g>
      {active && (
        <g transform={`translate(${f(badgeAt.x)} ${f(badgeAt.y)})`} pointerEvents="none">
          <circle r={10} fill={color} stroke="#0b0f1c" strokeWidth={1.5} />
          <text textAnchor="middle" dominantBaseline="central" fontSize={12} fontWeight={700} fill="#0b0f1c" fontFamily="JetBrains Mono, monospace">
            {control.pending}
          </text>
        </g>
      )}
    </g>
  );
}
