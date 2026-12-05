/**
 * Designer request 2026-12-04 (reference picture of the player board): the boards are framed like an engraved
 * brass instrument — clockwork gears in the corners, title cartouches, faint blueprint drawings behind the
 * mechanisms, an hourglass between the wheels and a city skyline with the Origin portal along the bottom edge.
 * Pure SVG / CSS, decorative only (aria-hidden), and still under prefers-reduced-motion.
 */
import { useId, type ReactNode } from 'react';

const BRASS = ['#fff1c4', '#e9cf8a', '#b98f3d', '#6e5420', '#3a2a0e'] as const;

/** A gear outline: `teeth` teeth between radius r (root) and r + h (tip), centred at (0,0). */
function gearPath(r: number, h: number, teeth: number): string {
  const pts: string[] = [];
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const p = (ang: number, rad: number) => `${(Math.cos(ang) * rad).toFixed(2)} ${(Math.sin(ang) * rad).toFixed(2)}`;
    pts.push(p(a - step * 0.32, r), p(a - step * 0.2, r + h), p(a + step * 0.2, r + h), p(a + step * 0.32, r));
  }
  return `M ${pts.join(' L ')} Z`;
}

function BrassDefs({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={`${id}-brass`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor={BRASS[0]} />
        <stop offset="0.3" stopColor={BRASS[1]} />
        <stop offset="0.62" stopColor={BRASS[2]} />
        <stop offset="1" stopColor={BRASS[3]} />
      </linearGradient>
      <radialGradient id={`${id}-hub`} cx="0.35" cy="0.3" r="0.8">
        <stop offset="0" stopColor={BRASS[0]} />
        <stop offset="0.5" stopColor={BRASS[2]} />
        <stop offset="1" stopColor={BRASS[4]} />
      </radialGradient>
      <filter id={`${id}-sh`} x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx="1.5" dy="2.5" stdDeviation="2" floodColor="#000" floodOpacity="0.7" />
      </filter>
    </defs>
  );
}

function Gear({ id, r, teeth, spokes = 5, className }: { id: string; r: number; teeth: number; spokes?: number; className?: string }) {
  const h = Math.max(3, r * 0.16);
  return (
    <g className={className}>
      <path d={gearPath(r, h, teeth)} fill={`url(#${id}-brass)`} stroke={BRASS[4]} strokeWidth={1} />
      <circle r={r * 0.78} fill="none" stroke={BRASS[4]} strokeOpacity={0.6} strokeWidth={1} />
      {/* Cut-outs between the spokes. */}
      {Array.from({ length: spokes }, (_, i) => {
        const a0 = (i / spokes) * Math.PI * 2 + 0.22;
        const a1 = ((i + 1) / spokes) * Math.PI * 2 - 0.22;
        const ri = r * 0.3;
        const ro = r * 0.66;
        const p = (a: number, rr: number) => `${(Math.cos(a) * rr).toFixed(2)} ${(Math.sin(a) * rr).toFixed(2)}`;
        return (
          <path
            key={i}
            d={`M ${p(a0, ri)} L ${p(a0, ro)} A ${ro} ${ro} 0 0 1 ${p(a1, ro)} L ${p(a1, ri)} A ${ri} ${ri} 0 0 0 ${p(a0, ri)} Z`}
            fill="#0a0d18"
            fillOpacity={0.85}
          />
        );
      })}
      <circle r={r * 0.24} fill={`url(#${id}-hub)`} stroke={BRASS[4]} strokeWidth={1} />
      <circle r={r * 0.08} fill="#0a0d18" />
    </g>
  );
}

/** One corner: an engraved brass bracket with scrollwork, two meshing gears and a rivet. Drawn for the top-left. */
function CornerPiece({ size }: { size: number }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" className="overflow-visible">
      <BrassDefs id={id} />
      <g filter={`url(#${id}-sh)`}>
        {/* Bracket along both edges. */}
        <path d="M 4 4 H 116 M 4 4 V 116" stroke={`url(#${id}-brass)`} strokeWidth={5} strokeLinecap="round" fill="none" />
        <path d="M 12 12 H 96 M 12 12 V 96" stroke={BRASS[2]} strokeWidth={1.4} fill="none" />
        {/* Scrollwork curls at the bracket ends. */}
        <path d="M 96 12 c 10 0 14 8 8 13 c -4 3 -9 0 -7 -4" stroke={BRASS[1]} strokeWidth={1.6} fill="none" strokeLinecap="round" />
        <path d="M 12 96 c 0 10 8 14 13 8 c 3 -4 0 -9 -4 -7" stroke={BRASS[1]} strokeWidth={1.6} fill="none" strokeLinecap="round" />
        <path d="M 116 4 l 5 0 l -3 -3 z M 4 116 l 0 5 l -3 -3 z" fill={BRASS[1]} />
        {/* Gears. */}
        <g transform="translate(30 30)">
          <Gear id={id} r={22} teeth={14} className="ornate-gear" />
        </g>
        <g transform="translate(64 20)">
          <Gear id={id} r={10} teeth={9} spokes={4} className="ornate-gear-rev" />
        </g>
        <g transform="translate(20 64)">
          <Gear id={id} r={8} teeth={8} spokes={3} className="ornate-gear-rev" />
        </g>
      </g>
    </svg>
  );
}

