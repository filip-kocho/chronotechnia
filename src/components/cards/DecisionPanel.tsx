import { useState } from 'react';
import { agendaLimitOf, handLimitOf } from '../../game/engine/PassiveEngine';
import { Ban, Check, Hand } from 'lucide-react';
import { decisionOptions, type DecisionOption } from '../../game/engine/DecisionEngine';
import { formatPile } from '../../game/engine/ResourceEngine';
import { useGameStore } from '../../game/state/gameStore';
import type { GameState } from '../../game/types/game';
import { CardView, Cost, TypeToken } from './CardView';
import { typeLabel } from './cardIcons';
import { GiveUpChooser, swapNote } from './GiveUpChooser';

const TITLE: Record<string, string> = {
  keepArtifact: 'Keep one Artifact',
  researchTechnology: 'Research a Technology',
  buildFacility: 'Construct a Facility',
  keepProject: 'Initiate one Project',
  keepMastery: 'Keep one Temporal Mastery',
  keepAgenda: 'Take a private Research Agenda',
  keepBonus: 'Bonus card: make room for it?',
};

const VERB: Record<string, string> = {
  keepArtifact: 'Keep',
  researchTechnology: 'Research',
  buildFacility: 'Build',
  keepProject: 'Initiate',
  keepMastery: 'Keep',
  keepAgenda: 'Take',
  keepBonus: 'Take',
};

