import {
  BookOpen,
  Boxes,
  Coins,
  Compass,
  DraftingCompass,
  FlaskConical,
  History,
  Hourglass,
  Wrench,
  Zap,
  type LucideIcon,
  type LucideProps,
} from 'lucide-react';
import type { GateTile, Profession } from '../../game/types/board';
import type { PileKey } from '../../game/types/resources';

export const PROFESSION_ICON: Record<Profession, LucideIcon> = {
  explorer: Compass,
  engineer: Wrench,
  scientist: FlaskConical,
  architect: DraftingCompass,
  chronomancer: Hourglass,
};

export const PROFESSION_COLOR: Record<Profession, string> = {
  explorer: '#d4894a',
  engineer: '#7f9fb8',
  scientist: '#58b39a',
  architect: '#cdb07a',
  chronomancer: '#a387e8',
};

export const PROFESSION_LABEL: Record<Profession, string> = {
  explorer: 'Explorer',
  engineer: 'Engineer',
  scientist: 'Scientist',
  architect: 'Architect',
  chronomancer: 'Chronomancer',
};

export const GATE_GLYPH: Record<GateTile, string> = {
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  origin: '⊙',
};

export const GATE_NAME: Record<GateTile, string> = {
  alpha: 'Alpha',
  beta: 'Beta',
  gamma: 'Gamma',
  delta: 'Delta',
  origin: 'Origin',
};

export const RESOURCE_COLOR: Record<PileKey, string> = {
  materials: '#b98a5e',
  knowledge: '#8fa8ff',
  credits: '#e2bd55',
  energy: '#5fd8c9',
  tf: '#e3584b',
};

export const RESOURCE_LABEL: Record<PileKey, string> = {
  materials: 'Materials',
  knowledge: 'Knowledge',
  credits: 'Credits',
  energy: 'Energy',
  tf: 'Temporal Fractures',
};

/** Temporal Fracture: a broken temporal ring with a crack through it. Distinct from Energy and Chronometry. */
export function FractureIcon({ size = 16, color = RESOURCE_COLOR.tf, ...rest }: { size?: number; color?: string } & React.SVGProps<SVGSVGElement>) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" {...rest}>
      <path d="M12 3a9 9 0 0 1 8.2 5.3" />
      <path d="M21 12a9 9 0 0 1-9 9" />
      <path d="M8 20.1A9 9 0 0 1 3.3 9.5" />
      <path d="M6 5.3A9 9 0 0 1 9.5 3.4" />
      <path d="M13.5 7.5 11 11l3 1.5-2.5 4" />
    </svg>
  );
}

export const GAIN_COLOR = '#4cd17a';
export const PAY_COLOR = '#ef5350';

/**
 * Gain / pay mark (designer request 2026-12-02): a filled triangle — green pointing up for what you gain,
 * red pointing down for what you pay or remove. A thin dark outline keeps it readable on any background.
 */
export function TriangleMark({ up, size = 11, ...rest }: { up: boolean; size?: number } & React.SVGProps<SVGSVGElement>) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" {...rest}>
      <path
        d={up ? 'M6 1.2 11 10.4H1Z' : 'M6 10.8 11 1.6H1Z'}
        fill={up ? GAIN_COLOR : PAY_COLOR}
        stroke="#0b0f1c"
        strokeWidth={0.9}
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Antique gold. */
export const LP_COLOR = '#c9a24d';

/** Temporal Restoration (designer request 2026-12-06: the icon in place of the letters "TR"). */
export const TR_COLOR = '#ddd6fe';
export function RestorationIcon({ size = 14, color = TR_COLOR, ...rest }: { size?: number; color?: string } & Omit<LucideProps, 'ref'>) {
  return <History size={size} color={color} strokeWidth={2.2} aria-label="Temporal Restoration" {...rest} />;
}

/**
 * Legacy Points (designer request 2026-12-02): a central discovery — a four-pointed spark — surrounded by
 * intersecting orbits: two scientific (atomic) ellipses and a dashed temporal ring, in antique gold.
 */
export function LegacyIcon({ size = 16, color = LP_COLOR, ...rest }: { size?: number; color?: string } & React.SVGProps<SVGSVGElement>) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeLinecap="round" strokeLinejoin="round" {...rest}>
      <circle cx="12" cy="12" r="10.2" strokeWidth={1.3} strokeDasharray="2.2 2" opacity={0.85} />
      <ellipse cx="12" cy="12" rx="9.4" ry="3.6" strokeWidth={1.7} transform="rotate(35 12 12)" />
      <ellipse cx="12" cy="12" rx="9.4" ry="3.6" strokeWidth={1.7} transform="rotate(-35 12 12)" />
      <path d="M12 7.4 13.2 10.8 16.6 12 13.2 13.2 12 16.6 10.8 13.2 7.4 12 10.8 10.8Z" fill={color} stroke="#7a5a1c" strokeWidth={0.8} />
    </svg>
  );
}

export const RESOURCE_ICON: Record<Exclude<PileKey, 'tf'>, LucideIcon> = {
  materials: Boxes,
  knowledge: BookOpen,
  credits: Coins,
  energy: Zap,
};

export function ResourceIcon({ kind, size = 16, ...rest }: { kind: PileKey; size?: number } & Omit<LucideProps, 'ref'>) {
  if (kind === 'tf') return <FractureIcon size={size} {...(rest as React.SVGProps<SVGSVGElement>)} />;
  const Icon = RESOURCE_ICON[kind];
  return <Icon size={size} color={RESOURCE_COLOR[kind]} strokeWidth={2.2} {...rest} />;
}

export function ProfessionIcon({ profession, size = 16, ...rest }: { profession: Profession; size?: number } & Omit<LucideProps, 'ref'>) {
  const Icon = PROFESSION_ICON[profession];
  return <Icon size={size} strokeWidth={2.2} {...rest} />;
}
