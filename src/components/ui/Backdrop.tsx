import { memo } from 'react';

/**
 * Designer request 2026-12-04 ("artistic touch"): a quiet living backdrop behind every screen — a night sky of
 * stars that twinkle, two nebula glows, and the faint brass clockwork of the time machine turning far away.
 * Purely decorative (aria-hidden, no pointer events); stars are placed deterministically so it never jumps.
 */
function rand(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const STARS = (() => {
  const r = rand(7);
  return Array.from({ length: 140 }, (_, i) => ({
    x: r() * 1600,
    y: r() * 1000,
    size: r() < 0.9 ? 0.6 + r() * 0.8 : 1.4 + r() * 0.9,
    delay: (r() * 6).toFixed(2),
    dur: (3 + r() * 5).toFixed(2),
    gold: i % 7 === 0,
  }));
})();

/** A gear outline: `teeth` rectangular teeth around a ring. */
function gearPath(r: number, teeth: number, depth: number) {
  const pts: string[] = [];
  for (let i = 0; i < teeth * 4; i++) {
    const a = (i / (teeth * 4)) * Math.PI * 2;
    const rr = i % 4 < 2 ? r + depth : r;
    pts.push(`${(Math.cos(a) * rr).toFixed(1)},${(Math.sin(a) * rr).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
}

function Clockwork({ cx, cy, r, teeth, dur, reverse }: { cx: number; cy: number; r: number; teeth: number; dur: number; reverse?: boolean }) {
  return (
    <g transform={`translate(${cx} ${cy})`}>
      <g className="backdrop-turn" style={{ animationDuration: `${dur}s`, animationDirection: reverse ? 'reverse' : 'normal' }}>
        <path d={gearPath(r, teeth, r * 0.06)} fill="none" stroke="#d9b866" strokeWidth={1.2} />
        <circle r={r * 0.82} fill="none" stroke="#d9b866" strokeWidth={0.8} strokeDasharray="2 6" />
        <circle r={r * 0.35} fill="none" stroke="#d9b866" strokeWidth={1} />
        {Array.from({ length: 6 }, (_, i) => {
          const a = (i / 6) * Math.PI * 2;
          return <line key={i} x1={Math.cos(a) * r * 0.35} y1={Math.sin(a) * r * 0.35} x2={Math.cos(a) * r * 0.82} y2={Math.sin(a) * r * 0.82} stroke="#d9b866" strokeWidth={0.8} />;
        })}
      </g>
    </g>
  );
}

export const Backdrop = memo(function Backdrop() {
  return (
    <div className="backdrop" aria-hidden>
      <svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" width="100%" height="100%">
        <defs>
          <radialGradient id="bd-neb-a" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#3b2a6e" stopOpacity="0.55" />
            <stop offset="1" stopColor="#3b2a6e" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="bd-neb-b" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#1d4a6b" stopOpacity="0.45" />
            <stop offset="1" stopColor="#1d4a6b" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="bd-neb-c" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#7a5a1e" stopOpacity="0.28" />
            <stop offset="1" stopColor="#7a5a1e" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse className="backdrop-drift" cx="1250" cy="820" rx="620" ry="420" fill="url(#bd-neb-a)" />
        <ellipse className="backdrop-drift backdrop-drift-b" cx="260" cy="140" rx="560" ry="360" fill="url(#bd-neb-b)" />
        <ellipse cx="800" cy="-60" rx="520" ry="240" fill="url(#bd-neb-c)" />
        <g opacity="0.07">
          <Clockwork cx={1480} cy={140} r={170} teeth={24} dur={240} />
          <Clockwork cx={1290} cy={300} r={90} teeth={14} dur={140} reverse />
          <Clockwork cx={90} cy={900} r={210} teeth={30} dur={300} reverse />
          <Clockwork cx={330} cy={980} r={80} teeth={12} dur={110} />
        </g>
        {STARS.map((s, i) => (
          <circle
            key={i}
            className="star"
            cx={s.x}
            cy={s.y}
            r={s.size}
            fill={s.gold ? '#f3e2b0' : '#dfe7ff'}
            style={{ animationDelay: `${s.delay}s`, animationDuration: `${s.dur}s` }}
          />
        ))}
      </svg>
      <div className="backdrop-vignette" />
    </div>
  );
});
