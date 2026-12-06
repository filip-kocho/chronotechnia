import {
  ARTIFACT_TYPES,
  FACILITY_TYPES,
  PROJECT_TYPES,
  TECHNOLOGY_TYPES,
  type ArtifactCard,
  type ArtifactType,
  type Card,
  type Effect,
  type FacilityCard,
  type FacilityType,
  type Operation,
  type Passive,
  type PileSpec,
  type ProjectCard,
  type ProjectType,
  type TechnologyCard,
  type TechnologyType,
  type MasteryCard,
  type AchievementCard,
  type AgendaCard,
  type EnhancementCard,
} from '../types/cards';
import { ACHIEVEMENTS, AGENDAS, ENHANCEMENTS, MASTERIES } from './phase4Cards';

/**
 * Chronotechnia card catalog.
 *
 * Prerequisites — RD-90 (designer ruling 2026-12-05, replacing the RD-64 funnel): Artifacts, Technologies,
 * Facilities and Projects all have 5 types × 6 cards = 30. Every own type has six cards: two needing one type, two
 * needing two, two needing three (k = 0–1, 2–3, 4–5). Every lower type is required 12 times, and every pair and
 * every triple of lower types appears exactly once.
 */

/** 1 = single prerequisite, 2 = pair, 3 = triple. */
export const tierOf = (k: number): 1 | 2 | 3 => (k < 2 ? 1 : k < 4 ? 2 : 3);

const gain = (pile: PileSpec): Effect => ({ op: 'gain', pile });
const id = (prefix: string, n: number) => `${prefix}-${String(n).padStart(2, '0')}`;

// ── ARTIFACTS ───────────────────────────────────────────────────────────────
type ArtifactSpec = [name: string, flavor: string, discovery: Effect[]];

const ARTIFACT_SPECS: Record<ArtifactType, ArtifactSpec[]> = {
  records: [
    ['Codex Fragment', 'Half a page of a lost encyclopedia.', [gain({ knowledge: 2 })]],
    ['Star Chart', 'The sky as it was before the Fracture.', [gain({ knowledge: 1, energy: 1 })]],
    ['Census Tablet', 'Names of a city that no longer exists.', [gain({ knowledge: 1, credits: 1 })]],
    ["Engineer's Ledger", 'Margins full of corrections.', [gain({ knowledge: 1 }), { op: 'gainPer', pile: { knowledge: 1 }, per: 'technology', max: 2 }]],
    ['Lost Almanac', 'Its dates contradict each other.', [gain({ knowledge: 3, tf: 1 })]],
    ['Archive Seal', 'Authority, preserved in wax.', [gain({ knowledge: 1 }), { op: 'lp', amount: 2 }]],
  ],
  tools: [
    ['Bronze Astrolabe', 'Still points at a vanished star.', [gain({ materials: 1, energy: 1 })]],
    ['Precision Caliper', 'Accurate to a hair, a century ago.', [gain({ materials: 2 })]],
    ['Forge Hammer', 'Warm to the touch. Always.', [gain({ materials: 3, tf: 1 })]],
    ['Clockwork Key', 'It fits no lock that exists yet.', [gain({ materials: 1, knowledge: 1 })]],
    ["Surveyor's Chain", 'One hundred links, one missing.', [gain({ materials: 1, credits: 1 })]],
    ['Lens Grinder', 'Clarity, by patience.', [{ op: 'gainPer', pile: { materials: 1 }, per: 'artifact' }]], // RD-100: 1 M per Artifact, this one included,
  ],
  samples: [
    ['Seed Vault Core', 'Dormant, not dead.', [gain({ materials: 1, credits: 1 })]],
    ['Mineral Core', 'Layers of ten thousand years.', [gain({ materials: 2 })]],
    ['Amber Specimen', 'An insect from a timeline that never was.', [gain({ credits: 2 })]],
    ['Glacier Sample', 'Air bubbles from the old atmosphere.', [gain({ energy: 1, knowledge: 1 })]],
    ['Spore Capsule', 'Handle with temporal gloves.', [gain({ credits: 3, tf: 1 })]],
    ['Alloy Shard', 'No known furnace made this.', [gain({ materials: 1, energy: 1 })]],
  ],
  anomalies: [
    ['Frozen Second', 'A moment that refused to end.', [{ op: 'removeTf', amount: 2 }, gain({ knowledge: 1 })]],
    ['Echo Stone', 'It answers before you speak.', [gain({ energy: 3, tf: 1 })]],
    ['Inverted Compass', 'Points to where you were.', [{ op: 'cleanseWheels', amount: 2 }, gain({ energy: 1 })]],
    ['Paradox Coin', 'Heads and tails, simultaneously.', [gain({ credits: 4, tf: 1 })]],
    ['Time-Slipped Letter', 'Addressed to you. Dated tomorrow.', [gain({ knowledge: 2, energy: 1, tf: 1 })]],
    ['Null Crystal', 'Time pools around it, then drains.', [{ op: 'removeTf', amount: 1 }, { op: 'cleanseWheels', amount: 1 }, gain({ energy: 1 })]],
  ],
  relics: [
    ['Crown of Gears', 'Worn by the last engineer-queen.', [{ op: 'lp', amount: 3 }]],
    ["Founder's Lamp", 'It lit the first institute.', [{ op: 'lp', amount: 1 }, gain({ energy: 1, credits: 1 })]],
    ['Oracle Mask', 'Its eyes are clocks.', [gain({ knowledge: 2 }), { op: 'lp', amount: 1 }]],
    ['Sundial Throne', 'Never in shadow.', [{ op: 'lp', amount: 2 }, gain({ credits: 1 })]],
    ['Sealed Reliquary', 'Do not open before the end of history.', [{ op: 'lp', amount: 4 }, gain({ tf: 1 })]],
    ['First Battery', 'A clay jar that still hums.', [gain({ energy: 3 })]],
  ],
};

