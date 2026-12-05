import { useState } from 'react';
import { ArrowDownToLine, CircleArrowUp, EyeOff, Hand, Play, RefreshCw, X } from 'lucide-react';
import { getAchievement, getAgenda, getCard, getEnhancement, getMastery } from '../../game/data/cards';
import type { MoveOption } from '../../game/engine/MovementEngine';
import { achievementsOf, agendaScore } from '../../game/engine/ObjectiveEngine';
import { formatPile } from '../../game/engine/ResourceEngine';
import { activePassives } from '../../game/engine/PassiveEngine';
import { playableFromHand } from '../../game/engine/DecisionEngine';
import { cardCap, LIMIT_PROFESSION, roomFor, type LimitedCategory } from '../../game/engine/CardLimits';
import { ARTIFACT_TYPES } from '../../game/types/cards';
import { GiveUpChooser, swapNote } from './GiveUpChooser';
import { useGameStore } from '../../game/state/gameStore';
import type { AnyCategory } from '../../game/types/cards';
import type { GameState, PlayerState } from '../../game/types/game';
import type { Profession } from '../../game/types/board';
import { GATE_GLYPH, PROFESSION_COLOR, PROFESSION_ICON, PROFESSION_LABEL } from '../ui/icons';
import { CardView, Cost, TypeToken } from './CardView';
import { WorkerPiece } from '../board/WorkerPiece';
import { CATEGORY_COLOR, CATEGORY_ICON, TYPE_ICON, typeLabel, TYPE_COLOR } from './cardIcons';
import { IconText, Lp } from '../ui/IconText';
import { agendaText, conditionsText, passiveText } from './cardText';

const SPOT_WORKER: Partial<Record<AnyCategory, Profession>> = {
  technology: 'engineer',
  facility: 'architect',
  project: 'scientist',
  mastery: 'chronomancer',
  enhancement: 'explorer',
};

/**
 * Owned scientific assets of one player. Cards whose Lab spot a returning worker can legally take
 * glow and show icon buttons: the worker's profession icon (operate / activate / develop / recharge),
 * ⬆ upgrade. Private Agendas are only shown when `showPrivate`.
 */
