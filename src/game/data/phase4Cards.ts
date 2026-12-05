import type {
  AchievementCard,
  AchievementTier,
  AgendaCard,
  AgendaScoring,
  AgendaTheme,
  Condition,
  Effect,
  EnhancementCard,
  EnhancementWheel,
  MasteryCard,
  MasteryHook,
  Metric,
  Operation,
  PileSpec,
  TileGain,
} from '../types/cards';

/** Phase 4 prototype designs. Values await a balance pass (UR-23, UR-12). */

const id = (prefix: string, n: number) => `${prefix}-${String(n).padStart(2, '0')}`;
const gain = (pile: PileSpec): Effect => ({ op: 'gain', pile });
const op = (cost: PileSpec, effects: Effect[] = []): Operation => ({ cost, effects });

// ── TEMPORAL MASTERIES ──────────────────────────────────────────────────────
type PermSpec = [name: string, flavor: string, capacity: number, hook: MasteryHook, recharge: Operation];
type InstSpec = [name: string, flavor: string, capacity: number, effects: Effect[], recharge: Operation];

const PERMANENT: PermSpec[] = [
  ["Gatekeeper's Patience", 'The Gates open for those who wait.', 3, { kind: 'freeNotch', mechanism: 'gate' }, op({ energy: 1 })],
  ['Shared Rhythm', 'Every wheel turns to your beat.', 3, { kind: 'freeNotch', mechanism: 'profession' }, op({ credits: 1 })],
  ['Future Sight', 'Tomorrow, nudged gently.', 2, { kind: 'freeNotch', mechanism: 'future' }, op({ materials: 1, knowledge: 1 })],
  ["Excavator's Instinct", 'You know where to dig.', 3, { kind: 'actionBonus', action: 'P1', pile: { materials: 1 } }, op({ knowledge: 1 })],
  ['Quarry Memory', 'The stone remembers being moved.', 2, { kind: 'actionBonus', action: 'P3', pile: { materials: 2 } }, op({ energy: 1 })],
  ["Archivist's Echo", 'Pages you have not read yet.', 2, { kind: 'actionBonus', action: 'P4', pile: { knowledge: 2 } }, op({ credits: 1 })],
  ['Grant Whisperer', 'Patrons hear you before you ask.', 2, { kind: 'actionBonus', action: 'M3', pile: { credits: 2 } }, op({ knowledge: 1 })],
  ['Homecoming', 'Explorers return with full packs.', 3, { kind: 'returnBonus', profession: 'explorer', pile: { materials: 2 } }, op({ energy: 1 })],
  ['Laboratory Recall', 'Notes from a trip you did not take.', 3, { kind: 'returnBonus', profession: 'scientist', pile: { knowledge: 2 } }, op({ credits: 1 })],
  ['Chronal Rest', 'Sleep outside of time.', 3, { kind: 'returnBonus', profession: 'chronomancer', pile: { energy: 2 } }, op({ knowledge: 1 }, [{ op: 'removeTf', amount: 1 }])],
];

const INSTANT: InstSpec[] = [
  ['Borrowed Hour', 'Repay it later. Probably.', 2, [gain({ energy: 3 })], op({ knowledge: 1 })],
  ['Stolen Afternoon', 'Work done in a moment that never happened.', 2, [gain({ materials: 3 })], op({ energy: 1 })],
  ['Paradox Loan', 'Money from a future you.', 2, [gain({ credits: 4, tf: 1 })], op({ knowledge: 1 })],
  ['Mend the Seam', 'A stitch in time.', 2, [{ op: 'removeTf', amount: 2 }], op({ energy: 1 })],
  ['Rewind the Gears', 'Back one tooth, and back again.', 2, [{ op: 'cleanseWheels', amount: 3 }], op({ materials: 1 })],
  ['Flash of Insight', 'The answer arrives before the question.', 2, [gain({ knowledge: 3 })], op({ credits: 1 })],
  ['Moment of Clarity', 'Everything, briefly, makes sense.', 1, [gain({ materials: 1, knowledge: 1, energy: 1 })], op({}, [{ op: 'removeTf', amount: 1 }])],
  ['Echo of Triumph', 'A celebration borrowed from history.', 1, [{ op: 'lp', amount: 2 }], op({ knowledge: 2, energy: 1 })],
  ['Temporal Arbitrage', 'Buy in the Past, sell in the Future.', 1, [{ op: 'gainPer', pile: { credits: 1 }, per: 'technology', max: 4 }], op({ knowledge: 1 })],
  ['Fold Time', 'Two hours in one, at a price.', 2, [gain({ energy: 2, knowledge: 2, tf: 1 })], op({ materials: 1 })],
];