export const ARTIFACTS: ArtifactCard[] = ARTIFACT_TYPES.flatMap((type, ti) =>
  ARTIFACT_SPECS[type].map(([name, flavor, discovery], k) => ({
    id: id('ART', ti * 6 + k + 1),
    category: 'artifact' as const,
    type,
    name,
    flavor,
    discovery,
  })),
);

// ── TECHNOLOGIES ────────────────────────────────────────────────────────────
/**
 * Required Artifact types per card (indices into ARTIFACT_TYPES: records, tools, samples, anomalies, relics).
 * RD-90 (designer ruling 2026-12-05): every lower type is required 12 times — twice alone, and in every pair and
 * every triple exactly once (the RD-30 design over five types). Each own type takes two single, two pair and two
 * triple requirements, following one cyclic pattern.
 */
const TECH_REQUIRES: Record<TechnologyType, number[][]> = {
  energy: [[0], [1], [2, 3], [1, 4], [2, 3, 4], [1, 3, 4]],
  computation: [[1], [2], [3, 4], [0, 2], [0, 3, 4], [0, 2, 4]],
  fabrication: [[2], [3], [0, 4], [1, 3], [0, 1, 4], [0, 1, 3]],
  medicine: [[3], [4], [0, 1], [2, 4], [0, 1, 2], [1, 2, 4]],
  chronometry: [[4], [0], [1, 2], [0, 3], [1, 2, 3], [0, 2, 3]],
};
/** Resource each type uses in place of Materials in its research cost. */
const TECH_ACCENT: Record<TechnologyType, keyof PileSpec> = {
  energy: 'materials',
  computation: 'credits',
  fabrication: 'materials',
  medicine: 'credits',
  chronometry: 'energy',
};

function techCost(type: TechnologyType, tier: 1 | 2 | 3): PileSpec {
  const accent = TECH_ACCENT[type];
  const base: PileSpec = tier === 1 ? { knowledge: 2 } : tier === 2 ? { knowledge: 3, energy: 1 } : { knowledge: 4, energy: 1 };
  return cardCost({ ...base, [accent]: (base[accent] ?? 0) + (tier === 3 ? 2 : 1) });
}

/**
 * RD-103 (designer request 2026-12-06, under test): card prices are tripled — a Technology's research cost, a
 * Facility's build and upgrade costs and every Project stage cost. Only resources: TF in a stage cost is unchanged.
 */
export const CARD_COST_FACTOR = 3;
function cardCost(p: PileSpec): PileSpec {
  const out: PileSpec = {};
  for (const [k, v] of Object.entries(p) as [keyof PileSpec, number][]) out[k] = k === 'tf' ? v : v * CARD_COST_FACTOR;
  return out;
}

type TechSpec = [name: string, flavor: string, learned: Passive, activation: Operation];
const free = (effects: Effect[]): Operation => ({ cost: {}, effects });

