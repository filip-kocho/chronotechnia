# Chronotechnia — Balance Simulation Report

Generated 2026-11-25 by `npm run simulate` — 4 games per player count, seed `report`, config overrides `{"marketRotation":true}`.

Players are the greedy one-ply heuristic bot (`src/game/ai/Bot.ts`). Bot play is not expert play: treat these numbers as
signals for where to look (unused actions, never-completed Projects, unclaimed Achievements, runaway LP sources), not as verdicts.

## 2 players — 4 games

| Metric | Value |
| --- | --- |
| Average turns / rounds | 400 / 200 |
| End reason (TR / round limit / timeout) | 0 / 0 / 4 |
| Win rate by seat (%) | 75 · 25 |
| Average final LP (winner) | 70.9 (83.3) |
| LP sources: projects · achievements · agendas · other · −TF | 9.6 · 25.8 · 22.8 · 12.8 · −0 |
| Completed Projects per player | 0.9 |
| Final personal TF per player | 0 |
| Passes per player | 32.9 |
| Workers at end per player | 13.4 |
| Average simulation time per game | 39593 ms |

### Board action usage (% of worker moves onto the board)

| Action | % |
| --- | --- |
| F | 29.9 |
| P2 | 9.2 |
| P1 | 8.8 |
| M4 | 8.5 |
| M5 | 6.9 |
| M3 | 6.7 |
| M1 | 6.6 |
| P4 | 6.2 |
| M2 | 5.7 |
| P5 | 4.3 |
| P6 | 4.1 |
| P3 | 3.2 |

### Most-taken cards per category (per game)

| Category | Top 3 | Distinct cards taken |
| --- | --- | --- |
| artifact | Census Tablet 1, Crown of Gears 1, Glacier Sample 1 | 28 |
| technology | Steam Reclamation 1, Atomic Clock 1, Galvanic Cells 1 | 30 |
| facility | Machine Shop 1, Exchange House 1, Guild Hall 0.8 | 24 |
| project | Many-Worlds Atlas 1, Automaton Workforce 1, Paradox Quarantine 1 | 30 |
| mastery | Grant Whisperer 1, Fold Time 1, Rewind the Gears 1 | 30 |
| agenda | Generalist 1, Pristine Timeline 0.8, Cabinet of Curiosities 0.8 | 19 |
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
| Full Complement | 1 | 15 |
| Renaissance Mind | 3 | 15 |
| Temporal Scholar | 2 | 12 |
| Machine Whisperer | 3 | 12 |
| Patent Portfolio | 1 | 12 |
| Mixed Economy | 1 | 12 |
| Generalist | 2 | 10 |
| Pristine Timeline | 1 | 10 |
| Power Monopoly | 1 | 8 |
| Age of Restoration | 1 | 0 |
