import { useState } from 'react';
import { ArrowRight, Ban, Check, Minus, Plus, Puzzle, UserPlus, X } from 'lucide-react';
import { acquireCredits, spotTokenDiscount } from '../../game/engine/ActionEngine';
import { acquireOffers, TOKEN_NAME, TOKEN_TYPES, tokenBlocked, tokenPrice } from '../../game/engine/DecisionEngine';
import { canAfford } from '../../game/engine/ResourceEngine';
import { getCard } from '../../game/data/cards';
import { typeLabel } from '../cards/cardIcons';
import { TypeToken } from '../cards/CardView';
import type { PlayerState } from '../../game/types/game';
import type { WorkerSpaceDef } from '../../game/types/board';
import { tileChoicesNeeded } from '../../game/engine/EnhancementEngine';
import { CATEGORY_COLOR, CATEGORY_ICON } from '../cards/cardIcons';
import { ACTIONS, SEGMENT_BY_ID, getSpace } from '../../game/data/board';
import { choiceKindFor, exchangeRate, recruitOffer, validateExchange, validateRecruit } from '../../game/engine/ActionEngine';
import type { MoveOption } from '../../game/engine/MovementEngine';
import { PROFESSIONS, type Profession } from '../../game/types/board';
import type { ActionChoice, GameState, P6Choice, TilePick, TilePicks } from '../../game/types/game';
import type { PileSpec } from '../../game/types/cards';
import { Cost } from '../cards/CardView';
import { PROFESSION_COLOR, PROFESSION_LABEL, ProfessionIcon, ResourceIcon } from './icons';

const EXPEDITION: [P6Choice, PileSpec][] = [
  ['materials', { materials: 2 }],
  ['knowledge', { knowledge: 2 }],
  ['mixed', { materials: 1, knowledge: 1 }],
];

/**
 * Icon-only decision for a move whose action needs one (recruiting at Scientific Council, Lost Outpost exchange)
 * and/or whose selected Enhancement tiles ask for a reward pick (RD-62: any resource, Artifact or Mastery).
 */
export function ChoicePrompt({
  game,
  move,
  onConfirm,
  onCancel,
}: {
  game: GameState;
  move: MoveOption;
  onConfirm: (choice: ActionChoice | undefined, picks?: TilePicks) => void;
  onCancel: () => void;
}) {
  const space = move.to.zone === 'board' ? getSpace(move.to.spaceId) : null;
  const kind = space ? choiceKindFor(space, game.config) : null;
  const needs = game.turn.quickReturn ? [] : tileChoicesNeeded(game, game.currentPlayer);
  const [picks, setPicks] = useState<TilePicks>({});
  const ready = needs.every((n) => picks[n.wheel] !== undefined);
  const confirm = (choice?: ActionChoice) => {
    if (!ready) return;
    if (needs.length) onConfirm(choice, picks);
    else onConfirm(choice);
  };

  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-brass-500/50 bg-black/40 p-2 text-xs" role="group" aria-label="Action choice">
      {needs.map((n) => (
        <TileRewardPick key={n.wheel} wheel={n.wheel} kind={n.kind} value={picks[n.wheel]} onPick={(p) => setPicks((x) => ({ ...x, [n.wheel]: p }))} />
      ))}
      <div className="flex flex-wrap items-center gap-1.5">
        {kind === 'expedition' &&
          EXPEDITION.map(([option, pile]) => (
            <button key={option} className="btn-sm h-8 px-3 disabled:opacity-40" disabled={!ready} onClick={() => confirm({ kind: 'expedition', option })} title="Historical Expedition gain">
              <Cost pile={pile} />
            </button>
          ))}
        {kind === 'recruit' && space && SEGMENT_BY_ID.get(space.segmentId)!.actionId === 'M5' && <CouncilChoice game={game} move={move} ready={ready} onConfirm={confirm} />}
        {/* RD-72: Lost Outpost's middle spot — a free worker of the player's choice. */}
        {kind === 'recruit' && space && SEGMENT_BY_ID.get(space.segmentId)!.actionId !== 'M5' && (
          <>
            <span className="text-[11px] text-slate-300">Lost Outpost — take the basin and a free worker:</span>
            <RecruitPicker game={game} move={move} onConfirm={confirm} />
            <button className="btn-sm h-8 px-2" onClick={() => confirm({ kind: 'recruit', professions: [] })} title="Take the basin without the free worker" aria-label="No free worker">
              No worker
            </button>
          </>
        )}
        {kind === 'exchange' && <ExchangePicker game={game} move={move} onConfirm={confirm} />}
        {kind === 'examine' && space && <ExamineChoice game={game} space={space} spec={move.specialization ?? 'neutral'} ready={ready} onConfirm={confirm} />}
        {kind === 'acquire' && space && <AcquireChoice game={game} space={space} spec={move.specialization ?? 'neutral'} ready={ready} onConfirm={confirm} />}
        {!kind && (
          <button className="btn-icon btn-sm-on h-8 w-8 disabled:opacity-30" disabled={!ready} onClick={() => confirm()} title="Confirm the move" aria-label="Confirm the move">
            <Check size={16} />
          </button>
        )}
        {!ready && kind && <span className="text-[10px] text-amber-200">Choose the Enhancement reward first</span>}
        <button className="btn-icon ml-auto" onClick={onCancel} title="Cancel" aria-label="Cancel">
          <X size={14} />
        </button>
      </div>
    </div>
  );
}

