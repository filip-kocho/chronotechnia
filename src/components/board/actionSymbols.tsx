import { PROJECT_DECK_OF } from '../../game/types/cards';
import { Circle, Hexagon, Square, type LucideIcon } from 'lucide-react';
import { ACTIONS, getSpace } from '../../game/data/board';
import type { RuleConfig } from '../../game/rules/config';
import type { ActionId, SegmentDef, Specialization, WorkerSpaceDef } from '../../game/types/board';
import { CATEGORY_COLOR, CATEGORY_ICON, TYPE_ICON } from '../cards/cardIcons';
import { GAIN_COLOR, PAY_COLOR, RESOURCE_COLOR, RESOURCE_ICON, FractureIcon, TriangleMark } from '../ui/icons';

/** Main symbol of each action (rules table). */
export const ACTION_SYMBOL: Record<ActionId, { icon: LucideIcon; color: string }> = {
  P1: { icon: CATEGORY_ICON.artifact, color: CATEGORY_COLOR.artifact },
  P2: { icon: CATEGORY_ICON.mastery, color: CATEGORY_COLOR.mastery },
  P3: { icon: RESOURCE_ICON.materials, color: RESOURCE_COLOR.materials },
  P4: { icon: RESOURCE_ICON.knowledge, color: RESOURCE_COLOR.knowledge },
  P5: { icon: RESOURCE_ICON.energy, color: RESOURCE_COLOR.energy },
  M1: { icon: CATEGORY_ICON.technology, color: CATEGORY_COLOR.technology },
  M2: { icon: CATEGORY_ICON.facility, color: CATEGORY_COLOR.facility },
  M3: { icon: RESOURCE_ICON.credits, color: RESOURCE_COLOR.credits },
  M5: { icon: CATEGORY_ICON.agenda, color: CATEGORY_COLOR.agenda },
  F: { icon: CATEGORY_ICON.project, color: CATEGORY_COLOR.project },
};

/** Effect text of each action, as in the designer tables (RD-52, RD-53). */
export const ACTION_EFFECT: Record<ActionId, string> = {
  P1: 'Draw 3/2/1 Artifacts, keep 1',
  P2: 'Draw 3/2 Masteries, keep 1',
  P3: 'Gain 4/3/2/2 Materials and add 1 Materials to the basin; the last (hand) spot takes the whole basin — OR (spots 1–4) Acquisition: give up a Technology / Facility / Project for Examinations / Licenses / Contracts of the types it requires (none for a type you hold as a token or have in play) and 3/2/1/0 Credits',
  P4: 'Gain 4/3/2/2 Knowledge and add 1 Knowledge to the basin; the last (hand) spot takes the whole basin — OR (spots 1–4) take an Examination (one-time Artifact type) for 1/2/3/4 Credits and 1 TF',
  P5: 'Take everything in the Outpost basin (each Gate rotation adds: α Materials, β Knowledge, γ Credits, δ Energy, ⊙ a Fracture); every spot takes it (RD-83)',
  M1: 'Research a Technology; Knowledge −2/−1/0/+1 (4th spot pays 1 extra) — OR take a License (one-time Technology type) for 2/3/4/5 Credits and 1 TF',
  M2: 'Construct a Facility; Materials −2/−1/0/+1 (4th spot pays 1 extra) — OR take a Contract (one-time Facility type) for 3/4/5/6 Credits and 1 TF',
  M3: 'Gain 4/3/2/1 Credits',
  M5: 'Draw 3/2 Research Agendas and keep 1, OR recruit a worker for 3/4 Credits (primary / secondary spot)',
  F: 'Draw 3 (primary) or 1 (neutral) Projects of this type, keep 1; 0 = no draw — take 1 TF and return through Origin at once',
};

/** One piece of a sector label: text, or an inline icon. */
export type LabelPart = { text: string } | { icon: LucideIcon; color: string } | { br: true };
/** Where a label wraps when it does not fit on one line. */
const BR: LabelPart = { br: true };

const NBSP = ' ';
const t = (text: string): LabelPart => ({ text: text.replace(/ /g, NBSP) });
const res = (k: keyof typeof RESOURCE_ICON): LabelPart => ({ icon: RESOURCE_ICON[k], color: RESOURCE_COLOR[k] });
const cat = (k: keyof typeof CATEGORY_ICON): LabelPart => ({ icon: CATEGORY_ICON[k], color: CATEGORY_COLOR[k] });

