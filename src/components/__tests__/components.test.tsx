// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Wheel } from '../player/Wheel';
import { ChoicePrompt } from '../ui/ChoicePrompt';
import { BalanceEditor } from '../ui/BalanceEditor';
import { CardView } from '../cards/CardView';
import { MainBoard, type BoardInteraction } from '../board/MainBoard';
import { createGame } from '../../game/engine/GameEngine';
import { emptySlot } from '../../game/engine/ResourceEngine';
import { MASTERIES } from '../../game/data/cards';
import type { MoveOption } from '../../game/engine/MovementEngine';

afterEach(cleanup);

const arrow = (onClick: () => void, natural: boolean) => ({
  costKind: 'energy' as const,
  natural,
  firstFree: natural,
  pending: 0,
  disabled: false,
  onClick,
  label: natural ? 'turn clockwise' : 'turn counter-clockwise',
});

describe('Wheel', () => {
  it('renders its sectors and calls the rotation arrows by click and keyboard', () => {
    const cw = vi.fn();
    const ccw = vi.fn();
    render(
      <Wheel
        id="t"
        title="Test wheel"
        sectorCount={6}
        rotation={0}
        selectedSector={0}
        sectors={Array.from({ length: 6 }, emptySlot)}
        accent="#fff"
        tileLabel={(i) => `tile ${i}`}
        renderTile={(i) => <text>{i}</text>}
        arrows={{ cw: arrow(cw, true), ccw: arrow(ccw, false) }}
      />,
    );
    expect(screen.getByRole('group', { name: 'Test wheel' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'turn clockwise' }));
    fireEvent.keyDown(screen.getByRole('button', { name: 'turn counter-clockwise' }), { key: 'Enter' });
    expect(cw).toHaveBeenCalledTimes(1);
    expect(ccw).toHaveBeenCalledTimes(1);
  });
});

describe('ChoicePrompt', () => {
  it('RD-72: Lost Outpost middle spot offers a free worker, or none', () => {
    const game = createGame({ seed: 'cp', players: [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }] });
    const move: MoveOption = {
      workerId: 'p0-engineer-1', kind: 'deploy', from: { zone: 'lab-start' }, to: { zone: 'board', spaceId: 'P5.3' },
      specialization: 'neutral', spaceTf: 0, qualifiesForFuture: false,
    };
    const onConfirm = vi.fn();
    render(<ChoicePrompt game={game} move={move} onConfirm={onConfirm} onCancel={vi.fn()} />);
    fireEvent.click(screen.getByLabelText('Recruit Scientist'));
    fireEvent.click(screen.getByLabelText('Recruit selected'));
    expect(onConfirm).toHaveBeenCalledWith({ kind: 'recruit', professions: ['scientist'] });
    fireEvent.click(screen.getByLabelText('No free worker'));
    expect(onConfirm).toHaveBeenLastCalledWith({ kind: 'recruit', professions: [] });
  });
});

