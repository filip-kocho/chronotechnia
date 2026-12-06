import { selectedSymbols } from "../../game/engine/EnhancementEngine";
import { useState } from "react";
import {
  Ban,
  Footprints,
  Hand,
  MousePointerClick,
  RotateCw,
  Undo2,
  Users,
  Puzzle,
  RefreshCcwDot,
} from "lucide-react";
import { PROFESSION_RETURN_REWARD } from "../../game/data/board";
import type { MoveOption } from "../../game/engine/MovementEngine";
import { previewCheck, useGameStore } from "../../game/state/gameStore";
import { PROFESSIONS, type Profession } from "../../game/types/board";
import type { GameState, Worker } from "../../game/types/game";
import { PILE_KEYS } from "../../game/types/resources";
import { AssetsPanel } from "../cards/AssetsPanel";
import { Cost } from "../cards/CardView";
import { DecisionPanel } from "../cards/DecisionPanel";
import { WorkerPiece } from "../board/WorkerPiece";
import { ChoicePrompt } from "../ui/ChoicePrompt";
import {
  GATE_GLYPH,
  GATE_NAME,
  PROFESSION_COLOR,
  PROFESSION_ICON,
  PROFESSION_LABEL,
  LegacyIcon,
  ProfessionIcon,
  RESOURCE_LABEL,
  ResourceIcon,
  TriangleMark,
} from "../ui/icons";
import { getEnhancement } from "../../game/data/cards";
import {
  GATE_WHEEL_SIZE,
  selectedGateSector,
  selectedProfessionSector,
} from "../../game/engine/RotationEngine";
import { explorerSpotId } from "../../game/engine/LabCardEngine";
import { canPlaceWorker } from "../../game/engine/TurnEngine";
import {
  recalibrateOptions,
  type RecalibrateOption,
} from "../../game/engine/MovementEngine";
import { EXCHANGES } from "../../game/engine/TurnEngine";
import { exchangePrice, personalExchanges } from "../../game/engine/PassiveEngine";
import type { ExchangeResource } from "../../game/types/cards";
import { TileSymbols, TileGainSvg } from "../cards/EnhancementTile";
import { enhancementText } from "../cards/cardText";
import { plainText } from "../ui/IconText";
import { Blueprint, Hourglass, OrnateCorners, OrnateRule, Skyline } from "../ui/Ornate";
import { FutureDial } from "./FutureDial";
import { useWheelArrows } from "./useWheelArrows";
import { Wheel } from "./Wheel";

export interface LabInteraction {
  movableWorkers: Set<string>;
  selectedWorkerId: string | null;
  onWorker: (id: string) => void;
  /** Legal returns to card worker spots for the current selection. */
  cardMoves: MoveOption[];
  onCardMove: (m: MoveOption) => void;
}

const enhancementLabels = (
  ids: (string | null)[] | undefined,
): ([string, string] | null)[] =>
  (ids ?? []).map((id) => {
    if (!id) return null;
    const card = getEnhancement(id);
    return [card.name, plainText(enhancementText(card.effect))];
  });

/**
 * The active player's Personal Laboratory — the single place for that player's commands.
 * `game` is the committed state; `display` has the previewed rotation applied.
 */
