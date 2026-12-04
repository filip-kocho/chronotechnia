# Chronotechnia

*History is not written. It is forged.*

Browser implementation of the Chronotechnia strategy board game — three concentric rotating
timeline rings, geared personal wheels, worker journeys and Temporal Fractures.

**Status: all six implementation phases built.** All 240 card designs, every board action and Lab
spot, endgame and standings, exact turn replay, hot-seat privacy, illustrated rules, and playtesting
tools (AI bot, Simulation Lab, balance editor). **The game is not yet balanced** — simulations show
stall loops and a far-too-slow economy; see [docs/BALANCE_REPORT.md](docs/BALANCE_REPORT.md).

```powershell
npm install
npm run dev                 # http://localhost:5173
npm test                    # engine + component tests (Vitest, React Testing Library)
npm run e2e                 # end-to-end tests (Playwright, uses installed Microsoft Edge)
npm run simulate -- --games 10 --players 2 --out docs/balance/run.md
npm run build               # typecheck + production build
```

`npm run simulate` options: `--games N`, `--players 2,3`, `--seed text`, `--maxTurns N`,
`--config '{"marketRotation":true}'`, `--out report.md`, `--json results.json`.

## Docs
* [docs/GAME_SPEC.md](docs/GAME_SPEC.md) — what the engine models
* [docs/RULES_DECISIONS.md](docs/RULES_DECISIONS.md) — prototype assumptions (RD-xx), each a config switch
* [docs/UNRESOLVED_RULES.md](docs/UNRESOLVED_RULES.md) — open design questions (UR-xx)
* [docs/BALANCE_REPORT.md](docs/BALANCE_REPORT.md) — simulation findings and proposals
* [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) — architecture and phases

## Layout
* `src/game/` — deterministic, React-free engine (`applyCommand(state, command)`), board and card data, rule config, tests
* `src/game/ai/` — heuristic bot, simulation runner, Simulation Lab worker
* `src/components/` — SVG main board, personal lab wheels, cards, screens
* `scripts/simulate.ts` — headless balance simulation · `e2e/` — Playwright tests
