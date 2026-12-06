import { useEffect, useMemo, useRef, useState } from 'react';
import { claimableAchievements } from '../../game/engine/ObjectiveEngine';
import { BookOpen, Bot, Bug, Download, Eye, EyeOff, History, Home, Library, Upload } from 'lucide-react';
import { AudioToggles } from '../ui/AudioToggles';
import { Blueprint, OrnateCorners, Skyline } from '../ui/Ornate';
import { GameOverPanel } from '../ui/GameOverPanel';
import { HandoffOverlay } from '../ui/HandoffOverlay';
import { Toasts } from '../ui/Toasts';
import { MainBoard, type BoardInteraction } from '../board/MainBoard';
import { PlayerBoard, type LabInteraction } from '../player/PlayerBoard';
import { ActionLog } from '../ui/ActionLog';
import { DebugPanel } from '../ui/DebugPanel';
import { Scoreboard } from '../ui/Scoreboard';
import { MarketPanel } from '../cards/MarketPanel';
import { CardInspector } from '../cards/CardInspector';
import { AchievementsPanel } from '../cards/AchievementsPanel';
import { getLegalMoves, type MoveOption } from '../../game/engine/MovementEngine';
import { getSpace } from '../../game/data/board';
import { choiceKindFor } from '../../game/engine/ActionEngine';
import { tileChoicesNeeded } from '../../game/engine/EnhancementEngine';
import { displayState, isBotTurn, useGameStore } from '../../game/state/gameStore';
import type { GameState } from '../../game/types/game';

/**
 * Layout: shared board and public information on the left; the active player's Personal Laboratory —
 * the only place with that player's commands — on the right.
 *
 * Turn flow: arrows on a wheel build a rotation preview (the board shows its result), then clicking a
 * highlighted destination commits the rotation and the move together.
 */