// RD-101 (designer request 2026-12-06): 30 different Technology abilities, six each on the wheels, the exchange,
// the return track, card spots and card capacity.
const TECH_SPECS: Record<TechnologyType, TechSpec[]> = {
  energy: [
    ['Galvanic Cells', 'Copper, zinc, and stubbornness.', { kind: 'returnBonus', profession: 'engineer', pile: { energy: 1 } }, free([gain({ energy: 3 })])],
    ['Steam Reclamation', 'Old boilers, new purpose.', { kind: 'freeNotch', mechanism: 'gate' }, free([gain({ energy: 3 })])],
    ['Solar Lattice', 'Light, woven.', { kind: 'cardSpotBonus', profession: 'engineer', pile: { energy: 1 } }, free([gain({ energy: 4 })])],
    ['Tidal Dynamo', 'The moon works for us now.', { kind: 'exchange', give: 'credits', get: 'energy' }, free([gain({ energy: 4 })])],
    ['Fusion Ember', 'A small sun in a brass cage.', { kind: 'collectBonus', mechanism: 'gate', pile: { energy: 1 } }, free([gain({ energy: 5, tf: 1 })])],
    ['Zero-Point Tap', 'Power from the space between moments.', { kind: 'capacity', what: 'masteryCharges', amount: 1 }, free([gain({ energy: 5, tf: 1 })])],
  ],
  computation: [
    ['Difference Engine', 'Ten thousand gears, one answer.', { kind: 'exchange', give: 'knowledge', get: 'credits' }, free([gain({ knowledge: 2 })])],
    ['Punch-Card Logic', 'Thought, made of holes.', { kind: 'returnBonus', profession: 'scientist', pile: { knowledge: 1 } }, free([gain({ knowledge: 2 })])],
    ['Signal Relay', 'Every tower a neuron.', { kind: 'cardSpotBonus', profession: 'scientist', pile: { knowledge: 1 } }, free([gain({ knowledge: 3 })])],
    ['Neural Abacus', 'Beads that remember.', { kind: 'freeNotch', mechanism: 'profession' }, free([gain({ knowledge: 3 })])],
    ['Quantum Annealer', 'It tries every answer at once.', { kind: 'capacity', what: 'hand', amount: 1 }, { cost: { energy: 2 }, effects: [gain({ knowledge: 5 })] }],
    ['Oracle Network', 'It predicts its own questions.', { kind: 'capacity', what: 'projectDraw', amount: 1 }, free([gain({ knowledge: 4, tf: 1 })])],
  ],
  fabrication: [
    ['Precision Lathe', 'Shape, then shape again.', { kind: 'cardSpotBonus', profession: 'architect', pile: { materials: 1 } }, free([gain({ materials: 3 })])],
    ['Alloy Casting', 'Metals that remember their mould.', { kind: 'returnBonus', profession: 'explorer', pile: { materials: 1 } }, free([gain({ materials: 3 })])],
    ['Modular Assembly', 'Everything fits everything.', { kind: 'exchange', give: 'materials', get: 'credits' }, free([gain({ materials: 4 })])],
    ['Nano-Forge', 'Smiths too small to see.', { kind: 'cardSpotDiscount', amount: 1 }, free([gain({ materials: 4 })])],
    ['Self-Replicating Jigs', 'The tools make the tools.', { kind: 'collectNext', mechanism: 'gate' }, free([gain({ materials: 5 })])],
    ['Matter Compiler', 'Write an object, run it.', { kind: 'capacity', what: 'artifactDraw', amount: 1 }, { cost: { energy: 2 }, effects: [gain({ materials: 6 })] }],
  ],
  medicine: [
    ['Herbal Pharmacopeia', 'The old remedies, catalogued.', { kind: 'exchange', give: 'energy', get: 'materials' }, free([{ op: 'removeTf', amount: 2 }])],
    ['Sterile Surgery', 'Clean hands, clean timelines.', { kind: 'returnBonus', profession: 'chronomancer', pile: { credits: 1 } }, free([{ op: 'removeTf', amount: 2 }, gain({ credits: 1 })])],
    ['Vaccine Synthesis', 'Immunity, manufactured.', { kind: 'capacity', what: 'agendas', amount: 1 }, free([{ op: 'removeTf', amount: 3 }])],
    ['Gene Mending', 'Errors, corrected at the source.', { kind: 'cardSpotBonus', profession: 'chronomancer', pile: { credits: 1 } }, free([{ op: 'removeTf', amount: 2 }, gain({ credits: 2 })])],
    ['Regenerative Serum', 'Wounds forget they happened.', { kind: 'collectNext', mechanism: 'profession' }, free([{ op: 'removeTf', amount: 4 }])],
    ['Chrono-Immunity', 'The body rejects paradox.', { kind: 'returnBonus', profession: 'architect', pile: { credits: 1 } }, free([{ op: 'removeTf', amount: 3 }, gain({ credits: 2 })])],
  ],
  chronometry: [
    ['Pendulum Standard', 'One swing, one second, everywhere.', { kind: 'deployBonus', pile: { materials: 1 } }, free([{ op: 'cleanseWheels', amount: 2 }])],
    ['Escapement Theory', 'Time, released one tooth at a time.', { kind: 'collectBonus', mechanism: 'profession', pile: { knowledge: 1 } }, free([{ op: 'cleanseWheels', amount: 2 }, gain({ energy: 1 })])],
    ['Atomic Clock', 'Caesium does not lie.', { kind: 'capacity', what: 'masteryDraw', amount: 1 }, free([{ op: 'cleanseWheels', amount: 3 }])],
    ['Temporal Triangulation', 'Three fixes on a moving now.', { kind: 'exchange', give: 'energy', get: 'knowledge' }, free([{ op: 'lp', amount: 1 }])],
    ['Causality Mapping', 'Every effect, traced home.', { kind: 'exchange', give: 'knowledge', get: 'materials' }, { cost: { knowledge: 2 }, effects: [{ op: 'lp', amount: 2 }] }],
    ['Paradox Dampener', 'It hums when history argues.', { kind: 'cardSpotBonus', profession: 'explorer', pile: { energy: 1 } }, free([{ op: 'cleanseWheels', amount: 3 }, { op: 'removeTf', amount: 1 }])],
  ],
};

