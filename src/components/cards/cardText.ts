import { SEGMENTS } from '../../game/data/board';
import type { ActionId } from '../../game/types/board';
import type {
  AgendaScoring,
  Condition,
  Effect,
  EnhancementEffect,
  MasteryCard,
  MasteryHook,
  Metric,
  Passive,
  PileSpec,
} from '../../game/types/cards';
import { PILE_KEYS } from '../../game/types/resources';
import { ARTIFACT_TYPES, FACILITY_TYPES, PROJECT_TYPES, TECHNOLOGY_TYPES } from '../../game/types/cards';

/** The full action name printed on the board (cards never show sector IDs like M1 or P2). */
export function actionTitle(action: ActionId): string {
  if (action === 'F') return 'Future Project';
  return SEGMENTS.find((s) => s.actionId === action)?.name ?? action;
}

const SHORT: Record<string, string> = { materials: 'M', knowledge: 'K', credits: 'C', energy: 'E', tf: 'TF' };
const CATEGORY_PLURAL: Record<string, string> = {
  artifact: 'Artifact',
  technology: 'Technology',
  facility: 'Facility',
  project: 'Project',
  mastery: 'Mastery',
};
const MECH: Record<string, string> = { gate: 'Gate wheel', profession: 'Profession wheel', future: 'Future ring' };
const PROF: Record<string, string> = {
  explorer: 'Explorer',
  engineer: 'Engineer',
  scientist: 'Scientist',
  architect: 'Architect',
  chronomancer: 'Chronomancer',
};

/** Gains: one green ▲ before the whole group of amounts (rendered by IconText). */
export function gainText(p: PileSpec): string {
  const parts = PILE_KEYS.filter((k) => (p[k] ?? 0) !== 0).map((k) => `${p[k]}${k === 'tf' ? ' TF' : SHORT[k]}`);
  return parts.length ? `▲${parts.join(' ')}` : 'nothing';
}

export function pileText(p: PileSpec): string {
  const parts = PILE_KEYS.filter((k) => (p[k] ?? 0) !== 0).map((k) => `${p[k]}${SHORT[k]}`);
  return parts.length ? parts.join(' ') : 'free';
}

export function effectText(e: Effect): string {
  switch (e.op) {
    case 'gain': {
      const res = { ...e.pile, tf: 0 };
      const tf = e.pile.tf ?? 0;
      const r = pileText(res);
      return r === 'free' && !tf ? 'nothing' : gainText(e.pile);
    }
    case 'removeTf':
      return `▼${e.amount} TF`;
    case 'cleanseWheels':
      return `cleanse ${e.amount} wheel TF`;
    case 'lp':
      return `▲${e.amount} LP`;
    case 'tr':
      return `▲${e.amount} TR`;
    case 'gainPer':
      return `${gainText(e.pile)} per ${CATEGORY_PLURAL[e.per]}${e.max !== undefined ? ` (max ${e.max})` : ''}`;
    case 'rechargeMastery':
      return `+${e.amount} charge on each other Mastery`;
    case 'tfToLp':
      return `discard up to ${e.max} TF: ▲1 LP each`;
  }
}

/** A plain group of amounts behind one arrow, e.g. "▲1C 1E" or "▼2 TF". */
const GROUP = /^([▲▼])(\d+(?:[MKCE]| TF| LP| TR))( \d+(?:[MKCE]| TF| LP| TR))*$/;

/** Effects in a row; neighbouring gains (or payments) share one arrow: "▲1 LP 1C 1E". */
export const effectsText = (es: Effect[]): string => {
  if (!es.length) return '—';
  const out: string[] = [];
  for (const t of es.map(effectText)) {
    const prev = out[out.length - 1];
    const a = prev?.match(GROUP);
    const b = t.match(GROUP);
    if (a && b && a[1] === b[1]) out[out.length - 1] = `${prev} ${t.slice(1)}`;
    else out.push(t);
  }
  return out.join(', ');
};