/** The Materials / Knowledge a Past gain spot gives (its own counter, else by specialization). */
function gainOf(space: WorkerSpaceDef, spec: 'preferred' | 'secondary' | 'neutral') {
  const def = ACTIONS[SEGMENT_BY_ID.get(space.segmentId)!.actionId];
  return def.kind === 'gain' ? { n: space.value ?? def.amounts[spec], resource: def.resource } : { n: 0, resource: 'materials' as const };
}

function GainButton({ space, spec, ready, onConfirm }: { space: WorkerSpaceDef; spec: 'preferred' | 'secondary' | 'neutral'; ready: boolean; onConfirm: (choice?: ActionChoice) => void }) {
  const g = gainOf(space, spec);
  return (
    <button className="btn-sm h-8 gap-1 px-3 disabled:opacity-40" disabled={!ready} onClick={() => onConfirm(undefined)} title={`Gain ${g.n} ${g.resource} (+1 into the basin)`} aria-label={`Gain ${g.resource}`}>
      +{g.n} <ResourceIcon kind={g.resource} size={14} />
    </button>
  );
}

/** RD-85: Ancient Archives spots 1–4 — gain Knowledge, or take an Examination for 1/2/3/4 Credits and +1 TF. */
function ExamineChoice({ game, space, spec, ready, onConfirm }: {
  game: GameState; space: WorkerSpaceDef; spec: 'preferred' | 'secondary' | 'neutral'; ready: boolean; onConfirm: (choice?: ActionChoice) => void;
}) {
  const player = game.players[game.currentPlayer] as PlayerState;
  const cost = tokenPrice(game, 'examine', spotTokenDiscount(space));
  const afford = canAfford(player.inventory, cost);
  return (
    <>
      <span className="text-[11px] text-slate-300">Ancient Archives — gain Knowledge, or take an Examination:</span>
      <GainButton space={space} spec={spec} ready={ready} onConfirm={onConfirm} />
      <span className="text-[11px] text-slate-400">or</span>
      {TOKEN_TYPES.examine.map((type) => {
        const why = tokenBlocked(player, 'examine', type) ?? (afford ? null : 'Not enough Credits');
        return (
          <button key={type} className="btn-icon h-9 w-9 disabled:opacity-30" disabled={!ready || !!why} onClick={() => onConfirm({ kind: 'examine', type })} title={why ?? `${typeLabel(type)} Examination`} aria-label={`Take ${/^[AEIOU]/.test(typeLabel(type)) ? 'an' : 'a'} ${typeLabel(type)} Examination`}>
            <TypeToken type={type} size={20} />
          </button>
        );
      })}
      <span className="flex items-center gap-1 text-[11px]" title="Price of the Examination on this spot, and the Fracture it brings">
        <Cost pile={cost} paid /> +1 <ResourceIcon kind="tf" size={13} />
      </span>
    </>
  );
}

/**
 * RD-86: Material Recovery spots 1–4 — gain Materials, or Acquisition: give up a Technology / Facility / Project
 * (hand) for an Examination / License / Contract of every type it requires that you neither hold as a token nor
 * have in play (RD-106), plus 3/2/1/0 Credits. Each card button shows the tokens it gives.
 */