export const TECHNOLOGIES: TechnologyCard[] = TECHNOLOGY_TYPES.flatMap((type, ti) =>
  TECH_SPECS[type].map(([name, flavor, learned, activation], k) => ({
    id: id('TEC', ti * 6 + k + 1),
    category: 'technology' as const,
    type,
    name,
    flavor,
    requires: TECH_REQUIRES[type][k]!.map((i) => ARTIFACT_TYPES[i]!),
    cost: techCost(type, tierOf(k)),
    learned,
    // RD-100: an Engineer activating the card also gains 1 / 2 / 3 LP for 1 / 2 / 3 required Artifacts.
    activation: { ...activation, effects: [...activation.effects, { op: 'lp' as const, amount: tierOf(k) }] },
  })),
);

// ── FACILITIES ──────────────────────────────────────────────────────────────
/**
 * Required Technology types per card (indices into TECHNOLOGY_TYPES: energy, computation, fabrication, medicine,
 * chronometry). RD-90 (designer ruling 2026-12-05): every lower type is required 12 times — twice alone, and in every pair and
 * every triple exactly once (the RD-30 design over five types). Each own type takes two single, two pair and two
 * triple requirements, following one cyclic pattern.
 */
const FACILITY_REQUIRES: Record<FacilityType, number[][]> = {
  production: [[0], [1], [2, 3], [1, 4], [2, 3, 4], [1, 3, 4]],
  research: [[1], [2], [3, 4], [0, 2], [0, 3, 4], [0, 2, 4]],
  power: [[2], [3], [0, 4], [1, 3], [0, 1, 4], [0, 1, 3]],
  engineering: [[3], [4], [0, 1], [2, 4], [0, 1, 2], [1, 2, 4]],
  institutional: [[4], [0], [1, 2], [0, 3], [1, 2, 3], [0, 2, 3]],
};

const FACILITY_COST: Record<1 | 2 | 3, PileSpec> = {
  1: { materials: 2, credits: 2 },
  2: { materials: 3, credits: 2, energy: 1 },
  3: { materials: 4, credits: 3, energy: 1 },
};
const UPGRADE_COST: Record<1 | 2 | 3, PileSpec> = {
  1: { materials: 2, credits: 1 },
  2: { materials: 2, credits: 2 },
  3: { materials: 3, credits: 2, energy: 1 },
};

type FacilitySpec = [name: string, flavor: string, level1: Operation, level2: Operation, advanced: Passive];