/** Four corner pieces, absolutely positioned inside a relative parent. */
export function OrnateCorners({ size = 84 }: { size?: number }) {
  const at = ['left-0 top-0', 'right-0 top-0 -scale-x-100', 'left-0 bottom-0 -scale-y-100', 'right-0 bottom-0 -scale-100'];
  return (
    <>
      {at.map((c) => (
        <div key={c} className={`pointer-events-none absolute z-20 ${c}`} style={{ margin: -6 }} aria-hidden>
          <CornerPiece size={size} />
        </div>
      ))}
    </>
  );
}

/** A title plate: an elongated hexagon in brass with an engraved inner line and diamond finials. */
export function Cartouche({ title, subtitle, className = '', children }: { title: string; subtitle?: string; className?: string; children?: ReactNode }) {
  return (
    <div className={`cartouche relative inline-flex flex-col items-center px-7 py-1 text-center ${className}`}>
      <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden>
        <defs>
          <linearGradient id="cartouche-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1b2443" />
            <stop offset="1" stopColor="#0a0f20" />
          </linearGradient>
          <linearGradient id="cartouche-edge" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#8a6a26" />
            <stop offset="0.25" stopColor="#f3dc9c" />
            <stop offset="0.5" stopColor="#b98f3d" />
            <stop offset="0.75" stopColor="#f3dc9c" />
            <stop offset="1" stopColor="#8a6a26" />
          </linearGradient>
        </defs>
        <path d="M 9 0 H 191 L 200 20 L 191 40 H 9 L 0 20 Z" fill="url(#cartouche-fill)" stroke="url(#cartouche-edge)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
        <path d="M 12 3.5 H 188 L 195 20 L 188 36.5 H 12 L 5 20 Z" fill="none" stroke="#d9b866" strokeOpacity={0.45} strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="relative whitespace-nowrap font-display text-[13px] font-bold uppercase tracking-[0.22em] text-brass-100 [text-shadow:0_1px_0_#000]">{title}</span>
      {subtitle && <span className="relative -mt-0.5 font-display text-[10px] italic tracking-wider text-brass-100/70">{subtitle}</span>}
      {children}
    </div>
  );
}

