import { create } from 'zustand';
import { createGame, type NewGameOptions } from '../engine/GameEngine';
import { applyCommand, validateRotation, type RotationCheck } from '../engine/TurnEngine';
import { getLegalMoves, type MoveOption } from '../engine/MovementEngine';
import type { Direction, Mechanism } from '../types/board';
import type { ActionChoice, Command, GameState, TilePicks } from '../types/game';
import { deserializeGame, serializeGame } from '../utils/serialization';
import { chooseTurn } from '../ai/Bot';
import { playDenied, playTicks, playTurnSounds, playYourTurn } from '../../components/ui/sound';

/** Pause before a bot moves, so its turn can be followed on the board. */
export const BOT_DELAY_MS = 900;

/** Is it a bot's turn in a running game? */
export function isBotTurn(game: GameState | null): boolean {
  return !!game && game.status !== 'finished' && !!game.players[game.currentPlayer]?.bot;
}

/** Hot-seat privacy only matters between two different humans. */
function needsHandoff(game: GameState, privacy: boolean): boolean {
  return privacy && game.status !== 'finished' && !isBotTurn(game) && game.players.filter((p) => !p.bot).length > 1;
}

const SAVE_KEY = 'chronotechnia.save.v1';

export type Screen = 'menu' | 'setup' | 'game' | 'rules' | 'catalog' | 'history' | 'lab';

const UI_KEY = 'chronotechnia.ui.v1';
function loadPrivacy(): boolean {
  try {
    return JSON.parse(localStorage.getItem(UI_KEY) ?? '{}').privacy !== false;
  } catch {
    return true;
  }
}

/** Uncommitted wheel manipulation, built up by clicking the rotation arrows. */
export interface RotationPreview {
  mechanism: Mechanism;
  direction: Direction;
  notches: number;
}

interface Store {
  screen: Screen;
  /** Where the card catalog's Back button leads: the menu, or the game it was opened from. */
  catalogBack: 'menu' | 'game';
  /** Where the Rules screen's Back button leads. */
  rulesBack: 'menu' | 'game';
  openRules: (from: 'menu' | 'game') => void;
  openCatalog: (from: 'menu' | 'game') => void;
  game: GameState | null;
  /** States earlier in the current (uncommitted) turn, for undo. Cleared when a turn ends. */
  undoStack: GameState[];
  error: string | null;
  /** True while a bot player is about to take its turn. */
  botThinking: boolean;
  /** Start the bot's turn if it is a bot's turn (called after every change of game). */
  runBots: () => void;
  debug: boolean;
  selectedWorkerId: string | null;
  /** Wheel manipulation previewed on the board; committed together with the move or pass. */
  preview: RotationPreview | null;
  /** RD-76 / RD-78: previewed turns of several wheels (one direction each), committed with the move. */
  previews: RotationPreview[];
  /** Commit the previewed rotations, then this command (Recalibrate, Pass). */
  commitWith: (cmd: Command) => boolean;
  /** A move whose action needs a player decision (Expedition gain, recruits). */
  pendingChoice: MoveOption | null;
  setPendingChoice: (m: MoveOption | null) => void;
  /** Hot-seat privacy: cover the screen between turns until the next player is ready. */
  privacy: boolean;
  handoff: boolean;
  togglePrivacy: () => void;
  endHandoff: () => void;
  /** Card shown in the inspector modal. */
  inspectCardId: string | null;
  setInspect: (id: string | null) => void;
  setScreen: (s: Screen) => void;
  newGame: (opts: NewGameOptions) => void;
  dispatch: (cmd: Command) => boolean;
  /** Click on a rotation arrow: same direction adds a notch, the opposite removes one. */
  nudge: (mechanism: Mechanism, direction: Direction) => void;
  clearPreview: () => void;
  /** Commit the previewed rotation (if any) together with a worker move. */
  commitMove: (move: MoveOption, choice?: ActionChoice, tilePicks?: TilePicks) => boolean;
  /** Commit the previewed rotation (if any) and pass. */
  commitPass: () => boolean;
  undo: () => void;
  selectWorker: (id: string | null) => void;
  toggleDebug: () => void;
  clearError: () => void;
  loadSaved: () => boolean;
  hasSave: () => boolean;
  importJson: (json: string) => void;
  exportJson: () => string | null;
}