/** The paused card decision after a worker lands on a card action. */
export function DecisionPanel({ game }: { game: GameState }) {
  const { dispatch, setInspect } = useGameStore();
  // RD-90: the option waiting for the player to choose which owned card to give up.
  const [choosing, setChoosing] = useState<DecisionOption | null>(null);
  const pending = game.turn.pending;
  if (!pending) return null;
  const options = decisionOptions(game);
  // RD-96: a card that costs one of the player's own may always be refused.
  const anyFree = options.some((o) => o.legal && !o.replace?.length);
  const mayDecline = pending.optional || !anyFree;
  const hand = game.players[game.currentPlayer]!.assets.hand?.length ?? 0;
  const science = pending.kind === 'researchTechnology' || pending.kind === 'buildFacility';
  const handMode = game.config.cardHand && (science || pending.kind === 'keepProject');
  // RD-58: one card per entry; market / drawn cards may offer two ways (build or reserve).
  const isToken = (o: DecisionOption) => o.how === 'license' || o.how === 'contract' || o.how === 'examine';
  const drawn = [...new Set(options.filter((o) => o.how !== 'fromHand' && !isToken(o)).map((o) => o.cardId))];
  // RD-81: License (M1) / Contract (M2) — a one-time type token instead of a card.
  const tokens = options.filter(isToken);
  // RD-82: Examine (Excavation) — an Artifact type for a Technology.
  const tokenName = pending.kind === 'keepArtifact' ? 'Examine' : pending.kind === 'researchTechnology' ? 'License' : 'Contract';
  const tokenNoun = tokenName === 'Examine' ? 'Examination' : tokenName;
  const tokenText =
    pending.kind === 'keepArtifact'
      ? 'Artifact type for a Technology'
      : pending.kind === 'researchTechnology'
        ? 'Technology type for a Facility'
        : 'Facility type for a Project';
  const fromHand = options.filter((o) => o.how === 'fromHand');

  const button = (o: DecisionOption) => {
    const label =
      o.how === 'reserve' ? 'Reserve into hand' : o.how === 'start' ? 'Start now' : o.how === 'fromHand' ? (pending.kind === 'keepProject' ? 'Start from hand' : science ? `${VERB[pending.kind]} from hand` : 'Use') : VERB[pending.kind];
    const Icon = o.how === 'reserve' ? Hand : Check;
    return (
      <button
        key={o.how}
        className="btn-sm btn-sm-on flex-1 justify-center disabled:opacity-40"
        disabled={!o.legal}
        onClick={() => ((o.replace?.length ?? 0) > 0 ? setChoosing(o) : dispatch({ type: 'DECIDE', cardId: o.cardId, how: o.how }))}
        title={
          o.reason ??
          `${label}${science && o.how !== 'reserve' ? ` for ${formatPile(o.cost)}` : ''}${swapNote(o.replace)}${(o.replace?.length ?? 0) > 0 ? (o.how === 'reserve' ? ' — hand full: choose a hand card to discard' : pending.kind === 'keepAgenda' ? ' — Agenda limit reached: choose one to return' : ' — card limit reached: choose a card to give up') : ''}`
        }
        aria-label={`${label}: this card`}
      >
        <Icon size={13} />
        {science && o.how !== 'reserve' ? <Cost pile={o.cost} /> : <span className="text-[10px]">{o.how === 'reserve' ? 'Reserve' : o.how === 'start' ? 'Start' : ''}</span>}
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-2" role="group" aria-label="Card decision">
      <div>
        <h3 className="font-display text-base text-brass-100">{TITLE[pending.kind]}</h3>
        <p className="text-[11px] text-slate-400">
          {pending.kind === 'keepBonus' ? '' : pending.fromDeck ? 'Revealed from the deck; the rest go to the bottom.' : 'From the face-up market; its place refills at the start of the next round.'}
          {pending.discount > 0 && ` Building from the market gets −${pending.discount} ${pending.discountResource ?? 'on any resource'}.`}
          {handMode && science && ` Or reserve one market card into your hand (hand ${hand}/${handLimitOf(game, game.currentPlayer)}${hand >= handLimitOf(game, game.currentPlayer) ? ' — full: you will discard one' : ''}); hand cards are built here later at full cost.`}
          {handMode && pending.kind === 'keepProject' && ` Start a Project now (you must own its Facility types) or reserve it into your hand (${hand}/${handLimitOf(game, game.currentPlayer)}); hand Projects can be started here later.`}
          {!handMode && science && ' Requirements need owned types only — nothing is consumed.'}
          {pending.kind === 'keepAgenda' &&
            game.players[game.currentPlayer]!.assets.agendas.length >= agendaLimitOf(game, game.currentPlayer) &&
            ` You hold ${agendaLimitOf(game, game.currentPlayer)}: choose which one to return for the new one, or take none.`}
          {pending.kind === 'keepBonus' && ' A reward drawn this turn. You are at a card limit: give up one of your cards for it (to the bottom of its deck), or leave it.'}
        </p>
      </div>
      {choosing && (
        <GiveUpChooser
          newCard={choosing.cardId}
          hand={choosing.how === 'reserve'}
          agenda={pending.kind === 'keepAgenda'}
          onDecline={mayDecline ? () => { setChoosing(null); dispatch({ type: 'DECIDE', cardId: null }); } : undefined}
          candidates={choosing.replace ?? []}
          onCancel={() => setChoosing(null)}
          onPick={(id) => {
            setChoosing(null);
            dispatch({ type: 'DECIDE', cardId: choosing.cardId, how: choosing.how, replace: id });
          }}
        />
      )}
      <div className="flex max-h-[420px] flex-wrap gap-2 overflow-y-auto pr-1">
        {drawn.map((id) => {
          const opts = options.filter((o) => o.cardId === id && o.how !== 'fromHand');
          const build = opts.find((o) => o.how === 'build');
          return (
            <CardView
              key={id}
              cardId={id}
              compact
              price={build ? build.cost : undefined}
              disabledReason={opts.every((o) => !o.legal) ? opts[0]!.reason : null}
              highlight={opts.some((o) => o.legal)}
              onClick={() => setInspect(id)}
              footer={<div className="flex gap-1">{opts.map(button)}</div>}
            />
          );
        })}
      </div>
      {tokens.length > 0 && (
        <div aria-label={`${tokenName} tokens`}>
          <h4 className="mb-1 flex flex-wrap items-center gap-1 text-[11px] uppercase tracking-[0.2em] text-brass-200">
            {tokenName} <span className="normal-case tracking-normal text-slate-400">· one-time {tokenText} ·</span>
            <Cost pile={tokens[0]!.cost} /> <span className="normal-case tracking-normal text-red-300">+1 TF</span>
          </h4>
          <div className="flex flex-wrap gap-2">
            {tokens.map((o) => (
              <button
                key={o.cardId}
                className="btn-sm btn-sm-on flex-col gap-0.5 px-2 py-1 disabled:opacity-40"
                disabled={!o.legal}
                onClick={() => dispatch({ type: 'DECIDE', cardId: o.cardId, how: o.how })}
                title={o.reason ?? `Take ${/^[AEIOU]/.test(typeLabel(o.cardId)) ? "an" : "a"} ${typeLabel(o.cardId)} ${tokenNoun} for ${formatPile(o.cost)} and +1 TF`}
                aria-label={`Take ${/^[AEIOU]/.test(typeLabel(o.cardId)) ? "an" : "a"} ${typeLabel(o.cardId)} ${tokenNoun}`}
              >
                <TypeToken type={o.cardId} />
                <span className="text-[10px]">{typeLabel(o.cardId)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {fromHand.length > 0 && (
        <div>
          <h4 className="mb-1 flex items-center gap-1 text-[11px] uppercase tracking-[0.2em] text-brass-200">
            <Hand size={13} /> From your hand {science && <span className="normal-case tracking-normal text-slate-500">· full cost</span>}
          </h4>
          <div className="flex flex-wrap gap-2">
            {fromHand.map((o) => (
              <CardView
                key={`hand-${o.cardId}`}
                cardId={o.cardId}
                compact
                price={science ? o.cost : undefined}
                disabledReason={o.reason}
                blink={o.legal}
                onClick={() => setInspect(o.cardId)}
                footer={<div className="flex gap-1">{button(o)}</div>}
              />
            ))}
          </div>
        </div>
      )}
      {mayDecline && (
        <button className="btn-icon h-8 w-8 self-start" onClick={() => dispatch({ type: 'DECIDE', cardId: null })} title="Take nothing" aria-label="Take nothing">
          <Ban size={15} />
        </button>
      )}
    </div>
  );
}
