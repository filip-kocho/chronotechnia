import {
  Amphora,
  Anvil,
  Atom,
  Award,
  BatteryCharging,
  Bell,
  Building,
  Building2,
  CircleDashed,
  Cog,
  Cpu,
  Dna,
  Crosshair,
  Crown,
  Factory,
  Flag,
  Gem,
  Goal,
  Hammer,
  HardHat,
  Infinity as InfinityIcon,
  Landmark,
  Layers,
  Medal,
  Microscope,
  Orbit,
  Pickaxe,
  Play,
  Puzzle,
  Route,
  ScrollText,
  Shapes,
  Shield,
  Sparkles,
  Syringe,
  Target,
  Telescope,
  TestTube,
  Timer,
  Trophy,
  UserCog,
  UtilityPole,
  type LucideIcon,
} from 'lucide-react';
import type { AnyCategory } from '../../game/types/cards';

/** Distinct icon per type — never reused for resources, professions or other concepts. */
/**
 * Science type colours (designer request 2026-12-02): all 18 Artifact / Technology / Facility / Project types
 * have their own colour, so a requirement icon on a card matches the badge of the card that satisfies it.
 * The colours are 18 hues 20° apart; each category takes hues at least 40–60° apart, so the types a card can
 * require are always clearly different.
 */
export const TYPE_COLOR: Record<string, string> = {
  // Artifacts — hues 0 / 60 / 120 / 180 / 240 / 300
  relics: '#e8616b', // red
  records: '#ecd34f', // yellow
  samples: '#5fc46a', // green
  tools: '#7a7ff2', // indigo
  anomalies: '#d273d6', // magenta
  // Technologies — hues 20 / 80 / 140 / 200 / 260
  fabrication: '#f07f5a', // coral
  energy: '#b5d94a', // lime
  medicine: '#3fc98e', // emerald
  computation: '#4fb0ec', // sky blue
  chronometry: '#9a78e8', // violet
  // Facilities — hues 40 / 100 / 220 / 340
  production: '#f0a04b', // orange
  power: '#86d35a', // chartreuse
  research: '#5a8ef0', // blue
  engineering: '#ef6a8c', // rose
  institutional: '#3cc3d6', // cyan (RD-90)
  // Projects — hues 160 / 280 / 320
  mechanical: '#3fc1b0', // teal
  temporal: '#b784e0', // purple
  quantum: '#ec6fb1', // pink
  biological: '#9ad65a', // leaf green (RD-90)
  structural: '#e0a95a', // amber (RD-90)
};

export const TYPE_ICON: Record<string, LucideIcon> = {
  // Artifacts
  records: ScrollText,
  tools: Hammer,
  samples: TestTube,
  anomalies: Sparkles,
  relics: Amphora,
  // Technologies
  energy: BatteryCharging,
  computation: Cpu,
  fabrication: Anvil,
  medicine: Syringe,
  chronometry: Timer,
  // Facilities
  production: Factory,
  research: Microscope,
  power: UtilityPole,
  engineering: HardHat,
  institutional: Landmark,
  // Projects (disciplines)
  mechanical: Cog,
  quantum: Atom,
  temporal: Orbit,
  biological: Dna,
  structural: Building2,
  // Masteries (ability types, spec §19)
  permanent: InfinityIcon,
  instant: Play,
  triggered: Bell,
  // Achievement tiers
  accessible: Medal,
  intermediate: Award,
  ambitious: Crown,
  // Agenda themes
  specialization: Crosshair,
  diversification: Shapes,
  reconstruction: Flag,
  industry: Goal,
  workforce: UserCog,
  fractures: Shield,
  // Enhancement wheels
  gate: CircleDashed,
  profession: Route,
};

export const CATEGORY_ICON: Record<AnyCategory, LucideIcon> = {
  artifact: Pickaxe,
  technology: Layers,
  facility: Building,
  project: Telescope,
  mastery: Gem,
  achievement: Trophy,
  agenda: Target,
  enhancement: Puzzle,
};

export const CATEGORY_LABEL: Record<AnyCategory, string> = {
  artifact: 'Artifact',
  technology: 'Technology',
  facility: 'Facility',
  project: 'Project',
  mastery: 'Temporal Mastery',
  achievement: 'Scientific Achievement',
  agenda: 'Research Agenda',
  enhancement: 'Wheel Enhancement',
};

export const CATEGORY_COLOR: Record<AnyCategory, string> = {
  artifact: '#c99a5b',
  technology: '#5fa8d3',
  facility: '#6fa57a',
  project: '#a387e8',
  mastery: '#c780d8',
  achievement: '#e2bd55',
  agenda: '#e07f6a',
  enhancement: '#8fb3a8',
};

export const typeLabel = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