describe('BalanceEditor', () => {
  it('edits starting resources and rule switches', () => {
    const onChange = vi.fn();
    render(<BalanceEditor value={{}} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Starting energy'), { target: { value: '5' } });
    expect(onChange).toHaveBeenLastCalledWith({ startingResources: { materials: 1, knowledge: 1, credits: 1, energy: 5, tf: 0 } });
    fireEvent.click(screen.getByLabelText('Refill markets only at round start'));
    expect(onChange).toHaveBeenLastCalledWith({ marketRefill: 'immediate' });
  });
});

describe('CardView', () => {
  it('shows a Mastery with its charges and recharge cost', () => {
    const m = MASTERIES.find((x) => x.capacity === 3)!;
    render(<CardView cardId={m.id} charges={1} />);
    expect(screen.getByLabelText(`Temporal Mastery ${m.name}`)).toBeTruthy();
    expect(screen.getByLabelText('1 of 3 charges')).toBeTruthy();
    expect(screen.getByLabelText('Recharge (Chronomancer)')).toBeTruthy();
    expect(screen.getByLabelText('Chronomancer worker spot')).toBeTruthy();
  });
});

describe('CardView for every design', () => {
  it('renders all 240 cards without crashing (regression: Achievement conditions)', async () => {
    const { ALL_CARDS } = await import('../../game/data/cards');
    for (const c of ALL_CARDS) {
      const { unmount } = render(<CardView cardId={c.id} />);
      unmount();
    }
    expect(ALL_CARDS).toHaveLength(240); // RD-90: 120 science cards; RD-91: 30 Enhancements
  });
});

describe('MainBoard', () => {
  it('renders 49 worker spaces and makes legal ones clickable', () => {
    const game = createGame({ seed: 'mb', players: [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }] });
    const onSpace = vi.fn();
    const ui: BoardInteraction = {
      legalSpaces: new Set(['P3.1']),
      movableWorkers: new Set(),
      selectedWorkerId: null,
      canReturn: false,
      showIds: false,
      onSpace,
      onWorker: () => {},
      onOrigin: () => {},
    };
    const { container } = render(<MainBoard game={game} ui={ui} />);
    expect(container.querySelectorAll('circle[r="20"], circle[r="23"]').length).toBe(49); // RD-90: 20 Past + 16 Present + 13 Future
    // RD-52: each spot's tooltip names its action and what it gives.
    expect(container.innerHTML).toContain('P3.1 — Material Recovery');
    expect(container.innerHTML).toContain('+4 materials');
    // The action and its reward range are drawn on the sector label.
    const text = (container.textContent ?? '').replace(/ /g, ' ');
    expect(text).toMatch(/MATERIAL RECOVERY : GAIN\s*4\/3\/2\/2\/0/); // RD-73: the hand spot takes the basin; RD-85: ▲ mark
    expect(text).toMatch(/SCIENTIFIC COUNCIL :\s*AGENDA/); // RD-69: Agenda OR recruit
    expect(text).toMatch(/\(3\/2→1\) OR\s*RECRUIT\s*3\/4/); // RD-70: primary / secondary spots
    expect(text).toMatch(/EXCAVATION :\s*ARTIFACT/);
    expect(text).toContain('(3/2/1→1)');
    expect(text).not.toContain('P3 ·');
    fireEvent.click(screen.getByRole('button', { name: 'Move to P3.1' }));
    expect(onSpace).toHaveBeenCalledWith('P3.1');
  });
});

describe('IconText', () => {
  it('replaces resource, TF and LP words with icons and keeps the text as the label', async () => {
    const { IconText } = await import('../ui/IconText');
    const { container } = render(<IconText text="+2M 1K, +1 TF, +3 LP" />);
    expect(container.querySelectorAll('svg')).toHaveLength(4);
    expect(container.textContent).not.toMatch(/\bTF\b|\bLP\b|2M|1K/);
    expect(container.querySelector('[aria-label="+2M 1K, +1 TF, +3 LP"]')).not.toBeNull();
  });
});

describe('Recruit picker (RD-60 free workers)', () => {
  it('RD-69: Scientific Council recruits the chosen worker, or takes an Agenda instead', async () => {
    const { ChoicePrompt } = await import('../ui/ChoicePrompt');
    const game = createGame({ seed: 'rp', players: [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }] });
    game.players[0]!.inventory.credits = 10;
    const move: MoveOption = {
      workerId: 'p0-engineer-1', kind: 'advance-present', from: { zone: 'lab-start' }, to: { zone: 'board', spaceId: 'M5.3' },
      specialization: 'neutral', spaceTf: 0, qualifiesForFuture: false,
    };
    const onConfirm = vi.fn();
    render(<ChoicePrompt game={game} move={move} onConfirm={onConfirm} onCancel={vi.fn()} />);
    // First the two actions side by side.
    expect(screen.getByLabelText('Take an Agenda').textContent).toContain('Agenda (1→1)');
    fireEvent.click(screen.getByLabelText('Recruit a worker'));
    expect(screen.getByRole('status').textContent).toContain('choose 1 more worker');
    fireEvent.click(screen.getByLabelText('Recruit Scientist'));
    fireEvent.click(screen.getByLabelText('Recruit selected'));
    expect(onConfirm).toHaveBeenCalledWith({ kind: 'recruit', professions: ['scientist'] });
    fireEvent.click(screen.getByLabelText('Back to the Council choice'));
    fireEvent.click(screen.getByLabelText('Take an Agenda'));
    expect(onConfirm).toHaveBeenLastCalledWith({ kind: 'recruit', professions: [] });
  });
});

describe('Institutions bar', () => {
  it('shows Legacy Points without subtracting Fractures during play', async () => {
    const { Scoreboard } = await import('../ui/Scoreboard');
    const game = createGame({ seed: 'sb', players: [{ name: 'A', color: '#fff' }, { name: 'B', color: '#000' }] });
    game.players[0]!.legacyPoints = 7;
    game.players[0]!.inventory.tf = 3;
    render(<Scoreboard game={game} viewing={0} onView={vi.fn()} />);
    expect(screen.getByLabelText('7 LP')).toBeTruthy();
    expect(screen.getByLabelText('3 TF')).toBeTruthy();
  });
});