function persist(game: GameState | null) {
  try {
    if (game) localStorage.setItem(SAVE_KEY, serializeGame(game));
  } catch {
    /* storage unavailable: the game still works in memory */
  }
}

/** Validation of the current preview against the game (null when nothing is previewed). */
export function previewCheck(game: GameState | null, preview: RotationPreview | null): RotationCheck | null {
  if (!game || !preview || game.turn.phase !== 'rotate') return null;
  return validateRotation(game, preview.mechanism, preview.direction, preview.notches);
}

/**
 * RD-78: apply the previewed wheel turns in order; returns the resulting state and the first failure (if any).
 */
export function applyPreviews(game: GameState, previews: RotationPreview[]): { state: GameState; error: string | null } {
  let state = game;
  for (const p of previews) {
    const v = validateRotation(state, p.mechanism, p.direction, p.notches);
    if (!v.ok) return { state, error: v.error };
    state = v.after;
  }
  return { state, error: null };
}

/** The state to render: the previewed rotation(s) applied, if legal. */
export function displayState(game: GameState, preview: RotationPreview | null, previews: RotationPreview[] = []): GameState {
  if (game.config.freeRotation && game.turn.phase === 'rotate' && previews.length) return applyPreviews(game, previews).state;
  const check = previewCheck(game, preview);
  return check?.ok ? check.after : game;
}