function AcquireChoice({ game, space, spec, ready, onConfirm }: {
  game: GameState; space: WorkerSpaceDef; spec: 'preferred' | 'secondary' | 'neutral'; ready: boolean; onConfirm: (choice?: ActionChoice) => void;
}) {
  const offers = acquireOffers(game, game.currentPlayer);
  const credits = acquireCredits(space);
  return (
    <>
      <span className="text-[11px] text-slate-300">Material Recovery — gain Materials, or give up a card from your hand for tokens of the types it requires{credits ? ` and +${credits} Credits` : ''}:</span>
      <GainButton space={space} spec={spec} ready={ready} onConfirm={onConfirm} />
      {offers.length > 0 && <span className="text-[11px] text-slate-400">or give up</span>}
      {offers.map((o) => {
        const card = getCard(o.cardId);
        const Icon = CATEGORY_ICON[card.category];
        const gives = `${o.types.map(typeLabel).join(', ')} ${TOKEN_NAME[o.how]}${o.types.length > 1 ? 's' : ''}`;
        return (
          <button
            key={`${o.from}-${o.cardId}`}
            className="btn-sm h-9 gap-1 px-2 disabled:opacity-30"
            disabled={!ready || !o.legal}
            onClick={() => onConfirm({ kind: 'acquire', cardId: o.cardId, from: o.from })}
            title={o.reason ?? `Give up ${card.name}${o.from === 'hand' ? ' (from hand)' : ''} for ${gives}${credits ? ` and +${credits} Credits` : ''}`}
            aria-label={`Give up ${card.name}${o.from === 'hand' ? ' from hand' : ''}`}
          >
            <Icon size={13} color={CATEGORY_COLOR[card.category]} /> {card.name}{o.from === 'hand' ? ' ✋' : ''}
            {o.types.length > 0 && <ArrowRight size={12} className="text-brass-200" />}
            {o.types.map((t) => <TypeToken key={t} type={t} size={16} />)}
          </button>
        );
      })}
      {offers.length === 0 && <span className="text-[11px] text-slate-400">(no Technology, Facility or Project in your hand to give up)</span>}
    </>
  );
}

/** RD-62: pick the reward of an Enhancement tile — one resource of any type, or an Artifact / a Mastery. */
function TileRewardPick({ wheel, kind, value, onPick }: {
  wheel: 'gate' | 'profession'; kind: 'anyResource' | 'artifactOrMastery'; value?: TilePick; onPick: (p: TilePick) => void;
}) {
  const ArtifactIcon = CATEGORY_ICON.artifact;
  const MasteryIcon = CATEGORY_ICON.mastery;
  const options: { pick: TilePick; node: React.ReactNode; label: string }[] =
    kind === 'anyResource'
      ? (['materials', 'knowledge', 'credits', 'energy'] as const).map((k) => ({ pick: k, node: <ResourceIcon kind={k} size={15} />, label: `1 ${k}` }))
      : [
          { pick: 'artifact', node: <ArtifactIcon size={15} color={CATEGORY_COLOR.artifact} />, label: '1 Artifact' },
          { pick: 'mastery', node: <MasteryIcon size={15} color={CATEGORY_COLOR.mastery} />, label: '1 Mastery' },
        ];
  return (
    <div className="flex items-center gap-1.5" aria-label={`${wheel} tile reward`}>
      <Puzzle size={13} className="text-teal-200" aria-hidden />
      <span className="text-[10px] uppercase tracking-[0.15em] text-teal-200">{wheel === 'gate' ? 'Gate' : 'Profession'} tile</span>
      {options.map((o) => (
        <button
          key={o.pick}
          className={`btn-icon h-8 w-8 ${value === o.pick ? 'btn-sm-on' : ''}`}
          onClick={() => onPick(o.pick)}
          aria-pressed={value === o.pick}
          title={`Take ${o.label}`}
          aria-label={`Take ${o.label}`}
        >
          {o.node}
        </button>
      ))}
    </div>
  );
}

/**
 * RD-69: Scientific Council — the player first chooses one of its two actions: draw Agendas (keep 1) or
 * recruit a worker. Choosing Recruit opens the worker picker (with a way back).
 */
