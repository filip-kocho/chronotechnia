# Chronotechnia — Balance Simulation Report

Generated 2026-11-25 by `npm run simulate` — 4 games per player count, seed `report`, config overrides `{"marketRotation":true,"passContamination":false,"trTarget":4}`.

Players are the greedy one-ply heuristic bot (`src/game/ai/Bot.ts`). Bot play is not expert play: treat these numbers as
signals for where to look (unused actions, never-completed Projects, unclaimed Achievements, runaway LP sources), not as verdicts.

## 2 players — 4 games

| Metric | Value |
| --- | --- |
| Average turns / rounds | 345.5 / 172.8 |
| End reason (TR / round limit / timeout) | 4 / 0 / 0 |
| Win rate by seat (%) | 75 · 25 |
| Average final LP (winner) | 73.1 (85.5) |
| LP sources: projects · achievements · agendas · other · −TF | 11.8 · 25.8 · 23.8 · 12.1 · −0.3 |
| Completed Projects per player | 1.1 |
| Final personal TF per player | 0.1 |
| Passes per player | 1.1 |
| Workers at end per player | 13.8 |
| Average simulation time per game | 25111 ms |

### Board action usage (% of worker moves onto the board)

| Action | % |
| --- | --- |
| F | 29.4 |
| P1 | 9 |
| P2 | 8.5 |
| M5 | 8.1 |
| M4 | 7.5 |
| M1 | 7.4 |
| P4 | 7 |
| M3 | 6.4 |
| P5 | 4.6 |
| P6 | 4.3 |
| M2 | 4.3 |
| P3 | 3.4 |

### Most-taken cards per category (per game)

| Category | Top 3 | Distinct cards taken |
| --- | --- | --- |
| artifact | Crown of Gears 1, Lens Grinder 1, Sundial Throne 1 | 29 |
| technology | Steam Reclamation 1, Alloy Casting 1, Neural Abacus 1 | 30 |
| facility | Machine Shop 1, Exchange House 1, Foundry 0.8 | 18 |
| project | Many-Worlds Atlas 1, Bridge of Ages 1, Automaton Workforce 1 | 30 |
| mastery | Grant Whisperer 1, Fold Time 1, Chronal Rest 1 | 30 |
| agenda | Cabinet of Curiosities 1, Patent Portfolio 1, Generalist 1 | 19 |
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
| Full Complement | 2 | 15 |
| Renaissance Mind | 4 | 15 |
| Energy Doctrine | 1 | 12 |
| Machine Whisperer | 2 | 12 |
| Patent Portfolio | 1 | 12 |
| Mixed Economy | 1 | 12 |
| Generalist | 1 | 10 |
| Pristine Timeline | 1 | 10 |
| Cabinet of Curiosities | 1 | 10 |
| Steady Progress | 1 | 10 |
| Many Fronts | 1 | 0 |