const FACILITY_SPECS: Record<FacilityType, FacilitySpec[]> = {
  production: [
    ['Salvage Yard', 'Nothing is waste; everything is early.', free([gain({ materials: 3 })]), free([gain({ materials: 5 })]), { kind: 'actionBonus', action: 'P3', pile: { materials: 1 } }],
    ['Foundry', 'The glow can be seen from the Past.', free([gain({ materials: 3 })]), free([gain({ materials: 4, energy: 1 })]), { kind: 'actionBonus', action: 'P1', pile: { materials: 1 } }],
    ['Assembly Hall', 'A thousand hands, one design.', free([gain({ materials: 3, credits: 1 })]), free([gain({ materials: 5, credits: 1 })]), { kind: 'discount', category: 'facility', amount: 1 }],
    ['Refinery', 'Purity, by fire and patience.', { cost: { energy: 1 }, effects: [gain({ materials: 4 })] }, { cost: { energy: 1 }, effects: [gain({ materials: 6 })] }, { kind: 'actionBonus', action: 'M2', pile: { materials: 1 } }],
    ['Automated Works', 'The night shift never sleeps.', free([gain({ materials: 4 })]), free([gain({ materials: 6, tf: 1 })]), { kind: 'actionBonus', action: 'P1', pile: { energy: 1 } }],
    ['Fabrication Spire', 'It builds itself a little taller each day.', free([gain({ materials: 4, energy: 1 })]), free([{ op: 'gainPer', pile: { materials: 2 }, per: 'facility' }]), { kind: 'discount', category: 'project', amount: 1 }],
  ],
  research: [
    ['Field Laboratory', 'Science, under canvas.', free([gain({ knowledge: 2 })]), free([gain({ knowledge: 4 })]), { kind: 'actionBonus', action: 'P4', pile: { knowledge: 1 } }],
    ['Observatory', 'Watching the old stars return.', free([gain({ knowledge: 2, energy: 1 })]), free([gain({ knowledge: 4, energy: 1 })]), { kind: 'actionBonus', action: 'P2', pile: { knowledge: 1 } }],
    ['Archive Vault', 'Every surviving word, indexed.', free([gain({ knowledge: 3 })]), free([{ op: 'gainPer', pile: { knowledge: 1 }, per: 'artifact' }]), { kind: 'discount', category: 'technology', amount: 1 }],
    ['Analytical Institute', 'Questions in, answers out.', free([gain({ knowledge: 3 })]), free([gain({ knowledge: 5 })]), { kind: 'actionBonus', action: 'M1', pile: { knowledge: 1 } }],
    ['Particle Hall', 'Collisions at the edge of time.', { cost: { energy: 1 }, effects: [gain({ knowledge: 4 })] }, { cost: { energy: 1 }, effects: [gain({ knowledge: 6, tf: 1 })] }, { kind: 'discount', category: 'project', amount: 1 }],
    ['Chrono-Library', 'Books that have not been written yet.', free([gain({ knowledge: 3, credits: 1 })]), free([gain({ knowledge: 4 }), { op: 'lp', amount: 1 }]), { kind: 'actionBonus', action: 'P4', pile: { credits: 1 } }],
  ],
  power: [
    ['Windmill Array', 'The wind does not care what era it is.', free([gain({ energy: 3 })]), free([gain({ energy: 5 })]), { kind: 'actionBonus', action: 'M2', pile: { energy: 1 } }],
    ['Coal Reclaimer', 'Old fire, cleaner smoke.', free([gain({ energy: 3, materials: 1 })]), free([gain({ energy: 5, materials: 1 })]), { kind: 'actionBonus', action: 'P3', pile: { energy: 1 } }],
    ['Hydro Dam', 'A river, persuaded.', free([gain({ energy: 4 })]), free([gain({ energy: 6 })]), { kind: 'discount', category: 'facility', amount: 1 }],
    ['Solar Field', 'Acres of patient glass.', free([gain({ energy: 3, credits: 1 })]), free([gain({ energy: 5, credits: 1 })]), { kind: 'actionBonus', action: 'M3', pile: { energy: 1 } }],
    ['Fusion Reactor', 'Contained, mostly.', free([gain({ energy: 5, tf: 1 })]), free([gain({ energy: 8, tf: 1 })]), { kind: 'actionBonus', action: 'F', pile: { energy: 1 } }],
    ['Temporal Capacitor', 'Stores energy borrowed from tomorrow.', free([gain({ energy: 4 })]), free([gain({ energy: 5 }), { op: 'cleanseWheels', amount: 2 }]), { kind: 'actionBonus', action: 'P2', pile: { energy: 1 } }],
  ],
  engineering: [
    ['Workshop', 'Benches, vices, ideas.', free([gain({ materials: 1, energy: 1 }), { op: 'cleanseWheels', amount: 1 }]), free([gain({ materials: 2, energy: 2 })]), { kind: 'actionBonus', action: 'P3', pile: { energy: 1 } }],
    ['Guild Hall', 'Where crafts become professions.', free([gain({ credits: 3 })]), free([gain({ credits: 5 })]), { kind: 'actionBonus', action: 'M5', pile: { credits: 1 } }],
    ['Drafting Bureau', 'Every bridge begins as a line.', free([gain({ knowledge: 1, credits: 2 })]), free([gain({ knowledge: 2, credits: 3 })]), { kind: 'discount', category: 'facility', amount: 1 }],
    ['Academy', 'The next generation, trained early.', free([gain({ credits: 2, knowledge: 1 })]), free([gain({ credits: 3, knowledge: 2 })]), { kind: 'actionBonus', action: 'M5', pile: { credits: 1 } }],
    ['Patent Office', 'Every idea, owned.', free([gain({ credits: 4 })]), free([{ op: 'gainPer', pile: { credits: 1 }, per: 'technology' }]), { kind: 'discount', category: 'technology', amount: 1 }], // RD-101: no max
    ['Causal Engineering Corps', 'They repair the past as they build the future.', free([{ op: 'cleanseWheels', amount: 3 }]), free([{ op: 'cleanseWheels', amount: 3 }, { op: 'removeTf', amount: 2 }]), { kind: 'actionBonus', action: 'P5', pile: { materials: 1 } }],
  ],
  // RD-90: Institutional returns — Credits, Legacy and repair of the timeline.
  institutional: [
    ['Town Registry', 'Every citizen, every century.', free([gain({ credits: 3 })]), free([gain({ credits: 4 }), { op: 'lp', amount: 1 }]), { kind: 'actionBonus', action: 'M3', pile: { credits: 1 } }],
    ['Public Library', 'Open to all eras.', free([gain({ knowledge: 2, credits: 1 })]), free([gain({ knowledge: 3, credits: 2 })]), { kind: 'actionBonus', action: 'M1', pile: { credits: 1 } }],
    ['Trade Exchange', 'Prices quoted in three timelines.', free([gain({ credits: 2, materials: 1 })]), free([{ op: 'gainPer', pile: { credits: 1 }, per: 'facility' }]), { kind: 'actionBonus', action: 'P5', pile: { credits: 1 } }],
    ['Council Chamber', 'Where the eras negotiate.', free([gain({ credits: 1 }), { op: 'cleanseWheels', amount: 1 }]), free([gain({ credits: 1 }), { op: 'removeTf', amount: 2 }]), { kind: 'actionBonus', action: 'M5', pile: { knowledge: 1 } }],
    ['University', 'Tomorrow\'s scholars, taught by yesterday\'s.', free([gain({ knowledge: 3 })]), free([gain({ knowledge: 3 }), { op: 'lp', amount: 1 }]), { kind: 'discount', category: 'project', amount: 1 }],
    ['Hall of Restoration', 'The mended timeline, on display.', free([{ op: 'removeTf', amount: 1 }, gain({ credits: 2 })]), free([{ op: 'removeTf', amount: 2 }, { op: 'lp', amount: 2 }]), { kind: 'actionBonus', action: 'F', pile: { credits: 1 } }],
  ],
};

