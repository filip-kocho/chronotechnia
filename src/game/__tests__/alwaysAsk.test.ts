import { describe, expect, it } from 'vitest';
import { ARTIFACTS, ENHANCEMENTS, TECHNOLOGIES } from '../data/cards';
import { decisionOptions } from '../engine/DecisionEngine';
import { cardSpotsFor, performCardOperation } from '../engine/LabCardEngine';
import { applyCommand, gainBonusCard, openBonusDecision } from '../engine/TurnEngine';
import { P, setupGame } from './helpers';

const sameTypePair = () => {
  const a = ARTIFACTS[0]!;
  return [a.id, ARTIFACTS.find((x) => x.type === a.type && x.id !== a.id)!.id] as const;
};

/** RD-96 (designer ruling 2026-12-05): a card is never discarded or given up without the player deciding. */
describe('RD-96 the player always decides what to give up', () => {
  function bonusState() {
    const s = setupGame();
    s.config.cardLimits = true;
    const [owned, drawn] = sameTypePair();
    P(s, 0).assets.artifacts = [owned];
    s.supply.artifactDeck = s.supply.artifactDeck.filter((x) => x !== drawn && x !== owned);
    s.turn.phase = 'move';
    const line = gainBonusCard(s, drawn);
    expect(line).toMatch(/choose a card to give up, or leave it/);
    expect(P(s, 0).assets.artifacts).toEqual([owned]); // nothing swapped yet
    openBonusDecision(s);
    return { s, owned, drawn };
  }

  it('a bonus Artifact of an owned type opens a decision instead of swapping', () => {
    const { s, owned, drawn } = bonusState();
    expect(s.turn.phase).toBe('decide');
    expect(s.turn.pending).toMatchObject({ kind: 'keepBonus', options: [drawn], optional: true });
    expect(decisionOptions(s)[0]!.replace).toEqual([owned]);
  });

  it('…the player may leave it (it goes to the deck bottom) or give up the old one', () => {
    const { s, owned, drawn } = bonusState();
    const left = applyCommand(s, { type: 'DECIDE', cardId: null });
    expect(left.ok).toBe(true);
    if (left.ok) {
      expect(P(left.state, 0).assets.artifacts).toEqual([owned]);
      expect(left.state.supply.artifactDeck.at(-1)).toBe(drawn);
    }
    expect(applyCommand(s, { type: 'DECIDE', cardId: drawn }).ok).toBe(false); // the swap must be named
    const swapped = applyCommand(s, { type: 'DECIDE', cardId: drawn, replace: owned });
    expect(swapped.ok).toBe(true);
    if (swapped.ok) {
      expect(P(swapped.state, 0).assets.artifacts).toEqual([drawn]);
      expect(swapped.state.supply.artifactDeck.at(-1)).toBe(owned);
    }
  });

  it('a draw-and-keep decision may be refused when every card would cost one of yours', () => {
    const s = setupGame();
    s.config.cardLimits = true;
    const [owned, drawn] = sameTypePair();
    P(s, 0).assets.artifacts = [owned];
    s.turn.phase = 'decide';
    s.turn.pending = { kind: 'keepArtifact', source: 'P1', options: [drawn], fromDeck: true, discount: 0, optional: false };
    const r = applyCommand(s, { type: 'DECIDE', cardId: null });
    expect(r.ok).toBe(true);
    if (r.ok) expect(P(r.state, 0).assets.artifacts).toEqual([owned]);
  });

  it('a tile that costs a card: the player picks a hand card or an Artifact', () => {
    const s = setupGame();
    const dc = ENHANCEMENTS.find((e) => e.discard === 'card')!;
    s.supply.enhancementMarket = [dc.id];
    const art = ARTIFACTS[0]!.id;
    const handCard = TECHNOLOGIES[0]!.id;
    P(s, 0).assets.artifacts = [art];
    P(s, 0).assets.hand = [{ id: handCard, discount: 0 }];
    P(s, 0).inventory = { materials: 9, knowledge: 9, credits: 9, energy: 9, tf: 0 };
    const explorer = s.workers.find((w) => w.owner === 0 && w.profession === 'explorer')!;
    const opts = cardSpotsFor(s, explorer).filter((o) => o.cardId === dc.id);
    expect(new Set(opts.map((o) => o.discard))).toEqual(new Set([art, handCard]));
    const pick = opts.find((o) => o.discard === art)!;
    performCardOperation(s, explorer, pick.cardId, pick.mode, pick.sector, pick.discard);
    expect(P(s, 0).assets.artifacts).toEqual([]);
    expect(P(s, 0).assets.hand).toHaveLength(1); // the hand card stays
    expect(s.supply.artifactDeck.at(-1)).toBe(art);
  });
});

/** Bug report 2026-12-06: paying a tile by discarding a card or a worker did nothing. End to end, through MOVE_WORKER. */
describe('Enhancement tiles paid with a discard (DC / DW), through a real move', () => {
  const setupReturning = async () => {
    const { placeWorker } = await import('./helpers');
    const { applyAll } = await import('../engine/TurnEngine');
    const s = setupGame();
    placeWorker(s, 'p0-explorer-1', 'F2.1');
    P(s, 0).inventory = { materials: 9, knowledge: 9, credits: 9, energy: 9, tf: 0 };
    return { s, applyAll };
  };

  it('DC: discarding the chosen Artifact installs the tile', async () => {
    const { s, applyAll } = await setupReturning();
    const { getLegalMoves } = await import('../engine/MovementEngine');
    const dc = ENHANCEMENTS.find((e) => e.discard === 'card')!;
    s.supply.enhancementMarket = [dc.id];
    const art = ARTIFACTS[0]!.id;
    P(s, 0).assets.artifacts = [art];
    const r = applyAll(s, [{ type: 'ROTATE', mechanism: 'gate', direction: 'cw', notches: 1 }]);
    const move = getLegalMoves(r).find((m) => m.to.zone === 'lab-card' && m.to.cardId === dc.id && m.to.discard === art)!;
    expect(move).toBeDefined();
    const done = applyCommand(r, { type: 'MOVE_WORKER', workerId: move.workerId, to: move.to });
    expect(done.ok).toBe(true);
    if (!done.ok) return;
    const wheel = P(done.state, 0)[dc.type === 'gate' ? 'gateWheel' : 'professionWheel'];
    expect(wheel.enhancements).toContain(dc.id);
    expect(P(done.state, 0).assets.artifacts).toEqual([]);
  });

  it('DW: discarding the chosen worker installs the tile', async () => {
    const { s, applyAll } = await setupReturning();
    const { getLegalMoves } = await import('../engine/MovementEngine');
    const dw = ENHANCEMENTS.find((e) => e.discard === 'worker')!;
    s.supply.enhancementMarket = [dw.id];
    const r = applyAll(s, [{ type: 'ROTATE', mechanism: 'gate', direction: 'cw', notches: 1 }]);
    const move = getLegalMoves(r).find((m) => m.to.zone === 'lab-card' && m.to.cardId === dw.id && !!m.to.discard)!;
    expect(move).toBeDefined();
    const gone = (move.to as { discard: string }).discard;
    const done = applyCommand(r, { type: 'MOVE_WORKER', workerId: move.workerId, to: move.to });
    expect(done.ok).toBe(true);
    if (!done.ok) return;
    expect(done.state.workers.some((w) => w.id === gone)).toBe(false);
    const wheel = P(done.state, 0)[dw.type === 'gate' ? 'gateWheel' : 'professionWheel'];
    expect(wheel.enhancements).toContain(dw.id);
  });
});
