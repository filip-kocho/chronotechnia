import { RefreshCw } from 'lucide-react';
import { PROJECT_TYPES } from '../../game/types/cards';
import type { GameState } from '../../game/types/game';
import { useGameStore } from '../../game/state/gameStore';
import { CardView } from './CardView';
import { CATEGORY_ICON, TYPE_ICON, typeLabel } from './cardIcons';
import { ResourceIcon } from '../ui/icons';

type MarketId = 'technology' | 'facility' | 'enhancement';

/** RD-55: pay 1 Credit per card left to replace those cards (active player, own turn). */
function ReplaceButton({ game, market }: { game: GameState; market: MarketId }) {
  const dispatch = useGameStore((s) => s.dispatch);
  const open = game.supply[`${market}Market`].length;
  const deck = game.supply[`${market}Deck`].length;
  const per = game.config.marketRefreshCostPerCard;
  if (per <= 0 || game.status !== 'playing') return null;
  const cost = open * per;
  const player = game.players[game.currentPlayer]!;
  const why = open === 0 ? 'Market is empty' : deck === 0 ? 'Deck is empty' : player.inventory.credits < cost ? `Needs ${cost} Credits` : null;
  return (
    <button
      className="btn-sm ml-2 inline-flex h-6 items-center gap-1 px-2 align-middle text-[10px] normal-case tracking-normal disabled:opacity-40"
      disabled={!!why}
      onClick={() => dispatch({ type: 'REFRESH_MARKET', market })}
      title={why ?? `${player.name}: pay ${cost} Credits (1 per card left) to replace these ${open} cards with new ones`}
      aria-label={`Replace the ${market} market for ${cost} Credits`}
    >
      <RefreshCw size={11} />
      <span className="inline-flex items-center gap-0.5">
        {cost}
        <ResourceIcon kind="credits" size={11} />
      </span>
    </button>
  );
}

/** RD-55: empty market places wait for the round-start refill. */
function EmptySlots({ count }: { count: number }) {
  return (
    <>
      {Array.from({ length: Math.max(0, count) }, (_, i) => (
        <div key={i} className="flex min-h-[6rem] w-48 items-center justify-center rounded-lg border border-dashed border-white/15 text-[10px] text-slate-500">
          refills next round
        </div>
      ))}
    </>
  );
}

/** Face-up Technology, Facility and Enhancement markets plus deck counts. Markets refill at the start of each round (RD-55). */
export function MarketPanel({ game }: { game: GameState }) {
  const setInspect = useGameStore((s) => s.setInspect);
  const { supply } = game;
  const ArtifactIcon = CATEGORY_ICON.artifact;
  const MasteryIcon = CATEGORY_ICON.mastery;
  const AgendaIcon = CATEGORY_ICON.agenda;
  const EnhancementIcon = CATEGORY_ICON.enhancement;
  return (
    <section className="panel flex flex-col gap-3 p-4" aria-label="Card markets">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-1">
        <h2 className="font-display text-lg tracking-widest text-brass-100">SCIENTIFIC MARKETS</h2>
        <span className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1" title="Artifact deck (Excavation)">
            <ArtifactIcon size={12} /> Artifacts {supply.artifactDeck.length}
          </span>
          <span title="Technology deck (refills the market)">Tech deck {supply.technologyDeck.length}</span>
          <span title="Facility deck (market refills)">Facility deck {supply.facilityDeck.length}</span>
          {PROJECT_TYPES.map((d) => {
            const Icon = TYPE_ICON[d]!;
            return (
              <span key={d} className="inline-flex items-center gap-0.5" title={`${typeLabel(d)} Project deck (Future)`}>
                <Icon size={12} /> {supply.projectDecks[d].length}
              </span>
            );
          })}
          <span className="inline-flex items-center gap-0.5" title="Temporal Mastery deck (Temporal Anomaly)">
            <MasteryIcon size={12} /> {supply.masteryDeck.length}
          </span>
          <span className="inline-flex items-center gap-0.5" title="Research Agenda deck (Scientific Council)">
            <AgendaIcon size={12} /> {supply.agendaDeck.length}
          </span>
          <span className="inline-flex items-center gap-0.5" title="Wheel Enhancement deck (market refills)">
            <EnhancementIcon size={12} /> {supply.enhancementDeck.length}
          </span>
        </span>
      </header>
      <div className="grid gap-3 xl:grid-cols-2">
        <div>
          <h3 className="mb-1 text-xs uppercase tracking-[0.25em] text-sky-300">Technologies · M1 Research Institute
            <ReplaceButton game={game} market="technology" />
          </h3>
          <div className="flex flex-wrap gap-2">
            {supply.technologyMarket.map((id) => (
              <CardView key={id} cardId={id} compact onClick={() => setInspect(id)} />
            ))}
            {game.config.marketRefill === 'roundStart' && <EmptySlots count={Math.min(game.config.marketSize, supply.technologyMarket.length + supply.technologyDeck.length) - supply.technologyMarket.length} />}
          </div>
        </div>
        <div>
          <h3 className="mb-1 text-xs uppercase tracking-[0.25em] text-emerald-300">Facilities · M2 Construction Complex
            <ReplaceButton game={game} market="facility" />
          </h3>
          <div className="flex flex-wrap gap-2">
            {supply.facilityMarket.map((id) => (
              <CardView key={id} cardId={id} compact onClick={() => setInspect(id)} />
            ))}
            {game.config.marketRefill === 'roundStart' && <EmptySlots count={Math.min(game.config.marketSize, supply.facilityMarket.length + supply.facilityDeck.length) - supply.facilityMarket.length} />}
          </div>
        </div>
        <div className="xl:col-span-2">
          <h3 className="mb-1 text-xs uppercase tracking-[0.25em] text-teal-200">Wheel Enhancements · returning Explorer installs
            <ReplaceButton game={game} market="enhancement" />
          </h3>
          <div className="flex flex-wrap gap-2">
            {supply.enhancementMarket.map((id) => (
              <CardView key={id} cardId={id} compact onClick={() => setInspect(id)} />
            ))}
            {game.config.marketRefill === 'roundStart' && <EmptySlots count={Math.min(game.config.enhancementMarketSize, supply.enhancementMarket.length + supply.enhancementDeck.length) - supply.enhancementMarket.length} />}
          </div>
        </div>
      </div>
    </section>
  );
}