export function GameScreen({ game }: { game: GameState }) {
  const {
    selectedWorkerId,
    selectWorker,
    debug,
    toggleDebug,
    setScreen,
    openCatalog,
    openRules,
    exportJson,
    importJson,
    setPendingChoice,
    preview,
    previews,
    commitMove,
    privacy,
    togglePrivacy,
    handoff,
    botThinking,
  } = useGameStore();
  const botTurn = isBotTurn(game);
  // RD-87: Achievements the active (human) player can score right now.
  const claimable = useMemo(
    () => new Set(game.status !== 'finished' && !botTurn ? claimableAchievements(game, game.currentPlayer) : []),
    [game, botTurn],
  );
  const over = game.status === 'finished';

  // Keyboard: Escape clears the wheel preview, the selected worker and any open action prompt.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || useGameStore.getState().inspectCardId) return;
      useGameStore.getState().clearPreview();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const [viewOverride, setViewOverride] = useState<{ turn: number; player: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const viewing = viewOverride && viewOverride.turn === game.turnNumber ? viewOverride.player : game.currentPlayer;

  const display = useMemo(() => displayState(game, preview, previews), [game, preview, previews]);
  // No input while a bot plays its turn.
  const legalMoves = useMemo(() => (botTurn ? [] : getLegalMoves(display)), [display, botTurn]);

  const { ui, lab } = useMemo(() => {
    const movable = new Set(legalMoves.map((m) => m.workerId));
    const relevant = selectedWorkerId ? legalMoves.filter((m) => m.workerId === selectedWorkerId) : legalMoves;
    const fail = (error: string) => useGameStore.setState({ error });
    const go = (m: MoveOption) => {
      // Ask first when the spot's action needs a choice, or a selected Enhancement tile asks for a reward pick.
      const needsPick = !display.turn.quickReturn && tileChoicesNeeded(display, display.currentPlayer).length > 0;
      if ((m.to.zone === 'board' && choiceKindFor(getSpace(m.to.spaceId), display.config)) || needsPick) setPendingChoice(m);
      else commitMove(m);
    };
    const onWorker = (id: string) => selectWorker(selectedWorkerId === id ? null : id);
    const board: BoardInteraction = {
      legalSpaces: new Set(relevant.flatMap((m) => (m.to.zone === 'board' ? [m.to.spaceId] : []))),
      movableWorkers: movable,
      selectedWorkerId,
      canReturn: relevant.some((m) => m.to.zone === 'lab-return'),
      showIds: debug,
      onWorker,
      onSpace: (spaceId) => {
        const options = relevant.filter((m) => m.to.zone === 'board' && m.to.spaceId === spaceId);
        if (options.length !== 1) return fail(options.length ? 'Several workers can move there: select one first.' : 'Not a legal destination.');
        go(options[0]!);
      },
      onOrigin: () => {
        const options = relevant.filter((m) => m.to.zone === 'lab-return');
        if (options.length !== 1) return fail('Select which Future worker should return.');
        go(options[0]!);
      },
    };
    const labUi: LabInteraction = {
      movableWorkers: movable,
      selectedWorkerId,
      onWorker,
      cardMoves: relevant.filter((m) => m.to.zone === 'lab-card'),
      onCardMove: (m) => {
        const same = relevant.filter(
          (x) => x.to.zone === 'lab-card' && m.to.zone === 'lab-card' && x.to.cardId === m.to.cardId && x.to.mode === m.to.mode && x.to.sector === m.to.sector,
        );
        // A DC / DW tile has one move per discard choice (RD-96): only several *workers* need a selection first.
        if (new Set(same.map((x) => x.workerId)).size > 1) return fail('Several workers can take that card: select one first.');
        go(m);
      },
    };
    return { ui: board, lab: labUi };
  }, [legalMoves, selectedWorkerId, debug, selectWorker, setPendingChoice, commitMove, display]);

  const download = () => {
    const json = exportJson();
    if (!json) return;
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `chronotechnia-turn${game.turnNumber}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="on-table mx-auto flex max-w-[1760px] flex-col gap-4 px-6 py-4">
      {/* Designer request 2026-12-04: the game is played on a table. */}
      <div className="tabletop" aria-hidden />
      <header className="game-header flex flex-wrap items-center gap-3 pb-2">
        <h1 className="gilded font-display text-2xl font-bold tracking-[0.3em]">CHRONOTECHNIA</h1>
        <span className="hidden text-xs italic text-slate-400 2xl:inline">History is not written. It is forged.</span>
        <div className="flex items-center gap-2" title={`Temporal Restoration ${game.temporalRestoration} of ${game.config.trTarget}: reaching it starts the final round`}>
          <span className="font-display text-xs tracking-widest text-violet-200">TR</span>
          <div className="h-2 w-40 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuemin={0} aria-valuemax={game.config.trTarget} aria-valuenow={game.temporalRestoration} aria-label="Temporal Restoration">
            <div
              className="tr-fill h-full bg-gradient-to-r from-violet-500 to-amber-300 transition-all duration-700"
              style={{ width: `${Math.min(100, (100 * game.temporalRestoration) / game.config.trTarget)}%` }}
            />
          </div>
          <span className="font-mono text-xs">
            {game.temporalRestoration}/{game.config.trTarget}
          </span>
          {game.status === 'finalRound' && <span className="rounded-full bg-violet-800/70 px-2 py-0.5 text-[11px] text-violet-100">Final round</span>}
          {game.status === 'finished' && <span className="rounded-full bg-amber-700/70 px-2 py-0.5 text-[11px] text-amber-50">Game over</span>}
        </div>
        <nav className="ml-auto flex gap-1.5">
          <button
            className={`btn-icon ${privacy ? 'btn-sm-on' : ''}`}
            onClick={togglePrivacy}
            aria-pressed={privacy}
            title={privacy ? 'Hot-seat privacy screen between turns: on' : 'Hot-seat privacy screen between turns: off'}
            aria-label="Privacy screen between turns"
          >
            {privacy ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
          <AudioToggles />
          <button className="btn-icon" onClick={() => openRules('game')} title="Rules" aria-label="Rules">
            <BookOpen size={15} />
          </button>
          <button className="btn-icon" onClick={() => openCatalog('game')} title="Card catalog (all cards)" aria-label="Card catalog">
            <Library size={15} />
          </button>
          <button className="btn-icon" onClick={() => setScreen('history')} disabled={!game.origin} title="Turn history" aria-label="Turn history">
            <History size={15} />
          </button>
          <button className={`btn-icon ${debug ? 'btn-sm-on' : ''}`} onClick={toggleDebug} aria-pressed={debug} title="Debug panel" aria-label="Debug panel">
            <Bug size={15} />
          </button>
          <button className="btn-icon" onClick={download} title="Export game (JSON)" aria-label="Export game">
            <Download size={15} />
          </button>
          <button className="btn-icon" onClick={() => fileRef.current?.click()} title="Import game (JSON)" aria-label="Import game">
            <Upload size={15} />
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) importJson(await f.text());
              e.target.value = '';
            }}
          />
          <button className="btn-icon" onClick={() => setScreen('menu')} title="Menu" aria-label="Menu">
            <Home size={15} />
          </button>
        </nav>
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(460px,600px)]">
        <main className="flex min-w-0 flex-col gap-5">
          {/* Live: `display` includes the active player's rotation preview. */}
          <Scoreboard game={display} viewing={viewing} onView={(p) => setViewOverride({ turn: game.turnNumber, player: p })} />
          {/* Designer request 2026-12-04: the main board framed like the Laboratory — brass, blueprints, the city. */}
          <div className="board-stage ornate-board mx-auto flex w-full max-w-[880px] flex-col items-center">
            <Blueprint variant="board" />
            <OrnateCorners size={112} />
            <div className="aspect-square w-full">
              <MainBoard game={display} ui={ui} />
            </div>
            {/* Designer request 2026-12-05: a one-line key to the board's notation. */}
            <p className="board-key relative z-[2] mt-1 px-4 text-center text-[12px] leading-snug text-[#cdbf9a]">
              <b className="text-[#e7c486]">(3/2/1→1)</b> draw 3 / 2 / 1 on the preferred / secondary / neutral spot, keep 1 ·{' '}
              <b className="text-[#e7c486]">0</b> no action on that spot · <span className="text-[#4cd17a]">▲</span> gain ·{' '}
              <span className="text-[#ef5350]">▼</span> pay · rest the pointer on a spot for details
            </p>
            <Skyline className="board-skyline relative z-[1] block h-[110px] w-[calc(100%+4.8%)]" seed={11} />
          </div>
          <AchievementsPanel game={game} claimable={claimable} />
          <MarketPanel game={game} />
          <ActionLog game={game} />
          {debug && <DebugPanel game={display} />}
        </main>

        <aside className="min-w-0 lg:sticky lg:top-3 lg:max-h-[calc(100vh-1.5rem)] lg:self-start lg:overflow-y-auto lg:pr-1" aria-label="Active player">
          <PlayerBoard
            game={game}
            display={display}
            playerIndex={viewing}
            interactive={viewing === game.currentPlayer && !over && !botTurn}
            lab={viewing === game.currentPlayer && !over && !botTurn ? lab : { ...lab, movableWorkers: new Set(), cardMoves: [] }}
            onBackToActive={viewing !== game.currentPlayer ? () => setViewOverride(null) : undefined}
          />
        </aside>
      </div>

      {botTurn && !over && (
        <div role="status" aria-live="polite" className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-sky-300/40 bg-slate-900/95 px-4 py-2 text-sm text-sky-100 shadow-lg">
          <Bot size={16} className={botThinking ? 'animate-pulse' : ''} /> {game.players[game.currentPlayer]!.name} (bot) is playing…
        </div>
      )}
      <CardInspector />
      <Toasts game={game} />
      {over && <GameOverPanel game={game} />}
      {handoff && !over && <HandoffOverlay game={game} />}
    </div>
  );
}