function specOf(space: WorkerSpaceDef): Specialization {
  if (space.preferred) return 'preferred';
  if (space.secondary) return 'secondary';
  return 'neutral';
}

/**
 * The counter of each spot of a sector, in spot order, joined as "4/3/2/2/1". A spot's own counter
 * (RD-59) wins over the value of its specialization. With sign '−' (discounts), a negative value is
 * a surcharge and shows as "+1".
 */
/** "3/3/2/2" → "3/2": each value once, in spot order. */
const distinct = (list: string) => [...new Set(list.split('/'))].join('/');

function perSpot(seg: SegmentDef, value: (s: Specialization) => number, sign = ''): string {
  return seg.spaceIds.map((id) => {
    const sp = getSpace(id);
    const v = sp.value ?? value(specOf(sp));
    if (v === 0) return '0';
    if (sign === '−') return v > 0 ? `−${v}` : `+${-v}`;
    return `${sign}${v}`;
  }).join('/');
}

/** Gain / cost marks in the labels (designer request 2026-12-04): green ▲ before what you gain, red ▼ before what you pay. */
const UpMark = ((p: object) => <TriangleMark up {...p} />) as unknown as LucideIcon;
const DownMark = ((p: object) => <TriangleMark up={false} {...p} />) as unknown as LucideIcon;
const UP: LabelPart = { icon: UpMark, color: GAIN_COLOR };
const DOWN: LabelPart = { icon: DownMark, color: PAY_COLOR };
const TF: LabelPart = { icon: FractureIcon as unknown as LucideIcon, color: RESOURCE_COLOR.tf };

/** RD-81: grey tokens in the tier's shape — Examination round, License hexagon, Contract square. */
const TOKEN_GREY = '#9aa3bb';
const TOKEN_SHAPE = { examine: Circle, license: Hexagon, contract: Square } as const;
const token = (how: keyof typeof TOKEN_SHAPE): LabelPart => ({ icon: TOKEN_SHAPE[how], color: TOKEN_GREY });
/** Spots 1–4 of a sector (Past sectors: without the hand spot). */
const tokenSpots = (seg: SegmentDef) => seg.spaceIds.map(getSpace).filter((sp) => !sp.takeBasin);

/** The token part of a label: " / WORD ● ▼2/3/4/5 ¢ ▲1 TF" with the price of each spot (RD-84 / RD-85). */
function tokenParts(seg: SegmentDef, config: RuleConfig, word: string, how: keyof typeof TOKEN_SHAPE, discount: (sp: WorkerSpaceDef) => number): LabelPart[] {
  if (!config.typeTokens) return [];
  const prices = tokenSpots(seg).map((sp) => Math.max(0, config.typeTokenCosts[how] - discount(sp))).join('/');
  return [BR, t(` / ${word} `), token(how), t(' '), DOWN, t(`${prices} `), res('credits'), t(' '), UP, t('1'), TF];
}
const marketDiscount = (config: RuleConfig) => (sp: WorkerSpaceDef) => sp.value ?? config.marketDiscount[specOf(sp)];

/** RD-86: " / ACQUIRE ▼ Technology / Facility / Project ▲ its required types as ○ / ⬡ / □ tokens and 3/2/1/0 ¢". */
function acquireParts(seg: SegmentDef, config: RuleConfig): LabelPart[] {
  if (!config.typeTokens) return [];
  const credits = tokenSpots(seg).map((sp) => Math.max(0, 4 - sp.index)).join('/');
  return [BR, t(' / ACQUIRE '), DOWN, cat('technology'), cat('facility'), cat('project'), t(' '), UP, token('examine'), token('license'), token('contract'), t(` ${credits} `), res('credits')];
}

/**
 * The action written on a sector, after its name: a short action word, its symbol and the
 * capacity per spot (designer list, 2026-11-28). `spaceIds` narrows a shared sector (F1-A / F1-B).
 */
