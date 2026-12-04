import { PROFESSION_COLOR, PROFESSION_ICON } from './icons';

/**
 * Designer request 2026-12-04: the title emblem — a brass astrolabe of the time machine. Three rings (Past,
 * Present, Future) turn at their own pace under the four Gates α β γ δ; the five professions orbit the Origin ⊙.
 */
const PROFS = ['explorer', 'engineer', 'scientist', 'architect', 'chronomancer'] as const;

function Ticks({ r, n, long, color }: { r: number; n: number; long: number; color: string }) {
  return (
    <g>
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2;
        const len = i % long === 0 ? 9 : 4;
        return (
          <line
            key={i}
            x1={Math.cos(a) * r}
            y1={Math.sin(a) * r}
            x2={Math.cos(a) * (r - len)}
            y2={Math.sin(a) * (r - len)}
            stroke={color}
            strokeWidth={i % long === 0 ? 1.4 : 0.7}
          />
        );
      })}
    </g>
  );
}

export function Astrolabe({ size = 220 }: { size?: number }) {
  return (
    <svg viewBox="-120 -120 240 240" width={size} height={size} className="astrolabe" aria-hidden>
      <defs>
        <radialGradient id="as-core" cx="0.5" cy="0.45" r="0.6">
          <stop offset="0" stopColor="#fff3c4" />
          <stop offset="0.35" stopColor="#e9cf8a" />
          <stop offset="1" stopColor="#6e5420" />
        </radialGradient>
        <linearGradient id="as-brass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f3e2b0" />
          <stop offset="0.5" stopColor="#b08d3c" />
          <stop offset="1" stopColor="#f0d897" />
        </linearGradient>
        <radialGradient id="as-halo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0.55" stopColor="#d9b866" stopOpacity="0.22" />
          <stop offset="1" stopColor="#d9b866" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle r={118} fill="url(#as-halo)" />
      {/* Outer bezel with the four fixed Gates */}
      <circle r={104} fill="#0b1020" stroke="url(#as-brass)" strokeWidth={3} />
      <circle r={98} fill="none" stroke="#b08d3c" strokeWidth={0.6} opacity={0.6} />
      <Ticks r={104} n={72} long={6} color="#d9b866" />
      {(['α', 'β', 'γ', 'δ'] as const).map((g, i) => {
        const a = -Math.PI / 2 + (i * Math.PI) / 2;
        return (
          <text key={g} x={Math.cos(a) * 88} y={Math.sin(a) * 88} textAnchor="middle" dominantBaseline="central" fontFamily="Cinzel, serif" fontSize={14} fill="#f3e2b0">
            {g}
          </text>
        );
      })}
      {/* Past ring */}
      <g className="as-turn" style={{ animationDuration: '60s' }}>
        <circle r={76} fill="none" stroke="#a67c3d" strokeWidth={7} opacity={0.55} />
        <circle r={76} fill="none" stroke="#f0d897" strokeWidth={0.8} strokeDasharray="1 5" />
        {[0, 1, 2, 3].map((i) => (
          <rect key={i} x={-3} y={-80} width={6} height={8} rx={1.5} fill="#e9cf8a" transform={`rotate(${i * 90 + 45})`} />
        ))}
      </g>
      {/* Present ring */}
      <g className="as-turn" style={{ animationDuration: '42s', animationDirection: 'reverse' }}>
        <circle r={60} fill="none" stroke="#5f93b5" strokeWidth={6} opacity={0.55} />
        <Ticks r={63} n={40} long={10} color="#a9d3ef" />
      </g>
      {/* Future ring with the orbiting professions */}
      <g className="as-turn" style={{ animationDuration: '30s' }}>
        <circle r={44} fill="none" stroke="#8f72d6" strokeWidth={5} opacity={0.6} />
        {PROFS.map((p, i) => {
          const a = (i / PROFS.length) * Math.PI * 2 - Math.PI / 2;
          const Icon = PROFESSION_ICON[p];
          const x = Math.cos(a) * 44;
          const y = Math.sin(a) * 44;
          return (
            <g key={p} transform={`translate(${x} ${y})`}>
              <circle r={8.5} fill="#0b1020" stroke={PROFESSION_COLOR[p]} strokeWidth={1.2} />
              <Icon x={-5.5} y={-5.5} width={11} height={11} color={PROFESSION_COLOR[p]} />
            </g>
          );
        })}
      </g>
      {/* Origin core */}
      <circle r={24} fill="#0b1020" stroke="url(#as-brass)" strokeWidth={2} />
      <circle className="as-breathe" r={14} fill="url(#as-core)" />
      <circle r={5} fill="none" stroke="#3a2a08" strokeWidth={1.4} />
      <circle r={1.6} fill="#3a2a08" />
    </svg>
  );
}