export function passiveText(p: Passive): string {
  switch (p.kind) {
    case 'actionBonus':
      return `${actionTitle(p.action)}: also ${gainText(p.pile)}`;
    case 'returnBonus':
      return `${PROF[p.profession]} returning to its track: also ${gainText(p.pile)}`;
    case 'freeNotch':
      return `${MECH[p.mechanism]}: first paid notch each turn is free`;
    case 'discount':
      return `${CATEGORY_PLURAL[p.category]} costs −${p.amount}`;
    case 'tfShield':
      return 'Ignore Fractures printed on crowded spaces';
    case 'exchange': {
      // RD-101: icons, not letters ("1M → 1C").
      const better = (p.give === 'materials' || p.give === 'knowledge') && p.get === 'credits';
      return `Exchange: 1${SHORT[p.give]} → 1${SHORT[p.get]}${better ? ' (instead of 2)' : ''}, any time on your turn`;
    }
    case 'cardSpotBonus':
      return `${PROF[p.profession]} taking a card spot in your Lab: also ${gainText(p.pile)}`;
    case 'cardSpotDiscount':
      return `Card spots in your Lab cost ${p.amount} resource less`;
    case 'collectBonus':
      return `Collecting your ${MECH[p.mechanism]} sector: also ${gainText(p.pile)}`;
    case 'collectNext':
      return `Collecting your ${MECH[p.mechanism]} sector: also collect the next sector`;
    case 'deployBonus':
      return `A worker leaving your return track: ${gainText(p.pile)}`;
    case 'capacity':
      return {
        hand: `Your hand holds ${p.amount} more card`,
        agendas: `You may hold ${p.amount} more Agenda`,
        masteryCharges: `Your Masteries hold ${p.amount} more charge`,
        artifactDraw: `Excavation: see ${p.amount} more Artifact`,
        masteryDraw: `Temporal Anomaly: see ${p.amount} more Mastery`,
        projectDraw: `Future: see ${p.amount} more Project`,
      }[p.what];
  }
}

// ── Phase 4 ─────────────────────────────────────────────────────────────────
export function hookText(h: MasteryHook): string {
  switch (h.kind) {
    case 'freeNotch':
      return `${MECH[h.mechanism]}: one paid notch is free`;
    case 'actionBonus':
      return `${actionTitle(h.action)}: also ${gainText(h.pile)}`;
    case 'returnBonus':
      return `${PROF[h.profession]} returning to its track: also ${gainText(h.pile)}`;
    case 'shieldSpaceTf':
      return 'When a crowded space would give you TF: prevent it';
    case 'absorbCollectedTf':
      return `When you collect machine TF: discard up to ${h.amount}`;
    case 'onProjectComplete':
      return `When you complete a Project: ${effectsText(h.effects)}`;
    case 'onPass':
      return `When you pass: ${effectsText(h.effects)}`;
    case 'onDeploy':
      return `When a worker leaves the Lab for the Past: ${effectsText(h.effects)}`;
    case 'onReturn':
      return `When a worker returns from the Future: ${effectsText(h.effects)}`;
  }
}

export const masteryText = (m: MasteryCard): string => (m.hook ? hookText(m.hook) : effectsText(m.effects ?? []));

const METRIC: Record<Metric['m'], string> = {
  owned: '',
  distinctTypes: '',
  ofType: '',
  facilitiesLevel2: 'Level II Facilities',
  projectsCompleted: 'completed Projects',
  projectsAtStage: '',
  completedOfDiscipline: '',
  completedDisciplines: 'disciplines with a completed Project',
  workers: 'workers',
  maxOfProfession: 'workers of one profession',
  tf: 'personal TF',
  resources: 'resources in stock',
  chargedMasteries: 'charged Masteries',
  cardSpotsOccupied: 'occupied Lab card spots',
};

