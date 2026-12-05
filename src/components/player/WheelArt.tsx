/**
 * Designer request 2026-12-04 (artistic pleasure on the player board): the wheels as instruments — a knurled
 * brass bezel, glassy lit sectors, a glowing selected sector and a jewelled brass hub. Shared by the Gate and
 * Profession wheels and the Future dial. Every id is prefixed so several wheels can sit on one page.
 */
import { polar } from '../../game/utils/geometry';
import { gearPath } from '../board/gear';

export function WheelArtDefs({ id, accent }: { id: string; accent: string }) {
  return (
    <>
      <linearGradient id={`${id}-brass`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#f6e2a4" />
        <stop offset="45%" stopColor="#a8843a" />
        <stop offset="100%" stopColor="#5a4214" />
      </linearGradient>
      <radialGradient id={`${id}-sector-a`} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={118}>
        <stop offset="20%" stopColor="#070a14" />
        <stop offset="70%" stopColor="#151c31" />
        <stop offset="94%" stopColor="#1f2844" />
        <stop offset="100%" stopColor="#0a0d18" />
      </radialGradient>
      <radialGradient id={`${id}-sector-b`} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={118}>
        <stop offset="20%" stopColor="#06090f" />
        <stop offset="70%" stopColor="#111829" />
        <stop offset="94%" stopColor="#1a223b" />
        <stop offset="100%" stopColor="#080b14" />
      </radialGradient>
      <radialGradient id={`${id}-sel`} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={118}>
        <stop offset="20%" stopColor="#0b0a06" />
        <stop offset="65%" stopColor={accent} stopOpacity={0.28} />
        <stop offset="95%" stopColor={accent} stopOpacity={0.5} />
        <stop offset="100%" stopColor="#0b0a06" />
      </radialGradient>
      <radialGradient id={`${id}-hubart`} cx="0.38" cy="0.32" r="0.75">
        <stop offset="0%" stopColor="#fff6d6" />
        <stop offset="40%" stopColor="#d8b45e" />
        <stop offset="100%" stopColor="#5f4716" />
      </radialGradient>
      <radialGradient id={`${id}-gem`} cx="0.35" cy="0.3" r="0.8">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="30%" stopColor={accent} />
        <stop offset="100%" stopColor="#0b0f1c" />
      </radialGradient>
      <filter id={`${id}-shadow`} x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#000" floodOpacity="0.7" />
      </filter>
    </>
  );
}

/** Designer request 2026-12-05: the wheel is a gear — brass teeth around the bezel, turning with the disc. */
export function WheelTeeth({ id, teeth = 40 }: { id: string; teeth?: number }) {
  return (
    <path
      d={gearPath(130, 139, teeth, 129.5)}
      fill={`url(#${id}-brass)`}
      fillRule="evenodd"
      stroke="#2a1f08"
      strokeWidth={0.9}
      pointerEvents="none"
    />
  );
}

/** Knurled brass bezel around the disc, with notch marks. */
export function WheelBezel({ id, notches, stroke }: { id: string; notches: number; stroke?: string }) {
  return (
    <g pointerEvents="none">
      <circle r={128} fill="#06080f" filter={`url(#${id}-shadow)`} />
      <circle r={127} fill="none" stroke={`url(#${id}-brass)`} strokeWidth={7} />
      {Array.from({ length: 90 }, (_, i) => {
        const a = i * 4;
        const p0 = polar(124.5, a);
        const p1 = polar(129.5, a);
        return <line key={i} x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="#3a2a0c" strokeWidth={0.9} opacity={0.65} />;
      })}
      <circle r={123} fill="none" stroke={stroke ?? '#000'} strokeOpacity={0.8} strokeWidth={1.2} />
      <circle r={131} fill="none" stroke="#fff1c4" strokeOpacity={0.25} strokeWidth={0.8} />
      {Array.from({ length: notches }, (_, i) => {
        const a = (i * 360) / notches + 180 / notches;
        const p = polar(127, a);
        return <circle key={i} cx={p.x} cy={p.y} r={2.4} fill="#2a1f08" stroke="#f6e2a4" strokeOpacity={0.5} strokeWidth={0.6} />;
      })}
    </g>
  );
}

/** Jewelled brass hub: a turned boss with four screws and a gem in the accent colour. */
export function WheelHub({ id, r = 24 }: { id: string; r?: number }) {
  return (
    <g pointerEvents="none">
      <circle r={r + 3} fill="#120d04" />
      <circle r={r} fill={`url(#${id}-hubart)`} stroke="#3e3014" strokeWidth={1.5} />
      <circle r={r * 0.72} fill="none" stroke="#3e3014" strokeOpacity={0.5} strokeWidth={0.8} />
      {[45, 135, 225, 315].map((a) => {
        const p = polar(r * 0.84, a);
        return (
          <g key={a} transform={`translate(${p.x} ${p.y})`}>
            <circle r={2.1} fill="#7a5f22" stroke="#2a1f08" strokeWidth={0.6} />
            <line x1={-1.4} y1={0} x2={1.4} y2={0} stroke="#2a1f08" strokeWidth={0.7} transform={`rotate(${a})`} />
          </g>
        );
      })}
      <circle r={r * 0.42} fill={`url(#${id}-gem)`} stroke="#2a1f08" strokeWidth={1} />
      <circle cx={-r * 0.14} cy={-r * 0.16} r={r * 0.1} fill="#fff" opacity={0.75} />
    </g>
  );
}
