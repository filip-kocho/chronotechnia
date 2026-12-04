import { selectedGate, selectedProfession } from '../../game/engine/RotationEngine';
import type { GameState } from '../../game/types/game';
import { Bot, Users } from 'lucide-react';
import { RESOURCE_TYPES } from '../../game/types/resources';
import { GATE_GLYPH, GATE_NAME, PROFESSION_COLOR, PROFESSION_LABEL, ProfessionIcon, RESOURCE_LABEL, ResourceIcon } from './icons';
import { Lp, Tf } from './IconText';

/**
 * Institutions bar above the board: one tile per player — one row for 2 players, two rows of two for 3–4. Shows the live Gate and
 * Profession selection (including the active player's rotation preview), workforce, Fractures and
 * Legacy Points earned so far (Fractures are subtracted only at the end of the game). Clicking a tile shows that player's Personal Laboratory.
 */
export function Scoreboard({ game, viewing, onView }: { game: GameState; viewing: number; onView: (i: number) => void }) {
  return (
    // 2 players: one row; 3–4 players: two rows of two.
    <section className="panel grid grid-cols-2 gap-2 px-3 py-2" aria-label="Institutions">
      {game.players.map((p) => {
        const active = game.currentPlayer === p.index;
        const gate = selectedGate(p);
        const prof = selectedProfession(game, p.index);
        const workers = game.workers.filter((w) => w.owner === p.index).length;
        // Fractures cost LP only in the final scoring, never during play.
        const lp = p.legacyPoints;
        return (
          <button
            key={p.index}
            onClick={() => onView(p.index)}
            className={`flex min-w-0 items-center gap-1.5 overflow-hidden rounded-md border px-1.5 py-1.5 text-left text-xs transition ${
              viewing === p.index ? 'bg-white/10' : 'hover:bg-white/5'
            } ${active ? 'border-brass-200/70' : 'border-white/10'}`}
            style={{ boxShadow: active ? `inset 3px 0 0 ${p.color}` : undefined }}
            aria-pressed={viewing === p.index}
            aria-label={`${p.name}${p.bot ? ' (bot)' : ''}${active ? ' (active)' : ''}`}
            title="Show this player's Personal Laboratory"
          >
            <span className="contents">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: p.color }} />
            <span className={`min-w-0 flex-1 truncate ${active ? 'font-semibold text-white' : 'text-slate-300'}`}>
              {p.bot && <Bot size={12} className="mr-1 inline align-[-2px] text-sky-300" aria-hidden />}
              {p.name}
              {active && ' ▸'}
            </span>
            <span
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-brass-200/40 font-display text-sm text-brass-100"
              title={`Selected Gate: ${GATE_NAME[gate]}`}
              data-testid={`gate-${p.index}`}
            >
              {GATE_GLYPH[gate]}
            </span>
            <span
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded border"
              style={{ borderColor: `${PROFESSION_COLOR[prof]}88` }}
              title={`Selected profession: ${PROFESSION_LABEL[prof]}`}
            >
              <ProfessionIcon profession={prof} size={14} color={PROFESSION_COLOR[prof]} />
            </span>
            <span className="flex items-center gap-0.5 font-mono" title="Workforce">
              {workers}
              <Users size={12} className="text-slate-400" />
            </span>
            <Tf value={p.inventory.tf} />
            <Lp value={lp} className="text-brass-100" />
            </span>
            {/* The four resources, live — same row, after a delimiter. */}
            <span className="h-5 w-px shrink-0 bg-white/20" aria-hidden />
            <span className="flex shrink-0 items-center gap-1.5 font-mono" aria-label="Resources">
              {RESOURCE_TYPES.map((k) => (
                <span key={k} className="flex items-center gap-0.5" title={RESOURCE_LABEL[k]} aria-label={`${p.inventory[k]} ${k}`}>
                  {p.inventory[k]}
                  <ResourceIcon kind={k} size={12} />
                </span>
              ))}
            </span>
          </button>
        );
      })}
    </section>
  );
}