export function metricText(m: Metric): string {
  switch (m.m) {
    case 'owned':
      return m.category === 'enhancement' ? 'installed Enhancements' : `${CATEGORY_PLURAL[m.category] ?? m.category}s`.replace('ys', 'ies');
    case 'distinctTypes':
      return `different ${CATEGORY_PLURAL[m.category]} types`;
    case 'ofType':
      return `${m.type} ${CATEGORY_PLURAL[m.category]}s`.replace('ys', 'ies');
    case 'projectsAtStage':
      return `Projects ${m.stage === 2 ? 'Researched' : 'Implemented'} or further`;
    case 'completedOfDiscipline':
      return `completed ${m.discipline} Projects`;
    default:
      return METRIC[m.m];
  }
}

// ── Plain-language goals (Achievements and Agendas): no maths signs, just what to do ──
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const NAME: Record<string, [string, string]> = {
  artifact: ['Artifact', 'Artifacts'],
  technology: ['Technology', 'Technologies'],
  facility: ['Facility', 'Facilities'],
  project: ['Project', 'Projects'],
  mastery: ['Temporal Mastery', 'Temporal Masteries'],
  enhancement: ['Wheel Enhancement', 'Wheel Enhancements'],
};
const typeName = (t: string) => cap(t);

/** "at least 2 Artifacts" style goal for one condition, as a short instruction. */
function goalText(c: Condition): string {
  const n = c.value;
  const m = c.metric;
  const atMost = c.op === '<=';
  const count = (one: string, many: string) => (atMost ? `no more than ${n} ${plural(n, one, many)}` : `at least ${n} ${plural(n, one, many)}`);
  switch (m.m) {
    case 'owned': {
      const [one, many] = NAME[m.category] ?? [m.category, m.category];
      if (m.category === 'enhancement') return `Install ${count(one, many)}`;
      if (m.category === 'project') return `Start ${count(one, many)}`;
      return `Own ${count(one, many)}`;
    }
    case 'distinctTypes': {
      const [one, many] = NAME[m.category]!;
      // RD-90: five types of each (Artifacts lost Maps; Facilities gained Institutional).
      const all = { artifact: ARTIFACT_TYPES.length, technology: TECHNOLOGY_TYPES.length, facility: FACILITY_TYPES.length }[m.category];
      if (!atMost && n >= all) return `Own ${/^[AEIOU]/.test(one) ? "an" : "a"} ${one} of every type (all ${all})`;
      return `Own ${many} of ${atMost ? 'no more than' : 'at least'} ${n} different ${plural(n, 'type', 'types')}`;
    }
    case 'ofType': {
      const [one, many] = NAME[m.category]!;
      return `Own ${count(`${typeName(m.type)} ${one}`, `${typeName(m.type)} ${many}`)}`;
    }
    case 'facilitiesLevel2':
      return `Upgrade ${count('Facility', 'Facilities')} to Level II`;
    case 'projectsCompleted':
      return `Complete ${count('Project', 'Projects')}`;
    case 'projectsAtStage':
      return `Bring ${count('Project', 'Projects')} to ${m.stage === 2 ? 'Research' : 'Implementation'} or further`;
    case 'completedOfDiscipline':
      return `Complete ${count(`${typeName(m.discipline)} Project`, `${typeName(m.discipline)} Projects`)}`;
    case 'completedDisciplines':
      // RD-90: five Project types (Biological and Structural were added).
      return n >= PROJECT_TYPES.length ? `Complete a Project of each type (all ${PROJECT_TYPES.length})` : `Complete Projects of at least ${n} different types`;
    case 'workers':
      return atMost ? `Keep your team to ${n} workers or fewer` : `Have at least ${n} workers`;
    case 'maxOfProfession':
      return `Have at least ${n} workers of the same profession`;
    case 'tf':
      if (atMost) return n === 0 ? 'Have no Fractures (TF)' : `Have no more than ${n} ${plural(n, 'Fracture', 'Fractures')} (TF)`;
      return `Have at least ${n} Fractures (TF)`;
    case 'resources':
      return `Hold at least ${n} resources in total`;
    case 'chargedMasteries':
      return `Have at least ${n} ${plural(n, 'Mastery', 'Masteries')} with charges left`;
    case 'cardSpotsOccupied':
      return `Keep workers on at least ${n} card spots in your Lab`;
  }
}