export const FACILITIES: FacilityCard[] = FACILITY_TYPES.flatMap((type, ti) =>
  FACILITY_SPECS[type].map(([name, flavor, level1, level2, advanced], k) => ({
    id: id('FAC', ti * 6 + k + 1),
    category: 'facility' as const,
    type,
    name,
    flavor,
    requires: FACILITY_REQUIRES[type][k]!.map((i) => TECHNOLOGY_TYPES[i]!),
    cost: cardCost(FACILITY_COST[tierOf(k)]),
    // RD-100: LP for 1 / 2 / 3 required Technologies — operating Level I 1 / 2 / 3, upgrading 1 / 2 / 3,
    // operating Level II 3 / 4 / 5.
    level1: { ...level1, effects: [...level1.effects, { op: 'lp' as const, amount: tierOf(k) }] },
    upgradeCost: cardCost(UPGRADE_COST[tierOf(k)]),
    upgradeEffects: [{ op: 'lp' as const, amount: tierOf(k) }],
    level2: { ...level2, effects: [...level2.effects, { op: 'lp' as const, amount: tierOf(k) + 2 }] },
    advanced,
  })),
);

// ── PROJECTS ────────────────────────────────────────────────────────────────
/**
 * Required Facility types per card (indices into FACILITY_TYPES: production, research, power, engineering,
 * institutional). RD-90 (designer ruling 2026-12-05): every lower type is required 12 times — twice alone, and in every pair and
 * every triple exactly once (the RD-30 design over five types). Each own type takes two single, two pair and two
 * triple requirements, following one cyclic pattern.
 */