function CouncilChoice({ game, move, ready, onConfirm }: { game: GameState; move: MoveOption; ready: boolean; onConfirm: (choice: ActionChoice) => void }) {
  const [mode, setMode] = useState<'choose' | 'recruit'>('choose');
  const spec = move.specialization ?? 'neutral';
  const space = move.to.zone === 'board' ? getSpace(move.to.spaceId) : undefined;
  const offer = recruitOffer(game, game.currentPlayer, spec, space);
  const def = ACTIONS.M5;
  const draws = space?.value ?? (def.kind === 'card' ? (def.draws?.[spec] ?? 0) : 0);
  const AgendaIcon = CATEGORY_ICON.agenda;
  if (mode === 'recruit') {
    return (
      <>
        <button className="btn-sm h-8 px-2" onClick={() => setMode('choose')} title="Back to the two actions" aria-label="Back to the Council choice">
          ←
        </button>
        <RecruitPicker game={game} move={move} onConfirm={onConfirm} />
      </>
    );
  }
  return (
    <>
      <span className="text-[11px] text-slate-300">Scientific Council — choose one action:</span>
      <button
        className="btn-sm h-8 gap-1 px-3 disabled:opacity-40"
        disabled={!ready}
        onClick={() => onConfirm({ kind: 'recruit', professions: [] })}
        title={`Draw ${draws} Research Agenda${draws === 1 ? '' : 's'} and keep 1`}
        aria-label="Take an Agenda"
      >
        <AgendaIcon size={14} color={CATEGORY_COLOR.agenda} /> Agenda ({draws}→1)
      </button>
      <span className="text-[11px] text-slate-400">or</span>
      <button
        className="btn-sm h-8 gap-1 px-3 disabled:opacity-40"
        disabled={!!offer.blocked}
        onClick={() => setMode('recruit')}
        title={offer.blocked ?? `Recruit ${offer.count} worker for ${Object.entries(offer.cost).filter(([, v]) => v).map(([k, v]) => `${v} ${k}`).join(', ')}`}
        aria-label="Recruit a worker"
      >
        <UserPlus size={14} /> Recruit <Cost pile={offer.cost} paid />
      </button>
    </>
  );
}

function RecruitPicker({ game, move, onConfirm }: { game: GameState; move: MoveOption; onConfirm: (choice: ActionChoice) => void }) {
  const spec = move.specialization ?? 'neutral';
  const offer = recruitOffer(game, game.currentPlayer, spec, move.to.zone === 'board' ? getSpace(move.to.spaceId) : undefined);
  const [picked, setPicked] = useState<Profession[]>([]);
  const error = validateRecruit(offer, picked, game.config.maxWorkersPerProfession, game.config.mandatoryActions);
  const full = picked.length >= offer.count;
  const cap = game.config.maxWorkersPerProfession;

  return (
    <>
      <span
        className="flex items-center gap-1 rounded bg-black/30 px-1.5 py-1"
        title={offer.count > 1 ? `Recruit ${offer.count}: one for this cost, ${offer.count - 1} free (RD-60)` : 'Recruit one worker for this cost'}
      >
        <UserPlus size={13} className="text-brass-200" />
        {game.config.mandatoryActions ? offer.count : `≤${offer.count}`}
        <Cost pile={offer.cost} />
        {offer.count > 1 && <span className="text-[10px] text-emerald-300">(1 paid + {offer.count - 1} free)</span>}
      </span>
      {!offer.blocked &&
        PROFESSIONS.map((p) => {
          const ok = offer.eligible.includes(p) && offer.owned[p] + picked.filter((x) => x === p).length < cap;
          return (
            <button
              key={p}
              className="btn-icon h-8 w-8 disabled:opacity-30"
              disabled={!ok || full}
              onClick={() => setPicked((x) => [...x, p])}
              title={`${PROFESSION_LABEL[p]} (${offer.owned[p]}/${cap})`}
              aria-label={`Recruit ${PROFESSION_LABEL[p]}`}
            >
              <ProfessionIcon profession={p} size={16} color={PROFESSION_COLOR[p]} />
            </button>
          );
        })}
      {picked.map((p, i) => (
        <button
          key={i}
          className="btn-icon btn-sm-on h-8 w-8"
          onClick={() => setPicked((x) => x.filter((_, j) => j !== i))}
          title={`Remove ${PROFESSION_LABEL[p]}`}
          aria-label={`Remove ${PROFESSION_LABEL[p]}`}
        >
          <ProfessionIcon profession={p} size={16} />
        </button>
      ))}
      <button
        className="btn-icon btn-sm-on h-8 w-8 disabled:opacity-30"
        disabled={picked.length === 0 || !!error}
        onClick={() => onConfirm({ kind: 'recruit', professions: picked })}
        title={error ?? 'Recruit'}
        aria-label="Recruit selected"
      >
        <UserPlus size={16} />
      </button>

      {!offer.blocked && picked.length < offer.count && (
        // Say plainly how many workers are still to pick: the Recruit button stays off until then (RD-60).
        <span className="text-[11px] text-amber-200" role="status">
          {picked.length}/{offer.count} picked — choose {offer.count - picked.length} more worker{offer.count - picked.length > 1 ? 's' : ''}
          {offer.count > 1 ? ` (${offer.count - 1} free)` : ''}
          {!game.config.mandatoryActions && picked.length > 0 ? ', or recruit now' : ''}
        </span>
      )}
      {offer.blocked && <span className="text-amber-200">{offer.blocked}</span>}
    </>
  );
}