const TRIGGERED: PermSpec[] = [
  ['Crowd Ward', 'Room for one more, without the cost.', 3, { kind: 'shieldSpaceTf' }, op({ energy: 1 })],
  ['Fracture Sink', 'Cracks drain away from you.', 2, { kind: 'absorbCollectedTf', amount: 2 }, op({ knowledge: 1 })],
  ['Clean Hands', 'You never touch the broken parts.', 3, { kind: 'absorbCollectedTf', amount: 1 }, op({ credits: 1 }, [{ op: 'removeTf', amount: 1 }])],
  ['Monument Memory', 'Every completion echoes.', 2, { kind: 'onProjectComplete', effects: [{ op: 'lp', amount: 3 }] }, op({ credits: 2 })],
  ['Restoration Echo', 'Healing spreads from finished work.', 2, { kind: 'onProjectComplete', effects: [{ op: 'removeTf', amount: 2 }, gain({ credits: 2 })] }, op({ knowledge: 1 })],
  ['Patient Observer', 'Waiting is also research.', 2, { kind: 'onPass', effects: [gain({ energy: 2 })] }, op({ knowledge: 1 })],
  ['Idle Hands', 'Rest repairs.', 2, { kind: 'onPass', effects: [{ op: 'removeTf', amount: 1 }, gain({ materials: 1 })] }, op({ energy: 1 })],
  ['Departure Blessing', 'Every journey begins with a lesson.', 3, { kind: 'onDeploy', effects: [gain({ knowledge: 1 })] }, op({ credits: 1 })],
  ['Expedition Fund', 'Sponsors line up at the Gate.', 3, { kind: 'onDeploy', effects: [gain({ credits: 1, materials: 1 })] }, op({ knowledge: 1 })],
  ["Wayfarer's Ward", 'Leaving cleans the machine.', 3, { kind: 'onDeploy', effects: [{ op: 'cleanseWheels', amount: 1 }] }, op({ energy: 1 }, [{ op: 'removeTf', amount: 1 }])],
];

export const MASTERIES: MasteryCard[] = [
  ...PERMANENT.map(([name, flavor, capacity, hook, recharge], i) => ({
    id: id('MAS', i + 1), category: 'mastery' as const, type: 'permanent' as const, name, flavor, capacity, hook, recharge,
  })),
  ...INSTANT.map(([name, flavor, capacity, effects, recharge], i) => ({
    id: id('MAS', i + 11), category: 'mastery' as const, type: 'instant' as const, name, flavor, capacity, effects, recharge,
  })),
  ...TRIGGERED.map(([name, flavor, capacity, hook, recharge], i) => ({
    id: id('MAS', i + 21), category: 'mastery' as const, type: 'triggered' as const, name, flavor, capacity, hook, recharge,
  })),
];

