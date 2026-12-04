import { getAchievement } from '../../game/data/cards';
import { useGameStore } from '../../game/state/gameStore';
import type { GameState } from '../../game/types/game';
import { CATEGORY_COLOR, CATEGORY_ICON, TYPE_ICON } from './cardIcons';
import { IconText, Lp } from '../ui/IconText';
import { conditionsText } from './cardText';

/**
 * Public Scientific Achievements with claim markers in player colours. RD-56 open cards: a claimed card
 * leaves the display; its empty place is shown until the round-start refill.
 */
export function AchievementsPanel({ game }: { game: GameState }) {
  const setInspect = useGameStore((s) => s.setInspect);
  const Trophy = CATEGORY_ICON.achievement;
  const open = game.config.achievementMode === 'openCards';
  const empty = open ? Math.max(0, game.config.achievementDisplaySize - game.achievements.revealed.length) : 0;
  return (
    <section className="panel p-3" aria-label="Scientific Achievements">
      <h3 className="mb-2 flex items-center gap-2 text-xs uppercase tracking-[0.25em] text-brass-200">
        <Trophy size={14} color={CATEGORY_COLOR.achievement} /> Achievements
        {game.config.achievementFirstBonus > 0 && (
          <span className="normal-case tracking-normal text-slate-500">· first claimant +<Lp value={game.config.achievementFirstBonus} size={11} /></span>
        )}
        {open && (
          <span className="normal-case tracking-normal text-slate-500">· claimed cards are taken; places refill each round</span>
        )}
      </h3>
      <ul className="grid gap-1.5 sm:grid-cols-2 2xl:grid-cols-5">
        {game.achievements.revealed.map((id) => {
          const card = getAchievement(id);
          const Icon = TYPE_ICON[card.type]!;
          const claims = game.achievements.claims[id] ?? [];
          return (
            <li key={id}>
              <button
                className="card-frame flex h-full w-full flex-col gap-1 rounded-lg p-2 text-left"
                style={{ ['--cat' as string]: CATEGORY_COLOR.achievement }}
                onClick={() => setInspect(id)}
                title={`${card.type} · ${card.flavor}`}
              >
                <span className="flex items-center gap-1 font-display text-[12px] font-bold text-white">
                  <Icon size={13} color={CATEGORY_COLOR.achievement} /> {card.name}
                  <span className="ml-auto font-mono text-[11px] text-brass-100">{card.lp}</span>
                </span>
                <span className="text-[11px] leading-snug text-slate-300"><IconText text={conditionsText(card.requires)} /></span>
                <span className="flex gap-1" aria-label="Claimed by">
                  {claims.map((pi, i) => (
                    <span
                      key={pi}
                      className="flex h-4 w-4 items-center justify-center rounded-full text-[9px] text-black"
                      style={{ background: game.players[pi]!.color }}
                      title={`${game.players[pi]!.name}${i === 0 ? ' (first)' : ''}`}
                    >
                      {i === 0 ? '★' : ''}
                    </span>
                  ))}
                </span>
              </button>
            </li>
          );
        })}
        {Array.from({ length: empty }, (_, i) => (
          <li key={`empty-${i}`} className="flex min-h-[4.5rem] items-center justify-center rounded-lg border border-dashed border-white/15 text-[10px] text-slate-500">
            refills next round
          </li>
        ))}
      </ul>
    </section>
  );
}