const PROJECT_REQUIRES: Record<ProjectType, number[][]> = {
  mechanical: [[0], [1], [2, 3], [1, 4], [2, 3, 4], [1, 3, 4]],
  quantum: [[1], [2], [3, 4], [0, 2], [0, 3, 4], [0, 2, 4]],
  temporal: [[2], [3], [0, 4], [1, 3], [0, 1, 4], [0, 1, 3]],
  biological: [[3], [4], [0, 1], [2, 4], [0, 1, 2], [1, 2, 4]],
  structural: [[4], [0], [1, 2], [0, 3], [1, 2, 3], [0, 2, 3]],
};

/**
 * RD-100 (designer ruling 2026-12-06): a Project's Legacy Points are earned stage by stage — 7 LP as 1 / 2 / 4,
 * 10 LP as 2 / 3 / 5, 14 LP as 3 / 4 / 7 — and a development stage only pays its cost and gains those LP.
 * Temporal Restoration is still gained on completion.
 */
const STAGE_LP: Record<1 | 2 | 3, [number, number, number]> = { 1: [1, 2, 4], 2: [2, 3, 5], 3: [3, 4, 7] };
const PROJECT_TR: Record<1 | 2 | 3, number> = { 1: 1, 2: 2, 3: 3 };
const lpFx = (amount: number): Effect[] => [{ op: 'lp', amount }];

const STAGE_COST: Record<ProjectType, Record<1 | 2 | 3, [PileSpec, PileSpec, PileSpec]>> = {
  mechanical: {
    1: [{ knowledge: 2 }, { materials: 2, energy: 1 }, { credits: 2, materials: 1 }],
    2: [{ knowledge: 3 }, { materials: 3, energy: 1 }, { credits: 3, materials: 1 }],
    3: [{ knowledge: 3, energy: 1 }, { materials: 4, energy: 2 }, { credits: 4, materials: 2 }],
  },
  // RD-101: TF in a stage cost is discarded from your supply (as many as you have, up to that number).
  quantum: {
    1: [{ knowledge: 3 }, { energy: 2 }, { credits: 2, knowledge: 1 }],
    2: [{ knowledge: 4, tf: 1 }, { energy: 3 }, { credits: 3, knowledge: 1 }],
    3: [{ knowledge: 5, tf: 1 }, { energy: 4, materials: 1 }, { credits: 4, knowledge: 2, tf: 1 }],
  },
  temporal: {
    1: [{ knowledge: 2, energy: 1 }, { energy: 2, tf: 1 }, { credits: 2 }],
    2: [{ knowledge: 3, energy: 1 }, { energy: 2, materials: 1, tf: 1 }, { credits: 3, knowledge: 1, tf: 1 }],
    3: [{ knowledge: 4, energy: 1, tf: 1 }, { energy: 3, materials: 1, tf: 2 }, { credits: 4, knowledge: 1, tf: 2 }],
  },
  biological: {
    1: [{ knowledge: 2, credits: 1 }, { materials: 1, energy: 1 }, { credits: 2 }],
    2: [{ knowledge: 3, credits: 1 }, { materials: 2, energy: 1 }, { credits: 3 }],
    3: [{ knowledge: 4, credits: 1 }, { materials: 2, energy: 2, tf: 1 }, { credits: 4, knowledge: 1 }],
  },
  structural: {
    1: [{ knowledge: 2 }, { materials: 3 }, { credits: 2 }],
    2: [{ knowledge: 2, credits: 1 }, { materials: 4 }, { credits: 3, energy: 1 }],
    3: [{ knowledge: 3, credits: 1 }, { materials: 5, energy: 1 }, { credits: 4, energy: 1 }],
  },
};