// ── OBJECTIVE HELPERS ───────────────────────────────────────────────────────
const atLeast = (metric: Metric, value: number): Condition => ({ metric, op: '>=', value });
const atMost = (metric: Metric, value: number): Condition => ({ metric, op: '<=', value });
const owned = (category: Extract<Metric, { m: 'owned' }>['category']): Metric => ({ m: 'owned', category });
const distinct = (category: 'artifact' | 'technology' | 'facility'): Metric => ({ m: 'distinctTypes', category });
const ofType = (category: 'artifact' | 'technology' | 'facility', type: string): Metric => ({ m: 'ofType', category, type });
const M = {
  level2: { m: 'facilitiesLevel2' } as Metric,
  completed: { m: 'projectsCompleted' } as Metric,
  workers: { m: 'workers' } as Metric,
  maxProf: { m: 'maxOfProfession' } as Metric,
  tf: { m: 'tf' } as Metric,
  resources: { m: 'resources' } as Metric,
  charged: { m: 'chargedMasteries' } as Metric,
  spots: { m: 'cardSpotsOccupied' } as Metric,
  disciplines: { m: 'completedDisciplines' } as Metric,
};

// ── PUBLIC SCIENTIFIC ACHIEVEMENTS ──────────────────────────────────────────
export const ACHIEVEMENT_LP: Record<AchievementTier, number> = { accessible: 3, intermediate: 5, ambitious: 8 };

type AchSpec = [name: string, flavor: string, requires: Condition[]];
const ACHIEVEMENT_SPECS: Record<AchievementTier, AchSpec[]> = {
  accessible: [
    ['First Excavations', 'The past yields its first secrets.', [atLeast(owned('artifact'), 2)]],
    ['Applied Science', 'Knowledge put to work.', [atLeast(owned('technology'), 1)]],
    ['Groundbreaking', 'The first stone of a new age.', [atLeast(owned('facility'), 1)]],
    ['Visionary', 'A plan for the Future.', [atLeast(owned('project'), 1)]],
    ['Growing Institute', 'More hands, more history.', [atLeast(M.workers, 7)]],
    ['Curator', 'A collection worth visiting.', [atLeast(distinct('artifact'), 3)]],
    ['Stockpile', 'Prepared for anything.', [atLeast(M.resources, 15)]],
    ['Temporal Adept', 'The first lesson of time.', [atLeast(owned('mastery'), 1)]],
    ['Wheelwright', 'The machine, improved.', [atLeast(owned('enhancement'), 1)]],
    ['Field Teams', 'A second team takes the field.', [atLeast(M.maxProf, 2)]],
  ],
  intermediate: [
    ['Research Network', 'Ideas that talk to each other.', [atLeast(owned('technology'), 3)]],
    ['Industrial Base', 'Production, then perfection.', [atLeast(owned('facility'), 2), atLeast(M.level2, 1)]],
    ['Restoration Begins', 'Something is whole again.', [atLeast(M.completed, 1)]],
    ['Broad Discovery', 'Every kind of relic, found.', [atLeast(distinct('artifact'), 5)]],
    ['Polymath', 'Three sciences, one mind.', [atLeast(distinct('technology'), 3)]],
    ['Workforce', 'An institute of ten.', [atLeast(M.workers, 10)]],
    ['Stable Timeline', 'Progress without paradox.', [atLeast({ m: 'projectsAtStage', stage: 3 }, 1), atMost(M.tf, 1)]],
    ['Master of Moments', 'Time, held in reserve.', [atLeast(owned('mastery'), 2), atLeast(M.charged, 2)]],
    ['Machine Tuner', 'Every notch, considered.', [atLeast(owned('enhancement'), 2)]],
    ['Infrastructure', 'Three pillars of a city.', [atLeast(distinct('facility'), 3)]],
  ],
  ambitious: [
    ['Renaissance', 'Three restorations.', [atLeast(M.completed, 3)]],
    ['Grand Engineering', 'Three advanced facilities.', [atLeast(M.level2, 3)]],
    ['Full Spectrum', 'All five sciences.', [atLeast(distinct('technology'), 5)]],
    ['Great Institute', 'Thirteen minds, one purpose.', [atLeast(M.workers, 13)]],
    ['Paradox Free', 'Restored, and unbroken.', [atLeast(M.completed, 2), atMost(M.tf, 0)]],
    // RD-90: at most 5 Artifacts (one per type) — was 7 Artifacts.
    ['Hoard of Ages', 'A museum of everything.', [atLeast(owned('artifact'), 5), atLeast(owned('technology'), 3)]],
    ['Chrono Sovereign', 'Time answers to you.', [atLeast(owned('mastery'), 4)]],
    ['Clockwork Perfection', 'A machine without flaw.', [atLeast(owned('enhancement'), 4)]],
    ['Many Restorations', 'Three disciplines, restored.', [atLeast(M.disciplines, 3)]],
    ['Civic Pillars', 'A city of institutions.', [atLeast(owned('facility'), 5)]],
  ],
};

