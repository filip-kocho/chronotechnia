import { describe, expect, it } from 'vitest';
import { ACTIONS, SEGMENTS, SPACES, getSpace } from '../data/board';
import { TECHNOLOGIES } from '../data/cards';
import { createGame } from '../engine/GameEngine';
import { researchCost } from '../engine/ScientificDependencyEngine';
import type { Timeline } from '../types/board';

const count = (tl: Timeline) => SPACES.filter((s) => s.timeline === tl).length;

describe('main board geometry (baseline 25/15/5)', () => {
  it('has 20 Past, 16 Present and 8 Future worker spaces (RD-59, RD-68, RD-69, RD-98)', () => {
    expect(count('past')).toBe(20);
    expect(count('present')).toBe(16);
    expect(count('future')).toBe(8);
  });

  it('RD-69: four Gates — Past has five segments with P1/P2 as the two halves of Alpha; Present four', () => {
    const past = SEGMENTS.filter((s) => s.timeline === 'past');
    expect(past.map((s) => s.id)).toEqual(['P1', 'P2', 'P3', 'P4', 'P5']);
    expect(past.map((s) => s.widthDeg)).toEqual([45, 45, 90, 90, 90]);
    expect(past.map((s) => s.spaceIds.length)).toEqual([3, 2, 5, 5, 5]);
    expect(getSpace('P1.1').baseGate).toBe(0);
    expect(getSpace('P2.2').baseGate).toBe(0);
    expect(getSpace('P3.5').baseGate).toBe(1);
    expect(getSpace('P5.1').baseGate).toBe(3);
    const present = SEGMENTS.filter((s) => s.timeline === 'present');
    expect(present.map((s) => s.id)).toEqual(['M1', 'M2', 'M3', 'M5']);
    expect(present.map((s) => s.widthDeg)).toEqual([90, 90, 90, 90]);
  });

  it('every ring covers exactly 360°', () => {
    for (const tl of ['past', 'present', 'future'] as const) {
      const total = SEGMENTS.filter((s) => s.timeline === tl).reduce((a, s) => a + s.widthDeg, 0);
      expect(total).toBe(360);
    }
  });

  it('RD-97: Biological / Structural / Mechanical share one half-ring sector; the worker placed picks the Project type', () => {
    const future = SEGMENTS.filter((s) => s.timeline === 'future');
    expect(future.map((s) => [s.name, s.widthDeg])).toEqual([
      ['Biological / Structural / Mechanical Project', 180], ['Quantum Project', 90], ['Temporal Project', 90],
    ]);
    const spots = SPACES.filter((s) => s.timeline === 'future').map((s) => [s.discipline, s.preferred ?? 'N', s.baseGate]);
    expect(spots).toEqual([
      ['biological', 'explorer', 3], ['structural', 'architect', 3], ['mechanical', 'engineer', 0], ['mechanical', 'N', 0], // the columns they had (RD-90); RD-98 neutral spot
      ['quantum', 'scientist', 1], ['quantum', 'N', 1], // RD-98: the middle spot is gone
      ['temporal', 'chronomancer', 2], ['temporal', 'N', 2],
    ]);
  });

  it('RD-92: every profession has exactly one spot in the Future ring', () => {
    const profs = SPACES.filter((s) => s.timeline === 'future').map((s) => s.preferred ?? s.secondary).filter(Boolean).sort();
    expect(profs).toEqual(['architect', 'chronomancer', 'engineer', 'explorer', 'scientist']);
  });

  it('worker spots match the designer table (RD-52)', () => {
    // Profession = marked spot (1st preferred, 2nd secondary); 'N' = neutral; '+k' = personal TF.
    const TABLE: Record<string, string[]> = {
      P1: ['explorer', 'scientist', 'N'],
      P2: ['chronomancer', 'explorer'],
      P3: ['architect', 'engineer', 'N', 'N+1', 'N+2'],
      P4: ['scientist', 'chronomancer', 'N', 'N+1', 'N+2'],
      P5: ['engineer', 'architect', 'N', 'N+1', 'N+2'],
      M1: ['engineer', 'scientist', 'N', 'N'],
      M2: ['architect', 'engineer', 'N', 'N'],
      M3: ['explorer', 'chronomancer', 'N', 'N+1'], // RD-60, RD-70, RD-80
      M5: ['scientist', 'chronomancer', 'explorer', 'architect'], // RD-70, RD-80
      // RD-92: every profession once in the Future; Mechanical and Quantum laid out like Temporal.
      F1: ['explorer', 'architect', 'engineer', 'N+1'], // RD-97 / RD-98: Biological / Structural / Mechanical + neutral
      F2: ['scientist', 'N+1'],
      F3: ['chronomancer', 'N+1'],
    };
    for (const seg of SEGMENTS) {
      const got = seg.spaceIds.map((id) => {
        const sp = getSpace(id);
        const mark = sp.preferred ?? sp.secondary;
        return mark ? (sp.tf ? `${mark}+${sp.tf}` : mark) : sp.tf ? `N+${sp.tf}` : 'N';
      });
      expect(got, seg.id).toEqual(TABLE[seg.id]);
      // The first profession listed is preferred, the second secondary.
      const marked = seg.spaceIds.map(getSpace).filter((sp) => sp.preferred || sp.secondary);
      if (marked.length) {
        expect(marked[0]?.preferred, seg.id).toBeTruthy();
        // RD-70 / RD-71: Scientific Council, Mechanical and Quantum have two primary spots.
        if (marked[1]) expect(['M5', 'F1', 'F2'].includes(seg.id) ? marked[1].preferred : marked[1].secondary, seg.id).toBeTruthy();
      }
    }
    // Future (RD-68): one action per Project type.
    expect(['F1.1', 'F1.2', 'F1.3', 'F2.1', 'F3.1'].map((id) => getSpace(id).discipline)).toEqual(['biological', 'structural', 'mechanical', 'quantum', 'temporal']);
    expect(getSpace('F1.4').preferred ?? getSpace('F1.4').secondary).toBeUndefined();
    expect(ACTIONS.F).toMatchObject({ draws: { preferred: 3, secondary: 2, neutral: 1 } });
  });

  it('RD-59 per-spot counters: last spots 1 / 1 / 0; 4th Present spots +1 K, +1 M, 1 C, 6 C, 0; Future 3rd spots 0', () => {
    expect(['P3.5', 'P4.5', 'P5.5'].map((id) => getSpace(id).value)).toEqual([0, 0, undefined]); // RD-73: hand spots; RD-83: P5.5 takes the basin
    expect(['M1.4', 'M2.4', 'M3.4', 'M5.4'].map((id) => getSpace(id).value)).toEqual([-1, -1, 1, undefined]);
    expect(['F1.4', 'F2.2', 'F3.2'].map((id) => getSpace(id).value)).toEqual([0, 0, 0]);
    expect(['P3.4', 'M1.3', 'F2.1', 'F3.1'].map((id) => getSpace(id).value)).toEqual([undefined, undefined, undefined, undefined]);
  });

  it('M3 Research Grants: preferred Explorer (RD-70), secondary Chronomancer (RD-80)', () => {
    expect(getSpace('M3.1').preferred).toBe('explorer');
    expect(getSpace('M3.2').secondary).toBe('chronomancer'); // RD-80
  });

  it('RD-72 P5 takes the Outpost basin; M1 any-resource discount, M2 Materials discount', () => {
    expect(ACTIONS.P5).toMatchObject({ kind: 'basin' });
    expect(ACTIONS.M1).toMatchObject({ discountResource: 'knowledge' }); // RD-59
    expect(ACTIONS.M2).toMatchObject({ discountResource: 'materials' });
    const s = createGame({ seed: 1, players: [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }] });
    const tech = TECHNOLOGIES.find((t) => (t.cost.knowledge ?? 0) >= 2 && (t.cost.materials ?? 0) > 0)!;
    const c = researchCost(s, 0, tech, 2, 'knowledge');
    expect(c.knowledge).toBe((tech.cost.knowledge ?? 0) - 2);
    expect(c.materials).toBe(tech.cost.materials);
    expect(s.config.recruitment.preferred.cost.credits).toBe(3);
    expect(s.config.recruitment.secondary.cost.credits).toBe(4);
    expect(s.config.recruitment.neutral.cost.credits).toBe(5);
  });
});