/** Faint engineering drawings behind a board: construction circles, rulers, an hourglass and an armillary sphere. */
export function Blueprint({ variant = 'lab' }: { variant?: 'lab' | 'board' }) {
  const ink = '#9cc0ff';
  if (variant === 'board') {
    return (
      <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden>
        <g stroke={ink} fill="none" strokeOpacity={0.12} strokeWidth={1}>
          <circle cx={500} cy={500} r={498} strokeDasharray="2 6" />
          <path d="M 0 0 L 1000 1000 M 1000 0 L 0 1000" strokeDasharray="10 8" />
          <path d="M 500 0 V 1000 M 0 500 H 1000" strokeDasharray="4 10" />
          {/* Corner compass roses and rulers. */}
          {[
            [70, 70],
            [930, 70],
            [70, 930],
            [930, 930],
          ].map(([x, y]) => (
            <g key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
              <circle r={40} />
              <circle r={26} strokeDasharray="3 3" />
              <path d="M -50 0 H 50 M 0 -50 V 50 M -30 -30 L 30 30 M 30 -30 L -30 30" />
            </g>
          ))}
        </g>
        <g stroke={ink} strokeOpacity={0.14}>
          {Array.from({ length: 41 }, (_, i) => (
            <path key={i} d={`M ${i * 25} 0 v ${i % 4 === 0 ? 12 : 6} M ${i * 25} 1000 v ${i % 4 === 0 ? -12 : -6}`} />
          ))}
        </g>
      </svg>
    );
  }
  return (
    <svg className="pointer-events-none absolute inset-x-0 top-0 h-[760px] w-full" viewBox="0 0 600 760" preserveAspectRatio="xMidYMin slice" aria-hidden>
      <g stroke={ink} fill="none" strokeOpacity={0.1} strokeWidth={1}>
        {/* Construction circles behind both wheels. */}
        {[150, 450].map((cx) => (
          <g key={cx}>
            <circle cx={cx} cy={250} r={168} strokeDasharray="3 5" />
            <circle cx={cx} cy={250} r={186} />
            <path d={`M ${cx - 200} 250 H ${cx + 200} M ${cx} 50 V 450`} strokeDasharray="8 6" />
          </g>
        ))}
        <circle cx={300} cy={250} r={250} strokeDasharray="1 7" />
        <path d="M 0 90 L 600 410 M 600 90 L 0 410" strokeDasharray="12 8" />
        {/* Hourglass sketch, left edge. */}
        <g transform="translate(26 300)">
          <path d="M -18 -60 H 18 M -18 60 H 18 M -14 -58 C -14 -20 12 -12 0 0 C -12 12 14 20 14 58 M 14 -58 C 14 -20 -12 -12 0 0 C 12 12 -14 20 -14 58" />
          <path d="M -20 -66 V 66 M 20 -66 V 66" strokeDasharray="2 3" />
        </g>
        {/* Armillary sphere sketch, right edge. */}
        <g transform="translate(578 300)">
          <circle r={44} />
          <ellipse rx={44} ry={14} />
          <ellipse rx={14} ry={44} />
          <ellipse rx={44} ry={14} transform="rotate(30)" />
          <path d="M 0 -60 V 60 M -10 60 H 10" />
        </g>
        {/* Rulers along the sides. */}
        <g strokeOpacity={0.9}>
          {Array.from({ length: 31 }, (_, i) => (
            <path key={i} d={`M 6 ${40 + i * 22} h ${i % 5 === 0 ? 12 : 6} M 594 ${40 + i * 22} h ${i % 5 === 0 ? -12 : -6}`} />
          ))}
        </g>
      </g>
      {/* A few handwritten-looking dimension marks. */}
      <g fill={ink} fillOpacity={0.14} fontFamily="Cinzel, serif" fontSize={9} letterSpacing={1}>
        <text x={40} y={520}>
          Fig. I
        </text>
        <text x={560} y={520} textAnchor="end">
          Fig. II
        </text>
      </g>
    </svg>
  );
}