const PROJECT_NAMES: Record<ProjectType, [string, string][]> = {
  mechanical: [
    ['Clockwork Aqueduct', 'Water, metered by the tick.'],
    ['Rail Restoration', 'The old lines hum again.'],
    ['Automaton Workforce', 'Hands that do not tire.'],
    ['Great Gearworks', 'The city runs on one machine.'],
    ['Iron Lighthouse', 'A beam across three eras.'],
    ['Perpetual Mill', 'It has not stopped since it started.'],
  ],
  quantum: [
    ['Entanglement Network', 'Messages that arrive as they leave.'],
    ['Probability Forecast', 'Tomorrow, with error bars.'],
    ['Superposition Archive', 'Every version of every record.'],
    ['Quantum Bridge', 'A crossing that is also not a crossing.'],
    ['Coherence Shield', 'The timeline, held together.'],
    ['Many-Worlds Atlas', 'Maps of the roads not taken.'],
  ],
  temporal: [
    ['Timeline Anchor', 'A fixed point to hold on to.'],
    ['Paradox Quarantine', 'Contradictions, contained.'],
    ['Epoch Mapping', 'Every era, charted.'],
    ['Chronal Stabilizer', 'The wobble, dampened.'],
    ['Era Convergence', 'Past, Present and Future, aligned.'],
    ['Origin Seal', 'The Fracture, closed at its source.'],
  ],
  biological: [
    ['Seedbank Revival', 'The old harvests, regrown.'],
    ['Restorative Clinic', 'Medicine from every century.'],
    ['Living Canal', 'Water that cleans itself.'],
    ['Gene Library', 'Every species, catalogued.'],
    ['Verdant Arcology', 'A forest with floors.'],
    ['Biosphere Reclamation', 'The planet, breathing again.'],
  ],
  structural: [
    ['Bridge of Eras', 'It spans more than a river.'],
    ['Restored Citadel', 'Walls that remember.'],
    ['Skyline Foundation', 'Built deep, to stand long.'],
    ['Grand Concourse', 'Every road leads here.'],
    ['Tower of Hours', 'Its floors are numbered in years.'],
    ['Cornerstone Accord', 'The first stone of a mended world.'],
  ],
};

export const PROJECTS: ProjectCard[] = PROJECT_TYPES.flatMap((type, ti) =>
  PROJECT_NAMES[type].map(([name, flavor], k) => {
    const tier = tierOf(k);
    const [research, implementation, completion] = STAGE_COST[type][tier].map(cardCost) as [PileSpec, PileSpec, PileSpec];
    const [lp1, lp2, lp3] = STAGE_LP[tier];
    return {
      id: id('PRJ', ti * 6 + k + 1),
      category: 'project' as const,
      type,
      name,
      flavor,
      requires: PROJECT_REQUIRES[type][k]!.map((i) => FACILITY_TYPES[i]!),
      initiation: [], // RD-101: the Temporal Level-3 initiation +1 TF is removed
      stages: {
        research: { cost: research, effects: lpFx(lp1) },
        implementation: { cost: implementation, effects: lpFx(lp2) },
        completion: { cost: completion, effects: lpFx(lp3) },
      },
      lp: lp1 + lp2 + lp3,
      tr: PROJECT_TR[tier],
    };
  }),
);

// ── Lookup ──────────────────────────────────────────────────────────────────
export const ALL_CARDS: readonly Card[] = [
  ...ARTIFACTS,
  ...TECHNOLOGIES,
  ...FACILITIES,
  ...PROJECTS,
  ...MASTERIES,
  ...ACHIEVEMENTS,
  ...AGENDAS,
  ...ENHANCEMENTS,
];
export { ACHIEVEMENTS, AGENDAS, ENHANCEMENTS, MASTERIES };
const CARD_BY_ID = new Map<string, Card>(ALL_CARDS.map((c) => [c.id, c]));

export function getCard(cardId: string): Card {
  const c = CARD_BY_ID.get(cardId);
  if (!c) throw new Error(`Unknown card ${cardId}`);
  return c;
}
export const getArtifact = (cid: string) => getCard(cid) as ArtifactCard;
export const getTechnology = (cid: string) => getCard(cid) as TechnologyCard;
export const getFacility = (cid: string) => getCard(cid) as FacilityCard;
export const getProject = (cid: string) => getCard(cid) as ProjectCard;
export const getMastery = (cid: string) => getCard(cid) as MasteryCard;
export const getAchievement = (cid: string) => getCard(cid) as AchievementCard;
export const getAgenda = (cid: string) => getCard(cid) as AgendaCard;
export const getEnhancement = (cid: string) => getCard(cid) as EnhancementCard;