type ExchangeKey = 'energy' | 'credits' | 'materials' | 'knowledge';

/** RD-53: pay any Energy / Credits; each unit gives the spot's rate in Materials and/or Knowledge. */
function ExchangePicker({ game, move, onConfirm }: { game: GameState; move: MoveOption; onConfirm: (choice: ActionChoice) => void }) {
  const spec = move.specialization ?? 'neutral';
  const space = move.to.zone === 'board' ? getSpace(move.to.spaceId) : undefined;
  const rate = exchangeRate(spec, space);
  const player = game.players[game.currentPlayer]!;
  const [energy, setEnergy] = useState(0);
  const [credits, setCredits] = useState(0);
  const [materials, setMaterials] = useState(0);
  const total = (energy + credits) * rate;
  const m = Math.min(materials, total);
  const choice: ActionChoice = { kind: 'exchange', pay: { energy, credits }, gain: { materials: m, knowledge: total - m } };
  const error = validateExchange(player, spec, choice, space, game.config.mandatoryActions);

  const stepper = (kind: ExchangeKey, value: number, set: (n: number) => void, max: number, label: string) => (
    <span className="flex items-center gap-0.5 rounded bg-black/30 px-1 py-0.5" title={label}>
      <button className="btn-icon h-6 w-6 disabled:opacity-30" disabled={value <= 0} onClick={() => set(value - 1)} aria-label={`Less ${label}`}>
        <Minus size={12} />
      </button>
      <span className="flex min-w-[2.2rem] items-center justify-center gap-0.5 font-mono">
        {value}
        <ResourceIcon kind={kind} size={14} />
      </span>
      <button className="btn-icon h-6 w-6 disabled:opacity-30" disabled={value >= max} onClick={() => set(value + 1)} aria-label={`More ${label}`}>
        <Plus size={12} />
      </button>
    </span>
  );

  return (
    <>
      <span className="text-brass-200" title={`Each Energy or Credit gives ${rate} Materials or Knowledge`}>1 → {rate}</span>
      {stepper('energy', energy, setEnergy, player.inventory.energy, 'Energy paid')}
      {stepper('credits', credits, setCredits, player.inventory.credits, 'Credits paid')}
      <ArrowRight size={14} className="text-brass-200" />
      {stepper('materials', m, setMaterials, total, 'Materials gained')}
      <span className="flex items-center gap-0.5 rounded bg-black/30 px-2 py-1 font-mono" title="Knowledge gained (the rest)">
        {total - m}
        <ResourceIcon kind="knowledge" size={14} />
      </span>
      <button
        className="btn-icon btn-sm-on h-8 w-8 disabled:opacity-30"
        disabled={total === 0 || !!error}
        onClick={() => onConfirm(choice)}
        title={error ?? 'Exchange'}
        aria-label="Confirm exchange"
      >
        <Check size={16} />
      </button>
      {!game.config.mandatoryActions && (
        <button
          className="btn-icon h-8 w-8"
          onClick={() => onConfirm({ kind: 'exchange', pay: { energy: 0, credits: 0 }, gain: { materials: 0, knowledge: 0 } })}
          title="Take the space without exchanging"
          aria-label="Do not exchange"
        >
          <Ban size={16} />
        </button>
      )}
    </>
  );
}