/** All conditions of an Achievement or Agenda as one plain sentence. */
export const conditionsText = (cs: Condition[]): string => {
  const parts = cs.map(goalText);
  const low = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
  const rest = parts.slice(1).map(low);
  const joined = rest.length ? `${[parts[0]!, ...rest.slice(0, -1)].join(', ')} and ${rest[rest.length - 1]}` : parts[0] ?? '';
  return `${joined}.`;
};
export const conditionText = (c: Condition): string => `${goalText(c)}.`;

/** "each … you own" phrase for the per-item Agendas. */
function eachText(m: Metric): string {
  switch (m.m) {
    case 'owned': {
      const [one] = NAME[m.category] ?? [m.category];
      return m.category === 'enhancement' ? `each ${one} you install` : `each ${one} you own`;
    }
    case 'distinctTypes':
      return `each different ${NAME[m.category]![0]} type you own`;
    case 'ofType':
      return `each ${typeName(m.type)} ${NAME[m.category]![0]} you own`;
    case 'facilitiesLevel2':
      return 'each Facility you upgrade to Level II';
    case 'projectsCompleted':
      return 'each Project you complete';
    case 'projectsAtStage':
      return `each Project at ${m.stage === 2 ? 'Research' : 'Implementation'} or further`;
    case 'completedOfDiscipline':
      return `each ${typeName(m.discipline)} Project you complete`;
    case 'resources':
      return 'each resource you hold at the end';
    case 'workers':
      return 'each worker you have';
    default:
      return `each ${metricText(m).replace(/s$/, '')}`;
  }
}

export function agendaText(s: AgendaScoring): string {
  if (s.kind === 'threshold') return `${s.lp} LP: ${conditionsText(s.requires)}`;
  return `${s.lpEach} LP for ${eachText(s.metric)}${s.max !== undefined ? `, max ${s.max} LP` : ''}.`;
}

export function enhancementText(e: EnhancementEffect): string {
  switch (e.kind) {
    case 'adjacentGates':
      return 'Deploy also through both neighbouring Gates';
    case 'alsoAllow':
      return `${PROF[e.profession]}s may also deploy`;
    case 'collectBonus':
      return `Collecting here also gives ${gainText(e.pile)}`;
    case 'freeLeave':
      return 'Turning away from this sector costs nothing';
    case 'tfGuard':
      return 'Pass Fractures never land on this sector';
    case 'scienceDiscount':
      return `Research / build / develop costs −${e.amount}`;
    case 'deployBonus':
      return `Deploying a worker gives ${gainText(e.pile)}`;
    case 'actionBonus':
      return `${actionTitle(e.action)}: also ${gainText(e.pile)}`;
    case 'tile': {
      const sym = e.symbols.map((x) => SYMBOL[x] ?? x).join(' | ');
      const gain = e.gain?.pile
        ? gainText(e.gain.pile)
        : e.gain?.removeTf
          ? `▼${e.gain.removeTf} TF`
          : e.gain?.choice === 'artifactOrMastery'
            ? 'gain 1 Artifact or Mastery'
            : e.gain?.choice === 'anyResource'
              ? 'gain 1 resource of any type'
              : null;
      return e.symbols.length > 1 ? `Use ${sym}${gain ? `; ${gain}` : ''}` : `${sym}: ${gain}`;
    }
  }
}

const SYMBOL: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', origin: '⊙', // RD-91: ⊙ tiles
  explorer: 'Explorer', engineer: 'Engineer', scientist: 'Scientist', architect: 'Architect', chronomancer: 'Chronomancer',
};
