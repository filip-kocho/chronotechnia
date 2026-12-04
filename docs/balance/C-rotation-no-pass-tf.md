# Chronotechnia — Balance Simulation Report

Generated 2026-11-25 by `npm run simulate` — 4 games per player count, seed `report`, config overrides `{"marketRotation":true,"passContamination":false}`.

Players are the greedy one-ply heuristic bot (`src/game/ai/Bot.ts`). Bot play is not expert play: treat these numbers as
signals for where to look (unused actions, never-completed Projects, unclaimed Achievements, runaway LP sources), not as verdicts.

## 2 players — 4 games

| Metric | Value |
| --- | --- |
| Average turns / rounds | 400 / 200 |
| End reason (TR / round limit / timeout) | 0 / 0 / 4 |
| Win rate by seat (%) | 75 · 25 |
| Average final LP (winner) | 80.5 (93.5) |
| LP sources: projects · achievements · agendas · other · −TF | 15.3 · 25.8 · 25.4 · 14.1 · −0 |
| Completed Projects per player | 1.4 |
| Final personal TF per player | 0 |
| Passes per player | 2.1 |
| Workers at end per player | 14.5 |
| Average simulation time per game | 8915 ms |

### Board action usage (% of worker moves onto the board)

| Action | % |
| --- | --- |
| F | 30.4 |
| M5 | 9 |
| P2 | 8.5 |
| P1 | 8 |
| M4 | 7.6 |
| M1 | 7.1 |
| P4 | 7.1 |
| M3 | 6.1 |
| P6 | 4.8 |
| P5 | 4.1 |
| M2 | 4 |
| P3 | 3.3 |

### Most-taken cards per category (per game)

| Category | Top 3 | Distinct cards taken |
| --- | --- | --- |
| artifact | Crown of Gears 1, Lens Grinder 1, Sundial Throne 1 | 29 |
| technology | Steam Reclamation 1, Alloy Casting 1, Neural Abacus 1 | 30 |
| facility | Machine Shop 1, Exchange House 1, Foundry 0.8 | 19 |
| project | Many-Worlds Atlas 1, Bridge of Ages 1, Automaton Workforce 1 | 30 |
| mastery | Grant Whisperer 1, Fold Time 1, Rewind the Gears 1 | 30 |
| agenda | Cabinet of Curiosities 1, Patent Portfolio 1, Generalist 1 | 20 |
| enhancement | — | 0 |

### Achievements (claim rate = claimants per reveal ÷ players)

| Achievement | Revealed | Claim rate |
| --- | --- | --- |
| Groundbreaking | 2 | 100% |
| Visionary | 1 | 100% |
| Polymath | 1 | 100% |
| Research Network | 1 | 100% |
| Chrono Sovereign | 2 | 100% |
| Wheelwright | 2 | 100% |
| Applied Science | 1 | 100% |
| Industrial Base | 2 | 100% |
| Master of Moments | 2 | 100% |
| Growing Institute | 1 | 100% |
| Curator | 1 | 100% |
| Machine Tuner | 1 | 100% |
| Workforce | 1 | 100% |
| Civic Pillars | 1 | 50% |
| Many Restorations | 1 | 0% |

### Agendas (average LP when held)

| Agenda | Held | Avg LP |
| --- | --- | --- |
| Full Complement | 3 | 15 |
| Renaissance Mind | 4 | 15 |
| Temporal Scholar | 1 | 12 |
| Machine Whisperer | 3 | 12 |
| Patent Portfolio | 1 | 12 |
| Generalist | 1 | 10 |
| Pristine Timeline | 1 | 10 |
| Steady Progress | 1 | 10 |
| Power Monopoly | 1 | 8 |
