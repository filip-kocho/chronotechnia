# Chronotechnia — Balance Simulation Report

Generated 2026-11-25 by `npm run simulate` — 4 games per player count, seed `report`, config overrides `{}`.

Players are the greedy one-ply heuristic bot (`src/game/ai/Bot.ts`). Bot play is not expert play: treat these numbers as
signals for where to look (unused actions, never-completed Projects, unclaimed Achievements, runaway LP sources), not as verdicts.

## 2 players — 4 games

| Metric | Value |
| --- | --- |
| Average turns / rounds | 400 / 200 |
| End reason (TR / round limit / timeout) | 0 / 0 / 4 |
| Win rate by seat (%) | 75 · 25 |
| Average final LP (winner) | 76.4 (92) |
| LP sources: projects · achievements · agendas · other · −TF | 11.6 · 25.1 · 24.6 · 15 · −0 |
| Completed Projects per player | 1.1 |
| Final personal TF per player | 0 |
| Passes per player | 1 |
| Workers at end per player | 15 |
| Average simulation time per game | 30533 ms |

### Board action usage (% of worker moves onto the board)

| Action | % |
| --- | --- |
| F | 30.7 |
| M4 | 9 |
| P1 | 8.3 |
| P2 | 7.7 |
| M5 | 7.6 |
| M1 | 7.1 |
| P4 | 6.2 |
| M3 | 5.2 |
| M2 | 5.2 |
| P6 | 4.7 |
| P3 | 4.3 |
| P5 | 3.9 |

### Most-taken cards per category (per game)

| Category | Top 3 | Distinct cards taken |
| --- | --- | --- |
| artifact | Census Tablet 1, Crown of Gears 1, Lens Grinder 1 | 29 |
| technology | Steam Reclamation 1, Galvanic Cells 1, Solar Lattice 1 | 30 |
| facility | Archive Vault 0.8, Senate Chamber 0.8, Patent Office 0.5 | 28 |
| project | Many-Worlds Atlas 1, Reforestation 1, Bridge of Ages 1 | 30 |
| mastery | Wayfarer's Ward 1, Paradox Loan 1, Departure Blessing 1 | 30 |
| agenda | Machine Whisperer 1.5, Pristine Timeline 0.8, Full Complement 0.8 | 18 |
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
| Master of Moments | 2 | 100% |
| Growing Institute | 1 | 100% |
| Curator | 1 | 100% |
| Machine Tuner | 1 | 100% |
| Workforce | 1 | 100% |
| Industrial Base | 2 | 75% |
| Civic Pillars | 1 | 50% |
| Many Restorations | 1 | 0% |

### Agendas (average LP when held)

| Agenda | Held | Avg LP |
| --- | --- | --- |
| Renaissance Mind | 2 | 15 |
| Full Complement | 2 | 15 |
| Energy Doctrine | 1 | 12 |
| Mixed Economy | 1 | 12 |
| Machine Whisperer | 3 | 12 |
| Temporal Scholar | 2 | 12 |
| Patent Portfolio | 2 | 12 |
| Steady Progress | 1 | 10 |
| Large Institute | 1 | 10 |
| Advanced Industry | 1 | 9 |