export function PlayerBoard({
  game,
  display,
  playerIndex,
  interactive,
  lab,
  onBackToActive,
}: {
  game: GameState;
  display: GameState;
  playerIndex: number;
  interactive: boolean;
  lab: LabInteraction;
  onBackToActive?: () => void;
}) {
  const {
    preview,
    previews,
    commitWith,
    commitPass,
    clearPreview,
    undo,
    undoStack,
    error,
    pendingChoice,
    setPendingChoice,
    commitMove,
    dispatch,
  } = useGameStore();
  const player = display.players[playerIndex]!;
  const gateSel = selectedGateSector(player);
  const profSel = selectedProfessionSector(display);
  // All professions the selected Profession sector gives (an Enhancement tile may give several).
  const selProf = new Set(selectedSymbols(display, playerIndex, "profession") as Profession[]);
  const mine = display.workers.filter((w) => w.owner === playerIndex);
  const start = mine.filter((w) => w.location.zone === "lab-start");
  const phase = game.turn.phase;
  const check = previewCheck(game, preview);

  const arrowsFor = useWheelArrows(game, interactive);
  // RD-78: under free rotation the previewed turns of all wheels are shown on `display`.
  const free = game.config.freeRotation;
  const hasPreview = !!preview || previews.length > 0;
  const turnState = free && previews.length ? display : game;

  const passInstead = game.config.passRule === "insteadOfRotation";
  // RD-63: Recalibrate replaces the rotation; passing is only allowed when no Recalibrate is possible.
  const recalOptions =
    interactive && phase === "rotate" ? recalibrateOptions(turnState) : [];
  const [recalOpen, setRecalOpen] = useState(false);
  // RD-63: no free pass — only when no worker can be placed (no rotation leads to a move) and none can Recalibrate.
  const canPlace =
    interactive &&
    phase === "rotate" &&
    game.config.recalibrate &&
    canPlaceWorker(turnState);
  const passBlockedByRecal =
    game.config.recalibrate && (recalOptions.length > 0 || canPlace);
  const passEnabled =
    interactive &&
    !passBlockedByRecal &&
    (passInstead
      ? phase === "rotate" // RD-51: pass instead of turning a wheel
      : (phase === "rotate" &&
          !!check?.ok &&
          preview?.mechanism !== "future") ||
        (phase === "move" && !game.turn.mustQualify));
  const passTitle = [
    canPlace
      ? "You can still place a worker (turn a wheel and move) — Pass only when you can neither move nor Recalibrate"
      : passBlockedByRecal
        ? "You can Recalibrate — Pass is only allowed when you cannot"
        : passInstead
          ? "Pass: no worker can move or Recalibrate"
          : "Pass",
    !passBlockedByRecal && game.config.passPersonalTf > 0
      ? `you receive ${game.config.passPersonalTf} Temporal Fracture`
      : "",
    !passBlockedByRecal && game.config.passContamination
      ? "1 TF on your selected Gate sector, Profession sector and the Future Portal"
      : "",
  ]
    .filter(Boolean)
    .join(": ");
  const resetEnabled = interactive && (hasPreview || undoStack.length > 0);

  return (
    <section
      className="lab-frame ornate-lab relative flex flex-col gap-3 rounded-2xl px-5 pb-0 pt-4"
      style={{ ["--player" as string]: player.color }}
      aria-label={`${player.name}'s Personal Laboratory`}
    >
      <Blueprint />
      <OrnateCorners size={92} />
      <header className="lab-header flex flex-wrap items-center gap-x-3 gap-y-1 pl-8 pr-8">
        <span
          className="player-seal h-4 w-4 rounded-full"
          style={{ background: player.color }}
        />
        <h2
          className="player-name font-display text-xl font-bold tracking-widest"
          style={{ color: player.color }}
        >
          {player.name.toUpperCase()}
        </h2>
        <OrnateRule className="min-w-8 flex-1" />
        {interactive ? (
          <ol
            className="flex items-center gap-1.5"
            aria-label={`Turn ${game.turnNumber}, phase ${phase}`}
          >
            <li className="brass-badge mr-1 font-display text-sm font-bold text-brass-100">
              #{game.turnNumber}
            </li>
            {(
              [
                ["rotate", RotateCw, "Turn a wheel"],
                ["move", Footprints, "Move a worker or pass"],
                ["decide", Hand, "Choose a card"],
              ] as const
            ).map(([p, Icon, t]) => {
              const on =
                phase === p ||
                (p === "rotate" && phase === "rotate" && !!preview);
              return (
                <li
                  key={p}
                  title={t}
                  className={`phase-pip ${on ? "phase-pip-on" : ""}`}
                >
                  <Icon size={14} />
                </li>
              );
            })}
          </ol>
        ) : (
          onBackToActive && (
            <button className="btn-sm ml-auto" onClick={onBackToActive}>
              ← active player
            </button>
          )
        )}
      </header>

      <div className="flex flex-wrap justify-center gap-1.5" aria-label="Inventory">
        {PILE_KEYS.map((k) => (
          <span
            key={k}
            title={RESOURCE_LABEL[k]}
            className={`chip ${k === "tf" ? "chip-tf" : ""}`}
          >
            <ResourceIcon kind={k} size={17} />
            {/* Keyed on the value so the pop animation replays whenever it changes. */}
            <span key={player.inventory[k]} className="value-pop chip-num">
              {player.inventory[k]}
            </span>
          </span>
        ))}
        <span className="chip" title="Legacy Points">
          <LegacyIcon size={17} />
          <span className="chip-num">{player.legacyPoints}</span>
        </span>
        <span
          className="chip"
          title={`Workforce ${mine.length}/${game.config.maxWorkersTotal}`}
        >
          <Users size={16} className="text-brass-200" />
          <span className="chip-num">{mine.length}</span>
        </span>
      </div>

      {/* ── Mechanisms ─────────────────────────────────────────── */}
      <div className="relative grid grid-cols-2 gap-x-4 gap-y-1">
        <Hourglass className="hourglass pointer-events-none absolute left-1/2 top-[66%] z-0 h-[30%] -translate-x-1/2" />
        <ExplorerSpot game={display} playerIndex={playerIndex} lab={lab} />
        <figure
          className="flex flex-col items-center"
          title={`Selected Gate: ${GATE_NAME[player.gateWheel.tiles[gateSel]!]}`}
        >
          <div className="aspect-[364/332] w-full">
            <Wheel
              id={`gw-${playerIndex}`}
              title={`${player.name} Gate wheel`}
              sectorCount={GATE_WHEEL_SIZE}
              rotation={player.gateWheel.rotation}
              selectedSector={gateSel}
              sectors={player.gateWheel.sectors}
              accent="#f1c75b"
              tileLabel={(i) => GATE_NAME[player.gateWheel.tiles[i]!]}
              arrows={arrowsFor("gate")}
              enhancements={enhancementLabels(player.gateWheel.enhancements)}
              renderTile={(i) => {
                const t = player.gateWheel.tiles[i]!;
                const installed = installedTile(
                  player.gateWheel.enhancements?.[i],
                );
                if (installed) return installed;
                return (
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={28}
                    fontFamily="Cinzel, serif"
                    fill={t === "origin" ? "#cdbcff" : "#f0d897"}
                  >
                    {GATE_GLYPH[t]}
                  </text>
                );
              }}
            />
          </div>
        </figure>
        <figure
          className="flex flex-col items-center"
          title={`Selected profession: ${PROFESSION_LABEL[player.professionWheel.tiles[profSel]!]}`}
        >
          <div className="aspect-[364/332] w-full">
            <Wheel
              id={`pw-${playerIndex}`}
              title={`${player.name} Profession wheel (shared rotation)`}
              sectorCount={5}
              rotation={display.board.professionRotation}
              selectedSector={profSel}
              sectors={player.professionWheel.sectors}
              accent="#a9d3ef"
              tileLabel={(i) =>
                PROFESSION_LABEL[player.professionWheel.tiles[i]!]
              }
              arrows={arrowsFor("profession")}
              enhancements={enhancementLabels(
                player.professionWheel.enhancements,
              )}
              renderTile={(i) => {
                const prof = player.professionWheel.tiles[i]!;
                const installed = installedTile(
                  player.professionWheel.enhancements?.[i],
                );
                if (installed) return installed;
                const Icon = PROFESSION_ICON[prof];
                return (
                  <g>
                    <circle
                      r={17}
                      fill={PROFESSION_COLOR[prof]}
                      opacity={0.22}
                    />
                    <Icon
                      x={-13}
                      y={-13}
                      width={26}
                      height={26}
                      color={PROFESSION_COLOR[prof]}
                      strokeWidth={2.2}
                    />
                  </g>
                );
              }}
            />
          </div>
        </figure>
      </div>

      <div
        className={`grid ${interactive && game.config.freeRotation ? "grid-cols-[190px_auto_minmax(0,1fr)]" : "grid-cols-[190px_minmax(0,1fr)]"} items-center gap-3`}
      >
        <div className="aspect-[364/332] w-full" title="Future ring">
          <FutureDial
            futureSteps={display.board.futureSteps}
            arrows={arrowsFor("future")}
          />
        </div>
        {/* RD-76: free exchanges, right of the Future dial. */}
        {interactive && game.config.freeRotation && (
          <ExchangePanel
            game={game}
            onExchange={(give, get) =>
              dispatch({ type: "EXCHANGE", give, get })
            }
          />
        )}
        <div className="flex flex-col gap-2">
          {interactive && (
            <div className="flex flex-wrap items-center gap-2">
              {game.config.recalibrate && recalOptions.length > 0 ? (
                // RD-63: one button — Recalibrate while possible…
                <button
                  className={`tile-btn tile-btn-icon ${recalOpen ? "tile-btn-on" : ""}`}
                  onClick={() => setRecalOpen((o) => !o)}
                  title="Recalibrate instead of turning a wheel: bring a worker of the selected Gate column or profession home (+1 TF on that wheel sector)"
                  aria-label="Recalibrate"
                  aria-pressed={recalOpen}
                >
                  <RefreshCcwDot size={22} />
                </button>
              ) : (
                // …and Pass only when no Recalibrate is possible.
                <button
                  className="tile-btn tile-btn-icon"
                  disabled={!passEnabled}
                  onClick={commitPass}
                  title={passTitle}
                  aria-label="Pass"
                >
                  <Ban size={22} />
                </button>
              )}
              <button
                className="tile-btn tile-btn-icon"
                disabled={!resetEnabled}
                onClick={() => (hasPreview ? clearPreview() : undo())}
                title={hasPreview ? "Reset the wheels to the start of your turn" : "Undo"}
                aria-label={hasPreview ? "Reset preview" : "Undo"}
              >
                <Undo2 size={22} />
              </button>
              {check?.plan && (
                <span
                  className="flex items-center gap-1.5 rounded-lg bg-black/30 px-2 py-1 text-xs"
                  title="Cost of the previewed rotation"
                >
                  <Cost pile={check.plan.cost} />
                  {check.ok && (
                    <MousePointerClick
                      size={14}
                      className="text-teal-300"
                      aria-label="now click a destination"
                    />
                  )}
                </span>
              )}
            </div>
          )}
          {interactive && recalOpen && recalOptions.length > 0 && (
            <RecalibratePanel
              game={game}
              options={recalOptions}
              onPick={(workerId, via) => {
                setRecalOpen(false);
                // RD-78: previewed wheel turns are paid together with the Recalibrate.
                if (free) commitWith({ type: "RECALIBRATE", workerId, via });
                else {
                  clearPreview();
                  dispatch({ type: "RECALIBRATE", workerId, via });
                }
              }}
            />
          )}
          {interactive && game.turn.quickReturn && (
            <p className="rounded-md bg-violet-950/60 px-2 py-1 text-[11px] text-violet-100">
              Quick Origin: your worker returns to the Lab now — click ⊙ for its
              return track, or a card spot it can use.
            </p>
          )}
          {interactive && phase === "rotate" && !preview && (
            <p className="hint-plate text-[11px] text-slate-300">
              {game.config.freeRotation
                ? canPlace || recalOptions.length
                  ? "Turn any wheels you can pay for (optional), then click where a worker goes — or Recalibrate (↺). Exchanges are free at any time."
                  : "No worker can move or Recalibrate: Pass (⊘)."
                : passInstead
                  ? game.config.recalibrate
                    ? recalOptions.length
                      ? "Turn ONE wheel with its arrows, then click where a worker goes — or Recalibrate (↺): bring a worker home."
                      : canPlace
                        ? "Turn ONE wheel with its arrows, then click where a worker goes."
                        : "No worker can move or Recalibrate: Pass (⊘)."
                    : `Turn ONE wheel with its arrows, then click where a worker goes — or pass without turning (+${game.config.passPersonalTf} TF).`
                  : "Turn a mechanism with its arrows, then click where a worker goes."}
            </p>
          )}
          {interactive &&
            (game.turn.mustQualify || preview?.mechanism === "future") &&
            check?.ok !== false && (
              <p className="text-[11px] text-violet-200">
                Future ring: move Present → Future or return through ⊙. No
                passing.
              </p>
            )}
          {interactive && !game.config.freeRotation && check && !check.ok && (
            <p className="whitespace-pre-line rounded-md bg-red-950/60 px-2 py-1 text-[11px] text-red-200">
              {check.error}
            </p>
          )}
          {interactive && error && (
            <p
              className="whitespace-pre-line rounded-md bg-red-950/60 px-2 py-1 text-[11px] text-red-200"
              role="alert"
            >
              {error}
            </p>
          )}
        </div>
      </div>

      {interactive && pendingChoice && (
        <ChoicePrompt
          key={`${pendingChoice.workerId}`}
          game={display}
          move={pendingChoice}
          onConfirm={(choice, picks) =>
            commitMove(pendingChoice, choice, picks)
          }
          onCancel={() => setPendingChoice(null)}
        />
      )}
      {interactive && phase === "decide" && <DecisionPanel game={game} />}

      {/* ── Return tracks and entrance ─────────────────────────── */}
      <div className="grid grid-cols-5 gap-2">
        {PROFESSIONS.map((p) => (
          <ReturnTrack
            key={p}
            profession={p}
            workers={mine.filter(
              (w) => w.profession === p && w.location.zone === "lab-return",
            )}
            owned={mine.filter((w) => w.profession === p).length}
            cap={game.config.maxWorkersPerProfession}
            color={player.color}
            lab={lab}
            selProf={selProf}
          />
        ))}
      </div>
      {/* RD-74: workers in the Lab stand only on their return track or card spots; the old Lab entrance shows only when used. */}
      {start.length > 0 && (
        <div
          className="hand-tray flex min-h-11 flex-wrap items-center gap-1 rounded-lg px-2 py-1"
          title="Lab entrance: workers awaiting first deployment"
        >
          {start.map((w) => (
            <LabWorker
              key={w.id}
              worker={w}
              color={player.color}
              lab={lab}
              highlight={selProf.has(w.profession)}
            />
          ))}
        </div>
      )}

      <Skyline className="skyline -mx-5 mt-1 block h-[92px] w-[calc(100%+2.5rem)]" seed={playerIndex + 3} />
      <div className="lab-assets -mx-5 px-5 pb-4 pt-3">
        <AssetsPanel
          game={display}
          playerIndex={playerIndex}
          cardMoves={interactive ? lab.cardMoves : []}
          onCardMove={lab.onCardMove}
          showPrivate={interactive}
          labWorkers={{ movable: lab.movableWorkers, selected: lab.selectedWorkerId, onWorker: lab.onWorker }}
        />
      </div>
    </section>
  );
}