export const ACHIEVEMENTS: AchievementCard[] = (['accessible', 'intermediate', 'ambitious'] as const).flatMap((tier, ti) =>
  ACHIEVEMENT_SPECS[tier].map(([name, flavor, requires], k) => ({
    id: id('ACH', ti * 10 + k + 1),
    category: 'achievement' as const,
    type: tier,
    name,
    flavor,
    requires,
    lp: ACHIEVEMENT_LP[tier],
  })),
);

// ── PRIVATE RESEARCH AGENDAS ────────────────────────────────────────────────
type AgendaSpec = [name: string, flavor: string, scoring: AgendaScoring];
const threshold = (requires: Condition[], lp: number): AgendaScoring => ({ kind: 'threshold', requires, lp });
const per = (metric: Metric, lpEach: number, max: number): AgendaScoring => ({ kind: 'per', metric, lpEach, max });

const AGENDA_SPECS: Record<AgendaTheme, AgendaSpec[]> = {
  specialization: [
    // RD-90: one card per type — these four no longer count several cards of one type.
    ['Energy Doctrine', 'Power is the first science.', threshold([atLeast(ofType('technology', 'energy'), 1), atLeast(ofType('facility', 'power'), 1)], 9)],
    ['Keeper of Records', 'Write everything down.', threshold([atLeast(ofType('artifact', 'records'), 1), atLeast(distinct('technology'), 2)], 8)],
    ['Mechanical Vision', 'A world of gears.', threshold([atLeast({ m: 'completedOfDiscipline', discipline: 'mechanical' }, 1)], 9)],
    ['Power Monopoly', 'Every light in the city is yours.', threshold([atLeast(ofType('facility', 'power'), 1), atLeast(M.level2, 2)], 8)],
    ['Temporal Specialist', 'Mend time itself.', threshold([atLeast({ m: 'completedOfDiscipline', discipline: 'temporal' }, 1)], 9)],
  ],
  diversification: [
    ['Cabinet of Curiosities', 'One of everything.', per(distinct('artifact'), 2, 10)],
    ['Generalist', 'Breadth over depth.', threshold([atLeast(distinct('technology'), 4)], 10)],
    ['Mixed Economy', 'Diverse institutions endure.', threshold([atLeast(distinct('facility'), 4)], 12)],
    ['Many Fronts', 'Restore on every front.', threshold([atLeast(M.disciplines, 3)], 15)],
    ['Renaissance Mind', 'Balance in all things.', threshold([atLeast(distinct('artifact'), 3), atLeast(distinct('technology'), 3), atLeast(distinct('facility'), 3)], 15)],
  ],
  reconstruction: [
    ['Master Builder', 'Finish what you start.', per(M.completed, 4, 16)],
    ['Steady Progress', 'Every stage counts.', per({ m: 'projectsAtStage', stage: 2 }, 2, 10)],
    ['Grand Portfolio', 'Many plans in motion.', threshold([atLeast(owned('project'), 4)], 8)],
    ['Age of Restoration', 'Four restorations.', threshold([atLeast(M.completed, 4)], 18)],
    ['Almost There', 'Implementation is half the battle.', threshold([atLeast({ m: 'projectsAtStage', stage: 3 }, 3)], 10)],
  ],
  industry: [
    ['Advanced Industry', 'Level II everywhere.', per(M.level2, 3, 12)],
    ['Industrial Sprawl', 'Build, build, build.', threshold([atLeast(owned('facility'), 4)], 10)],
    ['Patent Portfolio', 'Own the ideas.', per(owned('technology'), 2, 12)],
    ['Busy Laboratory', 'Every station staffed.', threshold([atLeast(M.spots, 4)], 8)],
    ['Applied Research', 'From bench to factory.', threshold([atLeast(ofType('facility', 'engineering'), 1), atLeast(ofType('facility', 'research'), 1)], 6)],
  ],
  workforce: [
    ['Large Institute', 'Strength in numbers.', threshold([atLeast(M.workers, 12)], 10)],
    ['Specialist Corps', 'Four of a kind.', threshold([atLeast(M.maxProf, 4)], 8)],
    ['Full Complement', 'Every post filled.', threshold([atLeast(M.workers, 15)], 15)],
    ['Wealthy Patrons', 'Leave a fortune behind.', per(M.resources, 1, 8)],
    ['Lean Operation', 'Small, and unbroken.', threshold([atMost(M.workers, 7), atMost(M.tf, 1)], 10)],
  ],
  fractures: [
    ['Embrace the Fracture', 'Live with the cracks.', threshold([atLeast(M.tf, 5)], 15)],
    ['Pristine Timeline', 'Not a single crack.', threshold([atMost(M.tf, 0)], 10)],
    ['Charged Reserves', 'Time banked for later.', threshold([atLeast(M.charged, 3)], 9)],
    ['Temporal Scholar', 'Collect the masteries.', per(owned('mastery'), 3, 12)],
    ['Machine Whisperer', 'Your wheels, perfected.', per(owned('enhancement'), 3, 12)],
  ],
};