/** The ornamental hourglass between the wheels, its sand caught in a violet swirl. */
export function Hourglass({ className = '' }: { className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="-36 -66 72 132" className={className} aria-hidden>
      <BrassDefs id={id} />
      <defs>
        <linearGradient id={`${id}-glass`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#c9d6ff" stopOpacity={0.05} />
          <stop offset="0.35" stopColor="#c9d6ff" stopOpacity={0.28} />
          <stop offset="1" stopColor="#c9d6ff" stopOpacity={0.05} />
        </linearGradient>
        <radialGradient id={`${id}-sand`} cx="0.5" cy="0.6" r="0.6">
          <stop offset="0" stopColor="#f3d6ff" />
          <stop offset="0.5" stopColor="#a77bff" />
          <stop offset="1" stopColor="#5b2fb0" />
        </radialGradient>
      </defs>
      <ellipse cx={0} cy={0} rx={30} ry={52} fill="#8f72d6" opacity={0.12} />
      {/* Glass bulbs. */}
      <path d="M -20 -50 C -20 -16 -3 -10 -3 0 C -3 10 -20 16 -20 50 H 20 C 20 16 3 10 3 0 C 3 -10 20 -16 20 -50 Z" fill={`url(#${id}-glass)`} stroke="#c9d6ff" strokeOpacity={0.45} strokeWidth={1} />
      {/* Sand: the upper heap, the falling thread, the lower heap. */}
      <path d="M -14 -26 C -8 -14 -3 -8 0 -4 C 3 -8 8 -14 14 -26 Q 0 -22 -14 -26 Z" fill={`url(#${id}-sand)`} opacity={0.9} />
      <path d="M 0 -4 V 40" stroke="#d9c4ff" strokeWidth={1.2} strokeDasharray="2 3" className="hourglass-fall" />
      <path d="M -18 48 C -12 34 -4 30 0 30 C 4 30 12 34 18 48 Z" fill={`url(#${id}-sand)`} />
      {/* The violet swirl around the glass. */}
      <path
        d="M -30 18 C -40 0 -10 -12 16 -6 C 40 0 30 22 4 20 C -14 18 -18 6 -2 2"
        fill="none"
        stroke="#b48cff"
        strokeWidth={2.4}
        strokeLinecap="round"
        opacity={0.85}
        className="hourglass-swirl"
      />
      {/* Brass caps and posts. */}
      <g filter={`url(#${id}-sh)`}>
        <rect x={-30} y={-60} width={60} height={9} rx={2} fill={`url(#${id}-brass)`} stroke={BRASS[4]} />
        <rect x={-30} y={51} width={60} height={9} rx={2} fill={`url(#${id}-brass)`} stroke={BRASS[4]} />
        {[-25, 25].map((x) => (
          <g key={x}>
            <rect x={x - 2.2} y={-51} width={4.4} height={102} rx={2} fill={`url(#${id}-brass)`} stroke={BRASS[4]} strokeWidth={0.6} />
            <circle cx={x} cy={0} r={3.4} fill={`url(#${id}-hub)`} />
          </g>
        ))}
        <ellipse cx={0} cy={-63} rx={14} ry={3} fill={`url(#${id}-brass)`} />
        <ellipse cx={0} cy={63} rx={14} ry={3} fill={`url(#${id}-brass)`} />
      </g>
    </svg>
  );
}

/** Deterministic pseudo-random numbers (a skyline that is the same on every render). */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** A city of the ages along the bottom edge — domes, spires, a clock tower — with the Origin portal glowing at its heart. */
export function Skyline({ className = '', seed = 7 }: { className?: string; seed?: number }) {
  const id = useId().replace(/:/g, '');
  const r = rng(seed);
  const W = 600;
  const H = 110;
  const base = 100;
  // Buildings: [x, width, height, roof] — skipping the portal in the middle.
  const blds: { x: number; w: number; h: number; roof: number }[] = [];
  for (let x = 0; x < W; ) {
    const w = 8 + r() * 18;
    if (x + w > 268 && x < 332) {
      x = 332;
      continue;
    }
    const far = Math.abs(x + w / 2 - 300) / 300;
    blds.push({ x, w, h: 26 + r() * 48 * (1.15 - far * 0.45), roof: Math.floor(r() * 5) });
    x += w - 1;
  }
  const windows: [number, number][] = [];
  for (const b of blds) for (let i = 0; i < 2; i++) if (r() < 0.5) windows.push([b.x + 3 + r() * (b.w - 6), base - 6 - r() * (b.h - 12)]);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" className={className} aria-hidden>
      <defs>
        <radialGradient id={`${id}-glow`} cx="0.5" cy="0.95" r="0.6">
          <stop offset="0" stopColor="#b48cff" stopOpacity={0.55} />
          <stop offset="0.45" stopColor="#6d4bc4" stopOpacity={0.2} />
          <stop offset="1" stopColor="#6d4bc4" stopOpacity={0} />
        </radialGradient>
        <linearGradient id={`${id}-city`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1c1838" />
          <stop offset="1" stopColor="#07070f" />
        </linearGradient>
        <radialGradient id={`${id}-portal`} cx="0.5" cy="0.7" r="0.6">
          <stop offset="0" stopColor="#fff1ff" />
          <stop offset="0.3" stopColor="#d1a8ff" />
          <stop offset="1" stopColor="#5b2fb0" stopOpacity={0.2} />
        </radialGradient>
      </defs>
      <rect width={W} height={H} fill={`url(#${id}-glow)`} />
      {/* Far mountains in the haze. */}
      <path d={`M 0 ${base} L 0 70 L 40 52 L 80 66 L 130 40 L 170 60 L 220 46 L 260 64 L 300 50 L 345 62 L 390 38 L 440 58 L 480 44 L 530 62 L 570 48 L 600 58 L 600 ${base} Z`} fill="#3b2f6e" opacity={0.45} />
      {/* Buildings. */}
      <g fill={`url(#${id}-city)`}>
        {blds.map((b, i) => {
          const top = base - b.h;
          const cx = b.x + b.w / 2;
          return (
            <g key={i}>
              <rect x={b.x} y={top} width={b.w} height={b.h} />
              {b.roof === 0 && <path d={`M ${b.x} ${top} Q ${cx} ${top - b.w * 0.75} ${b.x + b.w} ${top} Z`} />}
              {b.roof === 1 && <path d={`M ${b.x + 1} ${top} L ${cx} ${top - b.w * 1.1} L ${b.x + b.w - 1} ${top} Z`} />}
              {b.roof === 2 && <path d={`M ${cx - 1} ${top} V ${top - 14} H ${cx + 1} V ${top} Z M ${cx} ${top - 14} l -2 4 h 4 z`} />}
              {b.roof === 3 && (
                <g>
                  <rect x={cx - b.w * 0.3} y={top - 8} width={b.w * 0.6} height={8} />
                  <circle cx={cx} cy={top - 4} r={Math.min(4, b.w * 0.22)} fill="#e9cf8a" opacity={0.55} />
                </g>
              )}
            </g>
          );
        })}
      </g>
      {windows.map(([x, y], i) => (
        <rect key={i} x={x} y={y} width={1.6} height={2.2} fill="#f3d27a" opacity={0.55} />
      ))}
      {/* A great gear in the city. */}
      <g transform="translate(470 70)" opacity={0.8}>
        <path d={gearPath(13, 3, 12)} fill="#151229" stroke="#e9cf8a" strokeOpacity={0.35} />
        <circle r={4} fill="#07070f" />
      </g>
      {/* The Origin portal: an arch of brass rings around violet light. */}
      <g transform={`translate(300 ${base}) scale(0.62)`}>
        <path d="M -40 0 V -38 A 40 40 0 0 1 40 -38 V 0 Z" fill={`url(#${id}-portal)`} opacity={0.9} />
        {[46, 52, 58].map((rr, i) => (
          <path
            key={rr}
            d={`M ${-rr} 0 V -38 A ${rr} ${rr} 0 0 1 ${rr} -38 V 0`}
            fill="none"
            stroke="#e9cf8a"
            strokeOpacity={0.75 - i * 0.2}
            strokeWidth={i === 0 ? 2.2 : 1.2}
          />
        ))}
        <path d="M -62 0 H 62" stroke="#e9cf8a" strokeOpacity={0.6} />
        {/* Steps. */}
        <path d="M -34 0 h 68 M -28 -4 h 56" stroke="#f3dcff" strokeOpacity={0.5} />
      </g>
      <rect y={base} width={W} height={H - base} fill="#07070f" />
    </svg>
  );
}

/** A thin engraved rule with a diamond, for headers. */
export function OrnateRule({ className = '' }: { className?: string }) {
  return (
    <span className={`ornate-rule ${className}`} aria-hidden>
      <span />◆<span />
    </span>
  );
}