export function actionLabelParts(seg: SegmentDef, config: RuleConfig, spaceIds = seg.spaceIds): LabelPart[] {
  const s = { ...seg, spaceIds };
  const def = ACTIONS[seg.actionId];
  const draws = (sp: Specialization) => (def.kind === 'card' && def.draws ? def.draws[sp] : 1);
  switch (seg.actionId) {
    case 'P1': return [t(': '), UP, t('ARTIFACT '), cat('artifact'), t(` (${perSpot(s, draws)}→1)`)];
    case 'P2': return [t(': '), UP, t('MASTERY '), cat('mastery'), t(` (${perSpot(s, draws)}→1)`)];
    case 'P3':
    case 'P4': {
      const r = seg.actionId === 'P3' ? 'materials' : 'knowledge';
      // RD-73: the last value is the hand spot (0 = it takes the basin instead); each use adds 1 to the basin.
      // RD-85: … / ACQUIRE (Material Recovery) or EXAMINATION (Ancient Archives) on spots 1–4.
      const alt = seg.actionId === 'P3' ? acquireParts(s, config) : tokenParts(s, config, 'EXAMINATION', 'examine', (sp) => 3 - sp.index);
      return [t(': GAIN '), UP, t(`${perSpot(s, (sp) => (def.kind === 'gain' ? def.amounts[sp] : 0))} `), res(r), t(' · +1 '), res(r), t(' → BASIN'), ...alt];
    }
    // RD-72: TAKE ALL from the basin, filled by α→Materials β→Knowledge γ→Credits δ→Energy ⊙→TF.
    case 'P5':
      return [t(': '), UP, t('TAKE ALL α→'), res('materials'), t(' β→'), res('knowledge'), t(' γ→'), res('credits'), t(' δ→'), res('energy'), t(' ⊙→'), { icon: FractureIcon as unknown as LucideIcon, color: RESOURCE_COLOR.tf }];
    // Discounts / surcharges are drawn on the spots themselves (green ↑ / red ↓ icons).
    // RD-81 / RD-84: … / LICENSE (grey hexagon token) or CONTRACT (grey square token) 2/3/4/5 Credits and 1 TF.
    case 'M1': return [t(': '), UP, t('TECHNOLOGY '), cat('technology'), ...tokenParts(s, config, 'LICENSE', 'license', marketDiscount(config))];
    case 'M2': return [t(': '), UP, t('BUILD '), cat('facility'), ...tokenParts(s, config, 'CONTRACT', 'contract', marketDiscount(config))];
    case 'M3': return [t(': GAIN '), UP, t(`${perSpot(s, (sp) => (def.kind === 'gain' ? def.amounts[sp] : 0))} `), res('credits')];
    // RD-69: Scientific Council — an Agenda OR a recruit.
    // RD-70: primary / secondary spots only, so each value is listed once: (3/2→1) and 3/4.
    case 'M5': return [t(': '), UP, t('AGENDA '), cat('agenda'), t(` (${distinct(perSpot(s, draws))}→1) `), BR, t('OR '), UP, t('RECRUIT '), DOWN, t(`${distinct(perSpot(s, (sp) => config.recruitment[sp].cost.credits))} `), res('credits')];
    case 'F': {
      // RD-97 / RD-98: the mixed sector — BIOLOGICAL ▲ icon / STRUCTURAL ▲ icon / MECHANICAL ▲ icon PROJECT (3/0→1).
      const kinds = [...new Set(spaceIds.map((id) => getSpace(id).discipline).filter((d): d is NonNullable<typeof d> => !!d))];
      if (kinds.length > 1) {
        const parts: LabelPart[] = [];
        kinds.forEach((d, i) => {
          const deck = PROJECT_DECK_OF[d];
          parts.push(t(`${i ? ' / ' : ''}${deck.toUpperCase()} `), UP, { icon: TYPE_ICON[deck] ?? CATEGORY_ICON.project, color: CATEGORY_COLOR.project });
        });
        parts.push(t(` PROJECT (${distinct(perSpot(s, draws))}→1)`));
        return parts;
      }
      const discipline = getSpace(spaceIds[0]!).discipline;
      const icon = (discipline && TYPE_ICON[PROJECT_DECK_OF[discipline]]) || CATEGORY_ICON.project;
      // Each draw value once — Quantum / Temporal (3/0→1) (RD-98).
      return [t(': '), UP, { icon, color: CATEGORY_COLOR.project }, t(` (${distinct(perSpot(s, draws))}→1)`)];
    }
  }
}