export const AGENDAS: AgendaCard[] = (['specialization', 'diversification', 'reconstruction', 'industry', 'workforce', 'fractures'] as const).flatMap(
  (theme, ti) =>
    AGENDA_SPECS[theme].map(([name, flavor, scoring], k) => ({
      id: id('AGD', ti * 5 + k + 1),
      category: 'agenda' as const,
      type: theme,
      name,
      flavor,
      scoring,
    })),
);

// ── WHEEL ENHANCEMENTS (RD-62: designer table, 2026-11-29) ─────────────────
/** Cost string from the designer table: "2M + 1K + 1C", "2 TF", "DC + 1K", "DW". */
function enhCost(text: string): { cost: PileSpec; discard?: 'card' | 'worker' } {
  const cost: PileSpec = {};
  let discard: 'card' | 'worker' | undefined;
  for (const part of text.split('+').map((p) => p.trim())) {
    if (part === 'DC') discard = 'card';
    else if (part === 'DW') discard = 'worker';
    else {
      const m = /^(\d+)\s*(M|K|C|E|TF)$/.exec(part);
      if (!m) throw new Error(`bad enhancement cost ${text}`);
      const key = { M: 'materials', K: 'knowledge', C: 'credits', E: 'energy', TF: 'tf' }[m[2] as 'M'] as keyof PileSpec;
      cost[key] = (cost[key] ?? 0) + Number(m[1]);
    }
  }
  return discard ? { cost, discard } : { cost };
}