export const useGameStore = create<Store>((set, get) => {
  /** Apply several commands atomically; nothing changes unless all succeed. */
  const applySequence = (commands: Command[]): boolean => {
    const { game, undoStack } = get();
    if (!game) return false;
    let state = game;
    for (const cmd of commands) {
      const r = applyCommand(state, cmd);
      if (!r.ok) {
        playDenied();
        set({ error: r.error });
        return false;
      }
      state = r.state;
    }
    const turnEnded = state.turnNumber !== game.turnNumber;
    // Once face-down cards are revealed, undoing would let a player peek at the deck: lock the turn.
    const revealed = state.turn.phase === 'decide' && !!state.turn.pending?.fromDeck;
    persist(state);
    playTurnSounds(game, state, commands);
    set({
      game: state,
      handoff: turnEnded && needsHandoff(state, get().privacy),
      undoStack: turnEnded || revealed ? [] : [...undoStack, game],
      error: null,
      selectedWorkerId: null,
      pendingChoice: null,
      preview: null, previews: [],
    });
    if (turnEnded) get().runBots();
    return true;
  };

  let botTimer: ReturnType<typeof setTimeout> | null = null;

  const rotationFirst = (): Command[] | null => {
    const { game, preview } = get();
    if (!game) return null;
    if (game.turn.phase !== 'rotate') return [];
    // RD-76: wheels turn at once (or not at all); a move needs no rotation first.
    if (game.config.freeRotation) {
      const { previews } = get();
      const err = applyPreviews(game, previews).error;
      if (err) {
        playDenied();
        set({ error: err });
        return null;
      }
      return previews.map((p) => ({ type: 'ROTATE' as const, ...p }));
    }
    if (!preview) {
      playDenied();
      set({ error: 'Turn a wheel first: use the arrows on your Gate wheel, Profession wheel or the Future dial.' });
      return null;
    }
    return [{ type: 'ROTATE', ...preview }];
  };

  return {
    screen: 'menu',
    catalogBack: 'menu',
    rulesBack: 'menu',
    openRules: (from) => set({ screen: 'rules', rulesBack: from, botThinking: false }),
    openCatalog: (from) => set({ screen: 'catalog', catalogBack: from }),
    game: null,
    undoStack: [],
    error: null,
    botThinking: false,
    runBots: () => {
      if (botTimer) clearTimeout(botTimer);
      botTimer = null;
      const { game, screen } = get();
      if (!isBotTurn(game) || screen !== 'game') return set({ botThinking: false });
      set({ botThinking: true });
      botTimer = setTimeout(() => {
        botTimer = null;
        const before = get().game;
        if (!before || before !== game || get().screen !== 'game') return set({ botThinking: false });
        try {
          // The bot's turn, command by command, so its hands are heard on the table too.
          const cmds = chooseTurn(before);
          let after = before;
          for (const c of cmds) {
            const r = applyCommand(after, c);
            if (!r.ok) throw new Error(r.error);
            after = r.state;
          }
          const len = playTurnSounds(before, after, cmds);
          // Back to a person after the bots: a small chime.
          if (!isBotTurn(after) && after.status !== 'finished') playYourTurn(len + 0.4);
          persist(after);
          set({
            game: after,
            botThinking: false,
            undoStack: [],
            error: null,
            selectedWorkerId: null,
            pendingChoice: null,
            preview: null,
            previews: [],
            handoff: needsHandoff(after, get().privacy),
          });
          get().runBots();
        } catch (e) {
          set({ botThinking: false, error: `Bot could not play: ${(e as Error).message}` });
        }
      }, BOT_DELAY_MS);
    },
    debug: false,
    selectedWorkerId: null,
    preview: null, previews: [],
    pendingChoice: null,
    inspectCardId: null,
    privacy: loadPrivacy(),
    handoff: false,

    togglePrivacy: () => {
      const privacy = !get().privacy;
      try {
        localStorage.setItem(UI_KEY, JSON.stringify({ privacy }));
      } catch {
        /* per-browser preference only */
      }
      set({ privacy, handoff: false });
    },
    endHandoff: () => set({ handoff: false }),
    setInspect: (inspectCardId) => set({ inspectCardId }),
    setPendingChoice: (pendingChoice) => set({ pendingChoice }),
    setScreen: (screen) => {
      set({ screen });
      get().runBots();
    },

    newGame: (opts) => {
      const game = createGame(opts);
      persist(game);
      set({ game, undoStack: [], error: null, screen: 'game', selectedWorkerId: null, preview: null, previews: [], pendingChoice: null, handoff: false });
      get().runBots();
    },

    dispatch: (cmd) => {
      // RD-78 / RD-79: a free exchange or a hand play keeps the wheel previews.
      // They only change the player's supply, so the action being set up stays open too: the selected worker and
      // its action choice are kept while the move is still legal (the choice then shows the new supply: options
      // the exchange made affordable are enabled, ones it made unaffordable are disabled).
      const free = cmd.type === 'EXCHANGE' || cmd.type === 'PLAY_FROM_HAND';
      const { previews: keep, selectedWorkerId, pendingChoice } = get();
      const ok = applySequence([cmd]);
      if (ok && free) {
        const game = get().game!;
        const legal = game.turn.phase === 'decide' ? [] : getLegalMoves(applyPreviews(game, keep).state);
        const sameMove = (m: MoveOption) => m.workerId === pendingChoice?.workerId && JSON.stringify(m.to) === JSON.stringify(pendingChoice?.to);
        const choice = pendingChoice ? (legal.find(sameMove) ?? null) : null;
        const worker = selectedWorkerId && legal.some((m) => m.workerId === selectedWorkerId) ? selectedWorkerId : null;
        set({ previews: keep, selectedWorkerId: worker, pendingChoice: choice });
      }
      return ok;
    },

    nudge: (mechanism, direction) => {
      const { game, preview } = get();
      if (!game || game.turn.phase !== 'rotate') return;
      // RD-78: build a preview per wheel; the opposite arrow takes a notch back (a wheel turns one way per turn).
      if (game.config.freeRotation) {
        const { previews } = get();
        const cur = previews.find((p) => p.mechanism === mechanism);
        const max = game.config.maxNotches[mechanism];
        const done = game.turn.rotated?.[mechanism];
        let next: RotationPreview | null;
        if (!cur) next = done && done !== direction ? null : { mechanism, direction, notches: 1 };
        else if (cur.direction === direction) next = { ...cur, notches: Math.min(max, cur.notches + 1) };
        else next = cur.notches > 1 ? { ...cur, notches: cur.notches - 1 } : null;
        const rest = previews.filter((p) => p.mechanism !== mechanism);
        const list = next ? [...rest, next] : rest;
        // Refuse a notch that cannot be paid (the arrow is red then anyway).
        if (next && (!cur || cur.direction === direction) && applyPreviews(game, list).error) return;
        playTicks(1, 0, mechanism);
        set({ previews: list, error: null, selectedWorkerId: null, pendingChoice: null });
        return;
      }
      const max = game.config.maxNotches[mechanism];
      let next: RotationPreview | null;
      if (!preview || preview.mechanism !== mechanism) next = { mechanism, direction, notches: 1 };
      else if (preview.direction === direction) next = { ...preview, notches: Math.min(max, preview.notches + 1) };
      else next = preview.notches > 1 ? { ...preview, notches: preview.notches - 1 } : null;
      if (next !== preview && (next?.notches ?? 0) !== (preview?.notches ?? -1)) playTicks(1, 0, mechanism);
      set({ preview: next, error: null, selectedWorkerId: null, pendingChoice: null });
    },

    clearPreview: () => set({ preview: null, previews: [], error: null, selectedWorkerId: null, pendingChoice: null }),

    commitWith: (cmd) => {
      const first = rotationFirst();
      if (!first) return false;
      return applySequence([...first, cmd]);
    },

    commitMove: (move, choice, tilePicks) => {
      const first = rotationFirst();
      if (!first) return false;
      return applySequence([...first, { type: 'MOVE_WORKER', workerId: move.workerId, to: move.to, choice, tilePicks }]);
    },

    commitPass: () => {
      const { game } = get();
      // RD-78: under free rotation the previewed (paid) wheel turns are committed with the pass.
      if (game?.config.freeRotation) return get().commitWith({ type: 'PASS_MOVEMENT' });
      // RD-51: passing replaces the rotation — any wheel preview is dropped, nothing turns.
      if (game?.config.passRule === 'insteadOfRotation') return applySequence([{ type: 'PASS_MOVEMENT' }]);
      const first = rotationFirst();
      if (!first) return false;
      return applySequence([...first, { type: 'PASS_MOVEMENT' }]);
    },

    undo: () => {
      const { undoStack } = get();
      const prev = undoStack[undoStack.length - 1];
      if (!prev) return;
      persist(prev);
      set({ game: prev, undoStack: undoStack.slice(0, -1), error: null, selectedWorkerId: null, pendingChoice: null, preview: null, previews: [] });
    },

    selectWorker: (id) => set({ selectedWorkerId: id }),
    toggleDebug: () => set((s) => ({ debug: !s.debug })),
    clearError: () => set({ error: null }),

    hasSave: () => {
      try {
        return localStorage.getItem(SAVE_KEY) !== null;
      } catch {
        return false;
      }
    },

    loadSaved: () => {
      try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (!raw) return false;
        const game = deserializeGame(raw);
        set({ game, undoStack: [], screen: 'game', error: null, preview: null, previews: [], handoff: needsHandoff(game, get().privacy) });
        get().runBots();
        return true;
      } catch (e) {
        set({ error: `Could not load save: ${(e as Error).message}` });
        return false;
      }
    },

    importJson: (json) => {
      try {
        const game = deserializeGame(json);
        persist(game);
        set({ game, undoStack: [], screen: 'game', error: null, preview: null, previews: [] });
        get().runBots();
      } catch (e) {
        set({ error: `Import failed: ${(e as Error).message}` });
      }
    },

    exportJson: () => {
      const { game } = get();
      return game ? JSON.stringify(game, null, 2) : null;
    },
  };
});
