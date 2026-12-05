import { ArrowDownToLine, X } from 'lucide-react';
import { getCard } from '../../game/data/cards';
import { CATEGORY_COLOR, CATEGORY_ICON } from './cardIcons';

/**
 * RD-90: a card limit is reached and the player may choose which owned card to give up for the new one.
 * The given-up card goes to the bottom of its deck.
 */
export function GiveUpChooser({ newCard, candidates, onPick, onCancel, hand }: {
  newCard: string;
  /** RD-93: the hand is full — discard a hand card instead. */
  hand?: boolean;
  candidates: string[];
  onPick: (cardId: string) => void;
  onCancel: () => void;
}) {
  return (
    <div className="give-up-chooser flex flex-col gap-1.5 rounded-lg border border-amber-400/60 bg-black/60 p-2" role="group" aria-label="Choose a card to give up">
      <div className="flex items-center gap-1 text-[11px] text-amber-100">
        <ArrowDownToLine size={13} />
        <span>
          {hand ? 'Hand full — discard one hand card to reserve ' : 'Card limit reached — give up one card for '}
          <b>{getCard(newCard).name}</b> (it goes to the bottom of its deck):
        </span>
        <button className="btn-icon ml-auto h-6 w-6" onClick={onCancel} title="Cancel" aria-label="Cancel">
          <X size={12} />
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {candidates.map((id) => {
          const card = getCard(id);
          const Icon = CATEGORY_ICON[card.category];
          return (
            <button
              key={id}
              className="btn-sm gap-1 px-2"
              onClick={() => onPick(id)}
              title={`${hand ? 'Discard' : 'Give up'} ${card.name}`}
              aria-label={`${hand ? 'Discard' : 'Give up'} ${card.name}`}
            >
              <Icon size={13} color={CATEGORY_COLOR[card.category]} /> {card.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Tooltip suffix for a forced swap (a card of the same type is replaced). */
export const swapNote = (replace?: string[]) => (replace?.length === 1 ? ` — replaces your ${getCard(replace[0]!).name}` : '');