const G = { α: 'alpha', β: 'beta', γ: 'gamma', δ: 'delta', O: 'origin' } as const;
type EnhRow = [symbols: string[], gain: TileGain | undefined, cost: string];
const ANY: TileGain = { choice: 'anyResource' };
const ENH_ROWS: Record<EnhancementWheel, Record<1 | 2 | 3, EnhRow[]>> = {
  gate: {
    1: [
      [[G.α], { choice: 'artifactOrMastery' }, '2 TF'],
      [[G.β], { pile: { materials: 2 } }, '2M + 1K + 1C'],
      [[G.γ], { pile: { knowledge: 2 } }, '2K + 1M + 1C'],
      [[G.δ], { pile: { energy: 2 } }, '2C + 1E + 1 TF'],
      [[G.O], { pile: { materials: 1, knowledge: 1 } }, '2C + 1M + 1K'], // RD-91: Origin (⊙) is the fifth symbol
    ],
    // RD-91 (designer request 2026-12-05): 15 Gate tiles — the five Gate-wheel symbols α β γ δ ⊙ in a cycle, as on the
    // Profession wheel.
    2: [
      [[G.α, G.β], ANY, 'DC + 1K'],
      [[G.β, G.γ], ANY, '1M + 1K + 1 TF'],
      [[G.γ, G.δ], ANY, '2 TF'],
      [[G.δ, G.O], ANY, 'DC + 1E'],
      [[G.O, G.α], ANY, '1C + 1K + 1 TF'],
    ],
    3: [
      [[G.α, G.β, G.γ], undefined, 'DC + 1K'],
      [[G.β, G.γ, G.δ], undefined, '2 TF'],
      [[G.γ, G.δ, G.O], undefined, 'DW'],
      [[G.δ, G.O, G.α], undefined, 'DC + 1E'],
      [[G.O, G.α, G.β], undefined, 'DW'],
    ],
  },
  profession: {
    1: [
      [['explorer'], { pile: { materials: 2 } }, '2M + 2C'],
      [['engineer'], { pile: { energy: 2 } }, '1M + 1K + 1 TF'],
      [['scientist'], { pile: { knowledge: 2 } }, '2K + 2C'],
      [['architect'], { pile: { credits: 2 } }, '1M + 1C + 1 TF'],
      [['chronomancer'], { removeTf: 2 }, '2 TF'],
    ],
    2: [
      [['explorer', 'engineer'], ANY, 'DC + 1M'],
      [['engineer', 'scientist'], ANY, '1K + 1C + 1 TF'],
      [['scientist', 'architect'], ANY, '2 TF'],
      [['architect', 'chronomancer'], ANY, 'DC + 1C'],
      [['chronomancer', 'explorer'], ANY, '1M + 1K + 1 TF'],
    ],
    3: [
      [['explorer', 'engineer', 'scientist'], undefined, 'DC + 1M'],
      [['engineer', 'scientist', 'architect'], undefined, 'DW'],
      [['scientist', 'architect', 'chronomancer'], undefined, '2 TF'],
      [['architect', 'chronomancer', 'explorer'], undefined, 'DC + 1C'],
      [['chronomancer', 'explorer', 'engineer'], undefined, 'DW'],
    ],
  },
};
const SYMBOL_NAME: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', origin: '⊙',
  explorer: 'Explorer', engineer: 'Engineer', scientist: 'Scientist', architect: 'Architect', chronomancer: 'Chronomancer',
};
const ROMAN = { 1: 'I', 2: 'II', 3: 'III' } as const;

export const ENHANCEMENTS: EnhancementCard[] = (['gate', 'profession'] as const).flatMap((wheel, wi) =>
  ([1, 2, 3] as const).flatMap((level, li) =>
    ENH_ROWS[wheel][level].map(([symbols, gain, costText], k) => ({
      id: id('ENH', wi * 15 + li * 5 + k + 1),
      category: 'enhancement' as const,
      type: wheel,
      level,
      name: `${symbols.map((s) => SYMBOL_NAME[s]).join(' | ')} — ${ROMAN[level]}`,
      flavor: '',
      ...enhCost(costText),
      effect: { kind: 'tile' as const, symbols, ...(gain ? { gain } : {}) },
    })),
  ),
);