function ReturnTrack({
  profession,
  workers,
  owned,
  cap,
  color,
  lab,
  selProf,
}: {
  profession: Profession;
  workers: Worker[];
  owned: number;
  cap: number;
  color: string;
  lab: LabInteraction;
  /** Profession selected on the Profession wheel: its workers get a gold halo. */
  selProf: Set<Profession>;
}) {
  const Icon = PROFESSION_ICON[profession];
  const reward = PROFESSION_RETURN_REWARD[profession];
  // RD-75 / RD-99: only the last worker in the column can be deployed, so only it is marked for the selected profession.
  const lastSpot = Math.max(-1, ...workers.flatMap((x) => (x.location.zone === "lab-return" ? [x.location.spot] : [])));
  return (
    <div
      className="track-col rounded-lg p-1.5"
      style={{ ["--prof" as string]: PROFESSION_COLOR[profession] }}
    >
      <div
        className="mb-1.5 flex flex-col items-center leading-none"
        title={`${PROFESSION_LABEL[profession]}: ${owned}/${cap} workers`}
      >
        <Icon size={24} color={PROFESSION_COLOR[profession]} className="track-icon" />
        <span className="mt-1 font-display text-[11px] font-bold tracking-wide" style={{ color: PROFESSION_COLOR[profession] }}>
          {PROFESSION_LABEL[profession]}
        </span>
        <span className="mt-0.5 text-[7.5px] uppercase tracking-[0.18em] text-slate-400">
          Return · {owned}/{cap}
        </span>
      </div>
      <ol className="flex flex-col gap-1">
        {[0, 1, 2, 3, 4].map((spot) => {
          const w = workers.find(
            (x) => x.location.zone === "lab-return" && x.location.spot === spot,
          );
          return (
            <li
              key={spot}
              className="track-slot flex h-8 items-center justify-between rounded-md px-1"
              title={
                reward === "removeTf"
                  ? `Spot ${spot + 1}: remove ${spot + 1} TF`
                  : `Spot ${spot + 1}: +${spot + 1} ${RESOURCE_LABEL[reward]}`
              }
            >
              {w ? (
                <LabWorker
                  worker={w}
                  color={color}
                  lab={lab}
                  small
                  highlight={selProf.has(profession) && spot === lastSpot}
                />
              ) : (
                <span className="w-6" />
              )}
              <span className="flex items-center gap-0.5 font-mono text-[11px] text-slate-300">
                <TriangleMark
                  up={reward !== "removeTf"}
                  size={10}
                  aria-label={reward === "removeTf" ? "remove" : "gain"}
                />
                {spot + 1}
                <ResourceIcon
                  kind={reward === "removeTf" ? "tf" : reward}
                  size={12}
                />
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function LabWorker({
  worker,
  color,
  lab,
  small,
  highlight,
}: {
  worker: Worker;
  color: string;
  lab: LabInteraction;
  small?: boolean;
  highlight?: boolean;
}) {
  const s = small ? 26 : 40;
  return (
    <svg
      width={s}
      height={s}
      viewBox="-24 -24 48 48"
      className="overflow-visible"
    >
      <WorkerPiece
        worker={worker}
        color={color}
        movable={lab.movableWorkers.has(worker.id)}
        selected={lab.selectedWorkerId === worker.id}
        onClick={() => lab.onWorker(worker.id)}
        size={small ? 13 : 14}
        highlight={highlight}
      />
    </svg>
  );
}

/**
 * RD-61: the Explorer worker spot between the wheels. A returning Explorer placed here installs (and pays for)
 * a Wheel Enhancement from the market; it stays until that Explorer is deployed again.
 */
function ExplorerSpot({
  game,
  playerIndex,
  lab,
}: {
  game: GameState;
  playerIndex: number;
  lab: LabInteraction;
}) {
  const player = game.players[playerIndex]!;
  const occupant = game.workers.find(
    (w) =>
      w.location.zone === "lab-card" &&
      w.location.cardId === explorerSpotId(playerIndex),
  );
  const installs = lab.cardMoves.filter(
    (m) => m.to.zone === "lab-card" && m.to.mode === "install",
  );
  const ready = installs.length > 0;
  const Icon = PROFESSION_ICON.explorer;
  const title = occupant
    ? "Explorer spot — occupied until this Explorer is deployed again"
    : ready
      ? "Explorer spot — click to choose a Wheel Enhancement and the sector to install it on"
      : "Explorer spot — a returning Explorer may install (and pay for) a Wheel Enhancement here";
  return (
    <button
      type="button"
      className={`absolute left-1/2 top-[50%] z-10 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full p-1 ${
        ready ? "hand-blink cursor-pointer" : "cursor-default"
      }`}
      onClick={() =>
        ready &&
        document
          .getElementById("install-panel")
          ?.scrollIntoView({ behavior: "smooth", block: "center" })
      }
      title={title}
      aria-label={title}
    >
      {occupant ? (
        <LabWorker worker={occupant} color={player.color} lab={lab} small />
      ) : (
        <span className="flex flex-col items-center leading-none">
          <Icon size={18} color={PROFESSION_COLOR.explorer} />
          <Puzzle size={12} className="mt-0.5 text-teal-200" />
        </span>
      )}
    </button>
  );
}

/** RD-62: an installed Enhancement tile drawn on its sector — its symbols in place of the printed one. */
/**
 * An Enhancement installed on a wheel sector, drawn like its card tile (RD-62): its symbols ("|" = or) and, under
 * them, its reward with the green ▲ / red ▼. The sector itself takes the tile's frame (Wheel).
 */
function installedTile(id: string | null | undefined) {
  if (!id) return null;
  const card = getEnhancement(id);
  if (card.effect.kind !== "tile") return null;
  const n = card.effect.symbols.length;
  return (
    <g>
      <TileSymbols symbols={card.effect.symbols} size={n === 1 ? 24 : n === 2 ? 18 : 15} />
      {card.effect.gain && (
        <g transform="translate(0 24)">
          <TileGainSvg gain={card.effect.gain} size={12} />
        </g>
      )}
    </g>
  );
}

/**
 * RD-63: choose the worker to bring home. Each worker shows the selection(s) it can come through: the
 * selected Gate (its column) and/or the selected profession; 1 TF goes on that wheel's selected sector.
 */
function RecalibratePanel({
  game,
  options,
  onPick,
}: {
  game: GameState;
  options: RecalibrateOption[];
  onPick: (workerId: string, via: "gate" | "profession") => void;
}) {
  const player = game.players[game.currentPlayer]!;
  const gate = player.gateWheel.tiles[selectedGateSector(player)]!;
  const ids = [...new Set(options.map((o) => o.workerId))];
  return (
    <div
      className="flex flex-col gap-1 rounded-lg border border-teal-300/30 bg-teal-950/30 p-2 text-[11px]"
      role="group"
      aria-label="Recalibrate"
    >
      <span className="flex items-center gap-1 text-teal-100">
        <RefreshCcwDot size={13} /> Bring one worker home — it takes the lowest
        free spot of its track (and that spot's reward); 1 TF goes on the wheel
        sector used.
      </span>
      <div className="flex flex-wrap gap-2">
        {ids.map((id) => {
          const w = game.workers.find((x) => x.id === id)!;
          const where = w.location.zone === "board" ? w.location.spaceId : "";
          return (
            <span
              key={id}
              className="flex items-center gap-1 rounded-md bg-black/30 px-1.5 py-1"
            >
              <ProfessionIcon
                profession={w.profession}
                size={15}
                color={PROFESSION_COLOR[w.profession]}
              />
              <span className="font-mono text-slate-300">{where}</span>
              {options
                .filter((o) => o.workerId === id)
                .map((o) => (
                  <button
                    key={o.via}
                    className="btn-sm h-7 px-2"
                    onClick={() => onPick(id, o.via)}
                    title={`Recalibrate ${PROFESSION_LABEL[w.profession]} from ${where} through the selected ${o.via === "gate" ? `Gate ${GATE_NAME[gate]}` : "profession"} (+1 TF on that sector)`}
                    aria-label={`Recalibrate ${PROFESSION_LABEL[w.profession]} through the ${o.via}`}
                  >
                    {o.via === "gate" ? (
                      <span className="font-display">{GATE_GLYPH[gate]}</span>
                    ) : (
                      <ProfessionIcon profession={w.profession} size={13} />
                    )}
                  </button>
                ))}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/**
 * RD-76: free exchanges, at any time on your turn — 2 Materials or 2 Knowledge → 1 Credit; 1 Credit → 1 Materials
 * or 1 Knowledge.
 */
function ExchangePanel({
  game,
  onExchange,
}: {
  game: GameState;
  onExchange: (give: ExchangeResource, get: ExchangeResource) => void;
}) {
  const inv = game.players[game.currentPlayer]!.inventory;
  // RD-101: the board's exchanges, plus the player's own 1 → 1 routes from Technologies (better rates or new ones).
  const own = personalExchanges(game, game.currentPlayer).filter((x) => !EXCHANGES.some((b) => b.give === x.give && b.get === x.get));
  const routes: { give: ExchangeResource; get: ExchangeResource; pay: number; tech: boolean }[] = [
    ...EXCHANGES.map((x) => {
      const pay = exchangePrice(game, game.currentPlayer, x.give, x.get, x.pay)!;
      return { give: x.give, get: x.get, pay, tech: pay < x.pay };
    }),
    ...own.map((x) => ({ ...x, pay: 1, tech: true })),
  ];
  const priceOf = (x: { pay: number }) => x.pay;
  return (
    <div
      className="exchange-plate flex flex-col items-center gap-1.5 p-2 text-[12px]"
      role="group"
      aria-label="Free exchanges"
    >
      <span className="flex items-center gap-2 font-display text-[12px] font-bold uppercase tracking-[0.25em] text-brass-100">
        <span className="text-brass-300">⚙</span>Exchange<span className="text-brass-300">⚙</span>
      </span>
      <div className="grid grid-cols-2 gap-1.5">
        {routes.map((x) => (
          <button
            key={`${x.give}-${x.get}`}
            className={`exchange-btn h-8 gap-1 px-2.5 disabled:opacity-40 ${x.tech ? "ring-1 ring-teal-300/60" : ""}`}
            disabled={inv[x.give] < priceOf(x)}
            onClick={() => onExchange(x.give, x.get)}
            title={`Pay ${priceOf(x)} ${RESOURCE_LABEL[x.give]} for 1 ${RESOURCE_LABEL[x.get]}${x.tech ? " (your Technology)" : ""}`}
            aria-label={`Exchange ${priceOf(x)} ${RESOURCE_LABEL[x.give]} for 1 ${RESOURCE_LABEL[x.get]}`}
          >
            {priceOf(x)}
            <ResourceIcon kind={x.give} size={12} />
            →1
            <ResourceIcon kind={x.get} size={12} />
          </button>
        ))}
      </div>
    </div>
  );
}