export function AssetsPanel({
  game,
  playerIndex,
  cardMoves = [],
  onCardMove,
  showPrivate = false,
  labWorkers,
}: {
  game: GameState;
  playerIndex: number;
  cardMoves?: MoveOption[];
  onCardMove?: (m: MoveOption) => void;
  showPrivate?: boolean;
  /** RD-75: workers standing on card spots can be deployed — selecting them happens here, on their card. */
  labWorkers?: { movable: Set<string>; selected: string | null; onWorker: (id: string) => void };
}) {
  const { setInspect, dispatch } = useGameStore();
  // RD-90: the hand card waiting for the player to choose which owned card to give up.
  const [choosing, setChoosing] = useState<string | null>(null);
  const player = game.players[playerIndex]!;
  const { assets } = player;
  const occupant = (cardId: string) => {
    const w = game.workers.find((x) => x.location.zone === 'lab-card' && x.location.cardId === cardId);
    return w ? game.players[w.owner]!.color : undefined;
  };
  const passives = activePassives(game, playerIndex);
  // RD-94: scored Achievements sit in the player's area under the Agendas (at most 5).
  const scored = achievementsOf(game, playerIndex);
  const AchievementIcon = CATEGORY_ICON.achievement;
  const movesFor = (cardId: string) => cardMoves.filter((m) => m.to.zone === 'lab-card' && m.to.cardId === cardId && m.to.mode !== 'install');
  const installs = cardMoves.filter((m) => m.to.zone === 'lab-card' && m.to.mode === 'install');
  const canInvoke = showPrivate && (game.turn.phase === 'rotate' || game.turn.phase === 'move');

  /** The player's own worker on this card, as a token to select when it may move (RD-75). */
  const occupantButton = (cardId: string) => {
    const w = game.workers.find((x) => x.owner === playerIndex && x.location.zone === 'lab-card' && x.location.cardId === cardId);
    if (!w || !labWorkers?.movable.has(w.id)) return null;
    const sel = labWorkers.selected === w.id;
    return (
      <button
        className={`btn-sm h-7 flex-1 justify-center gap-1 px-2 ${sel ? 'btn-sm-on' : 'hand-blink'}`}
        onClick={(e) => {
          e.stopPropagation();
          labWorkers.onWorker(w.id);
        }}
        aria-pressed={sel}
        title={`${PROFESSION_LABEL[w.profession]} on this card: ${sel ? 'selected — now click where it goes' : 'select it to move'}`}
        aria-label={`Select the ${PROFESSION_LABEL[w.profession]} on this card`}
      >
        <svg width={20} height={20} viewBox="-24 -24 48 48" className="overflow-visible" aria-hidden>
          <WorkerPiece worker={w} color={player.color} movable={!sel} selected={sel} size={14} />
        </svg>
        <span className="text-[10px]">{sel ? 'Selected' : 'Move'}</span>
      </button>
    );
  };

  const actions = (cardId: string, extra?: React.ReactNode) => {
    const ms = movesFor(cardId);
    const move = occupantButton(cardId);
    if ((!ms.length || !onCardMove) && !extra && !move) return undefined;
    const worker = SPOT_WORKER[getCard(cardId).category];
    return (
      <div className="flex gap-1">
        {move}
        {extra}
        {onCardMove &&
          ms.map((m) => {
            const upgrade = m.to.zone === 'lab-card' && m.to.mode === 'upgrade';
            const recharge = worker === 'chronomancer';
            const Icon = upgrade ? CircleArrowUp : recharge ? RefreshCw : worker ? PROFESSION_ICON[worker] : Play;
            return (
              <button
                key={`${m.workerId}-${upgrade ? 'u' : 'o'}`}
                className="btn-sm btn-sm-on flex-1 justify-center"
                onClick={() => onCardMove(m)}
                title={`${worker ? PROFESSION_LABEL[worker] : 'Worker'}: ${m.cardLabel} — pay ${m.cardCost ? formatPile(m.cardCost) : 'nothing'}`}
                aria-label={m.cardLabel}
              >
                <Icon size={13} color={worker && !upgrade ? PROFESSION_COLOR[worker] : undefined} />
                {m.cardCost && <Cost pile={m.cardCost} />}
              </button>
            );
          })}
      </div>
    );
  };

  /** RD-90: how many cards of this category the player may own (one per type; no more than the matching workers). */
  const limitOf = (category: AnyCategory): { cap: number; why: string } | null => {
    // RD-94: at most 5 private Agendas and 5 scored Achievements.
    if (category === 'agenda') return { cap: game.config.maxActiveAgendas, why: 'a new Agenda replaces your oldest' };
    if (category === 'achievement') return { cap: game.config.maxAchievements ?? 5, why: 'no more Achievements can be scored' };
    if (!game.config.cardLimits) return null;
    if (category === 'artifact') return { cap: ARTIFACT_TYPES.length, why: 'one Artifact of each type' };
    if (category === 'enhancement') {
      const n = game.workers.filter((w) => w.owner === playerIndex && w.profession === 'explorer').length;
      return { cap: n, why: `no more installed Enhancements than Explorers (${n})` };
    }
    if (!(category in LIMIT_PROFESSION)) return null;
    const cat = category as Exclude<LimitedCategory, 'artifact'>;
    const prof = PROFESSION_LABEL[LIMIT_PROFESSION[cat]];
    return { cap: cardCap(game, playerIndex, cat), why: `${cat === 'mastery' ? '' : 'one of each type, and '}no more than your ${prof}s` };
  };
  const section = (category: AnyCategory, title: string, count: number, children: React.ReactNode) => {
    const Icon = CATEGORY_ICON[category];
    const limit = limitOf(category);
    const full = limit && count >= limit.cap;
    return (
      <div>
        <h4
          className="mb-1 flex items-center gap-1 text-[11px] uppercase tracking-[0.2em]"
          style={{ color: CATEGORY_COLOR[category] }}
          title={limit ? `${title} — limit ${limit.cap}: ${limit.why} (${category === 'agenda' || category === 'achievement' ? 'RD-94' : 'RD-90'})` : title}
        >
          <Icon size={13} />{' '}
          <span className={full ? 'text-amber-300' : 'text-slate-500'}>
            {count}
            {limit ? `/${limit.cap}` : ''}
          </span>
        </h4>
        {count > 0 && <div className="flex flex-wrap gap-2">{children}</div>}
      </div>
    );
  };

  // RD-57 / RD-58: reserved cards. They are used at M1 / M2 / the Future (full cost); the ones that
  // could be used right now (requirements owned, cost affordable) blink, and so does the hand.
  const hand = assets.hand ?? [];
  const playable = playableFromHand(game, playerIndex);
  const mine = game.currentPlayer === playerIndex;
  // RD-79: play a ready hand card straight into the field, any time on your turn.
  const freePlay = !!game.config.freeHandPlay && canInvoke && mine && !game.turn.quickReturn;

  return (
    <div className="flex flex-col gap-2">
      {installs.length > 0 && onCardMove && <InstallPanel game={game} player={player} installs={installs} onCardMove={onCardMove} />}

      {game.config.cardHand && (
        <div aria-label="Hand" className={`rounded-lg p-1 ${mine && playable.size > 0 ? 'hand-blink' : ''}`}>
          <h4
            className="mb-1 flex items-center gap-1 text-[11px] uppercase tracking-[0.2em] text-brass-200"
            title={
              game.config.freeHandPlay
                ? 'Hand: reserved Technologies, Facilities and Projects. Play one any time on your turn once its requirements and full cost are met (Projects are free).'
                : 'Hand: reserved Technologies, Facilities and Projects. Use them at M1 / M2 / the Future at full cost.'
            }
          >
            <Hand size={13} /> Hand <span className="text-slate-500">{hand.length}/{game.config.handLimit}</span>
            {mine && playable.size > 0 && <span className="normal-case tracking-normal text-brass-100">· {playable.size} ready to {game.config.freeHandPlay ? "play" : "use"}</span>}
          </h4>
          {choosing && (
            <GiveUpChooser
              newCard={choosing}
              candidates={roomFor(game, playerIndex, choosing).replace}
              onCancel={() => setChoosing(null)}
              onPick={(id) => {
                const cardId = choosing;
                setChoosing(null);
                dispatch({ type: 'PLAY_FROM_HAND', cardId, replace: id });
              }}
            />
          )}
          {hand.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {hand.map((h) => {
                const cat = getCard(h.id).category;
                const where = cat === 'technology' ? 'M1 Research Institute' : cat === 'facility' ? 'M2 Construction Complex' : 'a Future spot';
                const ready = mine && playable.has(h.id);
                const cost = cat === 'project' ? 'free' : 'full cost';
                const footer = game.config.freeHandPlay ? (
                  freePlay && ready ? (
                    <button
                      className="btn-sm btn-sm-on w-full justify-center"
                      onClick={() => {
                        const room = roomFor(game, playerIndex, h.id);
                        if (room.replace.length > 0) setChoosing(h.id); // RD-96: always ask
                        else dispatch({ type: 'PLAY_FROM_HAND', cardId: h.id });
                      }}
                      title={`Play ${getCard(h.id).name} into your field (${cost})${swapNote(roomFor(game, playerIndex, h.id).replace)}${roomFor(game, playerIndex, h.id).replace.length > 0 ? ' — card limit reached: choose a card to give up' : ''}`}
                      aria-label={`Play ${getCard(h.id).name}`}
                    >
                      <Play size={13} /> Play ({cost})
                    </button>
                  ) : (
                    <p className="text-[10px] text-slate-400">{cat === 'project' ? 'Play once its Facility types are owned' : 'Play once requirements and full cost are met'}</p>
                  )
                ) : (
                  <p className="text-[10px] text-slate-400">{ready ? `Ready: use it at ${where} (full cost)` : `Use at ${where} (full cost)`}</p>
                );
                return (
                  <CardView
                    key={h.id}
                    cardId={h.id}
                    compact
                    blink={ready}
                    onClick={() => setInspect(h.id)}
                    footer={footer}
                  />
                );
              })}
            </div>
          )}
        </div>
      )}

      {((assets.examinations?.length ?? 0) > 0 || (assets.licenses?.length ?? 0) > 0 || (assets.contracts?.length ?? 0) > 0) && (
        <div aria-label="Type tokens">
          <h4
            className="mb-1 text-[11px] uppercase tracking-[0.2em] text-brass-200"
            title="RD-81 / RD-82: one-time type tokens. An Examination stands in for an Artifact type when you research a Technology; a License stands in for a Technology type when you build a Facility; a Contract for a Facility type when you start a Project. Spent on use."
          >
            Type tokens
          </h4>
          <div className="flex flex-wrap items-center gap-1.5">
            {(assets.examinations ?? []).map((t, i) => (
              <span key={`e${i}`} title={`${typeLabel(t)} Examination (Artifact type, one use)`}>
                <TypeToken type={t} size={22} />
              </span>
            ))}
            {(assets.licenses ?? []).map((t, i) => (
              <span key={`l${i}`} title={`${typeLabel(t)} License (Technology type, one use)`}>
                <TypeToken type={t} size={22} />
              </span>
            ))}
            {(assets.contracts ?? []).map((t, i) => (
              <span key={`c${i}`} title={`${typeLabel(t)} Contract (Facility type, one use)`}>
                <TypeToken type={t} size={22} />
              </span>
            ))}
          </div>
        </div>
      )}

      {section(
        'artifact',
        'Artifacts',
        assets.artifacts.length,
        assets.artifacts.map((id) => <ArtifactChip key={id} cardId={id} onClick={() => setInspect(id)} />),
      )}
      {section(
        'technology',
        'Technologies (Engineer spots)',
        assets.technologies.length,
        assets.technologies.map((id) => (
          <CardView key={id} cardId={id} compact occupantColor={occupant(id)} highlight={movesFor(id).length > 0} spotReady={movesFor(id).length > 0} onClick={() => setInspect(id)} footer={actions(id)} />
        )),
      )}
      {section(
        'facility',
        'Facilities (Architect spots)',
        assets.facilities.length,
        assets.facilities.map((f) => (
          <CardView
            key={f.id}
            cardId={f.id}
            compact
            level={f.level}
            occupantColor={occupant(f.id)}
            highlight={movesFor(f.id).length > 0} spotReady={movesFor(f.id).length > 0}
            onClick={() => setInspect(f.id)}
            footer={actions(f.id)}
          />
        )),
      )}
      {section(
        'project',
        'Projects (Scientist spots)',
        assets.projects.length,
        assets.projects.map((p) => (
          <CardView
            key={p.id}
            cardId={p.id}
            compact
            stage={p.stage}
            occupantColor={occupant(p.id)}
            highlight={movesFor(p.id).length > 0} spotReady={movesFor(p.id).length > 0}
            onClick={() => setInspect(p.id)}
            footer={actions(p.id)}
          />
        )),
      )}
      {section(
        'mastery',
        'Temporal Masteries (Chronomancer spots)',
        assets.masteries.length,
        assets.masteries.map((m) => {
          const card = getMastery(m.id);
          const invoke =
            card.type === 'instant' && canInvoke ? (
              <button
                className="btn-sm btn-sm-on flex-1 justify-center disabled:opacity-30"
                disabled={m.charges <= 0 || !!game.turn.masteryUsed}
                onClick={() => dispatch({ type: 'USE_MASTERY', cardId: m.id })}
                title={
                  game.turn.masteryUsed
                    ? 'You have already invoked an Instant Mastery this turn (one per turn)'
                    : `Invoke ${card.name} (spends a charge)`
                }
                aria-label={`Invoke ${card.name}`}
              >
                <Play size={13} />
              </button>
            ) : undefined;
          return (
            <CardView
              key={m.id}
              cardId={m.id}
              compact
              charges={m.charges}
              occupantColor={occupant(m.id)}
              highlight={movesFor(m.id).length > 0} spotReady={movesFor(m.id).length > 0}
              onClick={() => setInspect(m.id)}
              footer={actions(m.id, invoke)}
            />
          );
        }),
      )}

      {showPrivate ? (
        section(
          'agenda',
          'Private Research Agendas (scored at game end)',
          assets.agendas.length,
          assets.agendas.map((id) => {
            const card = getAgenda(id);
            const Icon = TYPE_ICON[card.type]!;
            const now = agendaScore(game, playerIndex, card);
            return (
              <button
                key={id}
                className="card-frame flex w-48 flex-col gap-1 rounded-lg p-2 text-left"
                style={{ ['--cat' as string]: CATEGORY_COLOR.agenda }}
                onClick={() => setInspect(id)}
                title="Private: only you see this"
              >
                <span className="flex items-center gap-1 font-display text-[12px] font-bold text-white">
                  <Icon size={13} color={CATEGORY_COLOR.agenda} /> {card.name}
                </span>
                <span className="text-[11px] leading-snug text-slate-300"><IconText text={agendaText(card.scoring)} /></span>
                <span className="font-mono text-[11px] text-brass-100" title="If the game ended now">
                  now <Lp value={now} size={11} />
                </span>
              </button>
            );
          }),
        )
      ) : (
        <p className="flex items-center gap-1 text-[11px] text-slate-500" title="Research Agendas are private">
          <EyeOff size={12} /> {assets.agendas.length}
        </p>
      )}

      {section(
        'achievement',
        'Scored Scientific Achievements (public)',
        scored.length,
        scored.map((id) => {
          const card = getAchievement(id);
          return (
            <button
              key={id}
              className="card-frame flex w-48 flex-col gap-1 rounded-lg p-2 text-left"
              style={{ ['--cat' as string]: CATEGORY_COLOR.achievement }}
              onClick={() => setInspect(id)}
              title={`Scored Achievement: ${card.name}`}
            >
              <span className="flex items-center gap-1 font-display text-[12px] font-bold text-white">
                <AchievementIcon size={13} color={CATEGORY_COLOR.achievement} /> {card.name}
              </span>
              <span className="text-[11px] leading-snug text-slate-300"><IconText text={conditionsText(card.requires)} /></span>
              <span className="font-mono text-[11px] text-brass-100">
                <Lp value={card.lp} size={11} />
              </span>
            </button>
          );
        }),
      )}

      {passives.length > 0 && (
        <ul className="flex flex-col gap-0.5 text-[11px] text-slate-300" aria-label="Active passive abilities">
          {passives.map((p, i) => (
            <li key={`${p.sourceId}-${i}`}>
              <span className="font-mono text-slate-500">{p.sourceId}</span> <IconText text={passiveText(p.passive)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Explorer return: install a market Enhancement on a chosen sector (one icon button per sector). */
function InstallPanel({
  game,
  player,
  installs,
  onCardMove,
}: {
  game: GameState;
  player: PlayerState;
  installs: MoveOption[];
  onCardMove: (m: MoveOption) => void;
}) {
  const ids = [...new Set(installs.map((m) => (m.to as { cardId: string }).cardId))];
  // RD-96: a tile that costs a card (DC) or a worker (DW) — the player chooses which one to discard.
  const [picking, setPicking] = useState<MoveOption[] | null>(null);
  const discardLabel = (d: string) => {
    const w = game.workers.find((x) => x.id === d);
    return w ? `a ${PROFESSION_LABEL[w.profession]}` : getCard(d).name;
  };
  const pickTile = picking ? getEnhancement((picking[0]!.to as { cardId: string }).cardId) : null;
  return (
    <div id="install-panel" className="rounded-lg border border-teal-300/30 bg-teal-950/20 p-2">
      {picking && pickTile && (
        <div className="give-up-chooser mb-2 flex flex-col gap-1.5 rounded-lg border border-amber-400/60 bg-black/60 p-2" role="group" aria-label="Choose what to discard">
          <div className="flex items-center gap-1 text-[11px] text-amber-100">
            <ArrowDownToLine size={13} />
            <span>
              <b>{pickTile.name}</b> costs {pickTile.discard === 'worker' ? 'one of your workers' : 'a hand card or an Artifact (to the bottom of its deck)'}. Choose which, or do not install it:
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {picking.map((m) => {
              const d = (m.to as { discard: string }).discard;
              return (
                <button key={d} className="btn-sm gap-1 px-2" onClick={() => { setPicking(null); onCardMove(m); }} title={`Discard ${discardLabel(d)}`} aria-label={`Discard ${discardLabel(d)}`}>
                  {discardLabel(d)}
                </button>
              );
            })}
            <button className="btn-sm gap-1 px-2" onClick={() => setPicking(null)} title="Do not install this tile" aria-label="Do not install this tile">
              <X size={13} /> Don't install
            </button>
          </div>
        </div>
      )}
      <h4 className="mb-1 flex items-center gap-1 text-[11px] uppercase tracking-[0.2em] text-teal-200" title="Explorer: install a Wheel Enhancement">
        <ProfessionGlyph profession="explorer" /> <CategoryGlyph category="enhancement" />
      </h4>
      <div className="flex flex-wrap gap-2">
        {ids.map((cardId) => {
          const card = getEnhancement(cardId);
          const all = installs.filter((m) => m.to.zone === 'lab-card' && m.to.cardId === cardId);
          const sectorOf = (m: MoveOption) => (m.to as { sector: number }).sector;
          const moves = all.filter((m, i) => all.findIndex((x) => sectorOf(x) === sectorOf(m)) === i); // one button per sector
          return (
            <CardView
              key={cardId}
              cardId={cardId}
              compact
              highlight
              footer={
                <div className="flex flex-wrap gap-1" aria-label="Install on sector">
                  {moves.map((m) => {
                    const sector = (m.to as { sector: number }).sector;
                    const current = card.type === 'gate' ? player.gateWheel.enhancements[sector] : player.professionWheel.enhancements[sector];
                    const tile = card.type === 'gate' ? player.gateWheel.tiles[sector]! : player.professionWheel.tiles[sector]!;
                    const label = `Install on ${card.type === 'gate' ? GATE_GLYPH[tile as keyof typeof GATE_GLYPH] : PROFESSION_LABEL[tile as Profession]} sector${current ? ` (replaces ${getEnhancement(current).name})` : ''}`;
                    return (
                      <button
                        key={sector}
                        className={`btn-icon h-7 w-7 ${current ? 'border-amber-300/60' : ''}`}
                        onClick={() => {
                          const variants = all.filter((x) => sectorOf(x) === sector);
                          if ((m.to as { discard?: string }).discard) setPicking(variants);
                          else onCardMove(m);
                        }}
                        title={label}
                        aria-label={label}
                      >
                        {card.type === 'gate' ? (
                          <span className="font-display text-[13px]">{GATE_GLYPH[tile as keyof typeof GATE_GLYPH]}</span>
                        ) : (
                          <ProfessionGlyph profession={tile as Profession} />
                        )}
                      </button>
                    );
                  })}
                </div>
              }
            />
          );
        })}
      </div>
      {game.supply.enhancementMarket.length === 0 && <p className="text-[11px] text-slate-500">market empty</p>}
    </div>
  );
}

function ProfessionGlyph({ profession }: { profession: Profession }) {
  const Icon = PROFESSION_ICON[profession];
  return <Icon size={13} color={PROFESSION_COLOR[profession]} />;
}

function CategoryGlyph({ category }: { category: AnyCategory }) {
  const Icon = CATEGORY_ICON[category];
  return <Icon size={13} color={CATEGORY_COLOR[category]} />;
}

function ArtifactChip({ cardId, onClick }: { cardId: string; onClick: () => void }) {
  const card = getCard(cardId);
  const Icon = TYPE_ICON[card.type]!;
  return (
    <button className="btn-sm" onClick={onClick} title={`${typeLabel(card.type)} Artifact: ${card.name}`}>
      <Icon size={12} color={TYPE_COLOR[card.type] ?? CATEGORY_COLOR.artifact} /> {card.name}
    </button>
  );
}
