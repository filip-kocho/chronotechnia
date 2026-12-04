# Implementation Plan

## Architecture

```
src/
  game/                       ← framework-independent, deterministic engine (no React imports)
    types/                    resources, board, game state types
    data/board.ts             ring segments, worker spaces, specialization, action table
    rules/config.ts           RuleConfig + defaults (every prototype assumption is a switch)
    engine/
      GameEngine.ts           createGame, public API barrel
      RotationEngine.ts       wheel/ring gearing, notch costs, deposit planning
      MovementEngine.ts       legal worker moves (UR-01 isolated here)
      ResourceEngine.ts       piles, deposit slots, settle/collect
      TemporalFractureEngine  personal TF add/remove, contamination
      ActionEngine.ts         timeline action resolution (placeholders flagged)
      TurnEngine.ts           command validation + application (pure: state in → state out)
      ScoringEngine.ts        LP − TF penalty (Phase 1 minimal)
    utils/                    seeded RNG, geometry, serialization
    state/gameStore.ts        Zustand store: dispatch, undo stack, persistence
  components/
    board/                    SVG main board: gates, three rings, origin portal, workers
    player/                   personal lab: Gate wheel, Profession wheel, return tracks
    ui/                       turn panel, log, debug panel, setup & menu screens
```

**Command model.** `applyCommand(state, command) → { ok, state, events } | { ok: false, error }`.
Commands: `ROTATE`, `MOVE_WORKER`, `PASS_MOVEMENT`. State is plain JSON (serializable, seeded RNG
state stored inside), so save/load, replay and a future server-authoritative mode reuse the engine.

## UI interaction model (2026-11-25)
* **Left:** main board, institutions, log, markets, debug. **Right:** the active player's Personal
  Laboratory, the only place that player issues commands.
* **Turning a mechanism:** curved arrows around the Gate wheel, Profession wheel and the Future dial.
  Clicking an arrow previews one more notch in that direction (the opposite arrow removes one); the
  board shows the rotated result and its legal destinations. Arrow colour = natural (brass) or reverse
  (violet); the icon beside it = resource paid; a green dot = first notch free.
* **Committing:** clicking a highlighted board space, the Origin portal (return to track) or a card's
  ▶ / ⬆ button commits the previewed rotation and the move together (all-or-nothing, `commitMove`).
  ⊘ commits the rotation plus a pass; ↶ resets the preview.
* Workers, resources and professions are shown as icons only; board spots carry their preferred
  (large) and secondary (small, dashed badge) profession symbols.

## Phases

| Phase | Scope | Status |
|---|---|---|
| 1 Mechanical prototype | board geometry, wheels, gearing, costs, deposits, portal, worker journey, pass, basic TF, debug mode, hot-seat 2–4 (5 until the 2026-11-25 ruling) | **done** |
| 2 Worker placement & economy | specialized rewards, Lab return tracks, occupancy (from Phase 1); M4 recruitment, worker caps, general action-choice system, workforce display | **done**, except returning to card worker spaces, which needs Phase 3 cards (UR-20) |
| 3 Scientific development | 4 × 30 card catalogs, prerequisite validator, markets, card decisions, card worker spots, passives, project development, catalog screen | **done**; card values await a balance pass (UR-23) |
| 4 Advanced systems | Masteries, Achievements, Agendas, Enhancements, advanced TF | **done**; values await a balance pass (UR-12, UR-23) |
| 5 Gameplay completion | endgame & final round, standings with breakdown and revealed Agendas, command history with deterministic replay viewer, hot-seat privacy screen, event notifications, TR progress, rules reference with live diagrams | **done** |
| 6 Polish & balancing | heuristic AI bot; headless simulation (`npm run simulate`) and in-app Simulation Lab (Web Worker); balance-config editor; post-game statistics; board artwork (geared rim, engraved ticks, ring textures, starfield); value/worker pop animations; skip link, Escape shortcut, SVG focus rings; lazy-loaded screens; O(state) cloning; React Testing Library component tests; Playwright e2e in Edge (`npm run e2e`); BALANCE_REPORT.md | **done** — the balance *tuning* itself is open (UR-33 … UR-36) |

## Phase 1 acceptance
* Engine unit tests cover: Gate/Past gearing, shared Profession rotation, Present gearing, Future
  legality, no free Future notch, skipped-notch costs, reverse Knowledge cost, single-direction,
  deposits, collection, no same-turn recovery, worker journey legality, occupancy, Lab return,
  worker-space TF, pass contamination, save/load, deterministic setup, a multi-turn two-player
  sequence.
* UI renders the board from data (no static image), rings animate with workers attached, legal
  spaces highlight, debug panel shows all mechanical state.
