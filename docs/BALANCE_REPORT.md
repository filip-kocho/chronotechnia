# Chronotechnia — Balance Report (Phase 6)

*2026-11-25 · first simulation pass. No default rule or card value has been changed on the basis of
this report — every proposal below needs a designer decision.*

> **Note (2026-11-26):** these runs predate the designer rulings of 2026-11-25 (RD-44 space
> eligibility, 2–4 players). RD-44 restricts where each worker may go, especially in the Future (UR-37),
> so the numbers must be regenerated before acting on them: `npm run simulate -- --games 4 --players 2 --seed report`.

> **Update (2026-11-26) — new movement rules (RD-48 / RD-50, 1 starting resource each):** in a first
> 2-player check (2 seeds × 100 turns) the bots passed ~85% of turns and returned no workers. Legal
> moves exist on ~75% of turns but mostly need paid notches. See UR-39 before running a full balance pass.
>
> **Update (2026-11-26) — RD-51 (rotate one wheel then move, or pass for 1 TF):** 2 games × 50 rounds,
> 2 players: bots passed 39 of 50 turns each, ended with ~40 personal TF and about −78 LP (TF −80.5 vs
> +3 LP from everything else). The pass penalty does not break the spiral; it only shows up in the score.

## After the card hand, Explorer spot and Enhancement tiles (2026-11-29, RD-61 / RD-62)

`npx vite-node scripts/analyze.ts 20 30 <players>` (16 games for 4 players).

| Target (per player) | Goal | 2 players | 3 players | 4 players |
|---|---|---|---|---|
| Turns that are passes | < 5% | 9% | 13% | 10% |
| Returns to the Lab (% of turns) | 20–30% | 16% | 16% | 17% |
| Artifacts at end | 6–8 | 5.0 | 4.0 | 3.0 |
| Technologies at end | 5–7 | 1.2 | 1.2 | 1.0 |
| Projects completed | 3–5 | 0 | 0 | 0 |
| Fractures removed / gained | 50–80% | 25% | 15% | 18% |
| Workers at end (max seen) | 10–15 | 5.7 (8) | 5.6 (9) | 5.6 (8) |
| Unspent resources at end | — | 31 | 30 | 30 |
| Final LP (winner) | — | 6 (13) | −1 (8) | 0 (13) |

Enhancement tiles (10 two-player games): 0.7 installs per game, 0.35 tiles per player at the end, 2.1 tile
rewards per game. Essentially unchanged from the previous run: the science chain (type requirements, hand full of
unstartable Projects) and the scarcity of Fracture removal remain the main gaps.

## After RD-59 / RD-60 and the bot fix (2026-11-29)

Bot change: Fractures lying on the bot's own wheel sectors (and 40% of the Portal) now count against its position,
because it will collect them later. Before this, passing looked cheap and the bot passed by choice in about half
of its turns. `npx vite-node scripts/analyze.ts 20 30 <players>` (16 games for 4 players).

| Target (per player) | Goal | 2 players | 3 players | 4 players |
|---|---|---|---|---|
| Turns that are passes | < 5% | 7% | 13% | 11% |
| Returns to the Lab (% of turns) | 20–30% | 17% | 15% | 17% |
| Artifacts at end | 6–8 | 5.1 | 3.9 | 3.1 |
| Technologies at end | 5–7 | 1.1 | 0.9 | 0.9 |
| Projects completed | 3–5 | 0 | 0 | 0 |
| Fractures removed / gained | 50–80% | 28% | 14% | 15% |
| Workers at end (max seen) | 10–15 | 5.8 (10) | 5.8 (10) | 5.7 (10) |
| Unspent resources at end | — | 29 | 28 | 27 |
| Final LP (winner) | — | 7 (15) | 0 (11) | −2 (10) |

Diagnosis: at M1/M2 a build was legal in 11 of 48 visits (the bot built every time it could); 115 refusals were
missing types, 9 cost. Hands hold ~2.8 Projects + 1.7 Technologies/Facilities that cannot be played. Players own
Artifacts of 3 of the 5 types. Recruiting is 2% of actions. Most remaining passes are "poverty" (a specific
resource for a notch) while holding ~28 resources.

## Design analysis on current defaults (2026-11-28, RD-51…RD-58)

`npx vite-node scripts/analyze.ts 20 30 2,3,4` — greedy bot, 20 games × 30 rounds per player count (and 10 × 60).
Per-player figures.

| | 2 players | 3 players | 4 players |
|---|---|---|---|
| Turns that are passes (30 rounds) | 49% | 62% | 60% |
| …at 60 rounds | 75% | 81% | 82% |
| Forced passes (no rotation gives a move) | 69% | 73% | 67% |
| Board moves in 30 rounds (deploy+advance+return) | 15.4 | 11.5 | 12.0 |
| Returns to the Lab | 1.3 | 0.3 | 0.5 |
| Technologies / Facilities owned at end | 0.3 / 0 | 0.1 / 0 | 0.2 / 0 |
| Projects started / completed | 0 / 0 | 0 / 0 | 0 / 0 |
| Final personal TF | 15 | 19 | 19 |
| Final LP (average) | −10 | −16 | −16 |

**Findings**
1. **Worker lock-up.** By round 15 a player has ~2 workers in the Future, ~2 in the Past, ~1 in the Present and none
   in the Lab. Returns need ⊙ selected *and* the worker's profession selected, so almost nobody comes back
   (0.3–1.4 returns per game). From round ~15 the board is frozen: doubling the game to 60 rounds adds no moves.
2. **Science chain blocked by type requirements, not resources.** At M1/M2 a build was legal in 3 of 35 visits;
   99 of 104 refusals were "Requires …". Players own ~1.7 Artifacts (1.6 types of 5) after 30 rounds, while
   Technologies need 1–3 Artifact types. Players end with 11–15 unspent resources.
3. **Hands fill with Projects.** Every Future visit draws Projects; none can start (no Facilities), so the hand
   holds 3–5 Projects and blocks reserving.
4. **Fractures decide the score.** Each pass gives 1 personal TF (plus 3 machine TF), so final LP is negative.
5. **TR target unreachable:** Projects give ~1 TR; 8 × players needs ~8 completed Projects per player.

**Levers tested (12 games × 30 rounds; 2p / 4p)**

| Variant | Passes | Moves | Returns | Techs | Final LP |
|---|---|---|---|---|---|
| A current rules | 49% / 62% | 15 / 11 | 1.4 / 0.4 | 0.3 / 0.2 | −9 / −16 |
| B profession check only when deploying | 12% / 17% | 26 / 25 | 4.2 / 3.8 | 1.0 / 0.6 | +7 / +3 |
| C column check only when deploying | 10% / 31% | 27 / 21 | 4.0 / 2.4 | 1.3 / 0.6 | +7 / −3 |
| D no machine Fractures on pass | 33% / 33% | 20 / 20 | 2.9 / 2.6 | 0.5 / 0.2 | −3 / −5 |
| E B + C + D | 2% / 1% | 30 / 30 | 5.0 / 5.4 | 1.7 / 1.2 | +12 / +11 |

Even with free movement (E) no Project completes in 30 rounds: the science chain itself is too long / narrow.

## UR-39 lever comparison (2026-11-28)

`npx vite-node scripts/compare-levers.ts 10 40` — 2 players, 10 games × 40 rounds per variant, greedy bot.
Per-player figures. "Forced" = the pass happened because no affordable rotation led to a legal move.
None of the levers change the default rules; each is a config switch.

| Variant | Pass rate | …of which forced | Deploys | Advances | Returns | Cards taken | Projects done | Final TF | Final LP | TR | TR ends |
|---|---|---|---|---|---|---|---|---|---|---|---|
| A baseline (RD-48..51) | 58% | 89% | 7.5 | 7.5 | 1.6 | 6.3 | 0.0 | 25.5 | -42.0 | 0.0 | 0/10 |
| B start 3 of each | 27% | 64% | 11.1 | 13.6 | 4.5 | 12.1 | 0.0 | 13.0 | -11.4 | 0.0 | 0/10 |
| C 2 free natural notches (`freeNaturalNotches: 2`) | 29% | 87% | 10.7 | 13.5 | 4.3 | 11.6 | 0.0 | 13.6 | -13.7 | 0.0 | 0/10 |
| D pass income +1 K +1 C +1 E (`passIncome`) | 29% | 41% | 11.1 | 13.4 | 4.0 | 11.8 | 0.0 | 13.1 | -10.4 | 0.0 | 0/10 |
| E B + C | 24% | 82% | 11.7 | 14.0 | 4.6 | 12.2 | 0.0 | 12.2 | -7.7 | 0.0 | 0/10 |
| F B + C + D | 23% | 37% | 11.8 | 14.3 | 4.9 | 12.7 | 0.0 | 10.3 | -5.3 | 0.0 | 0/10 |
| I B + D | 20% | 25% | 12.3 | 14.8 | 5.0 | 13.3 | 0.0 | 9.0 | -3.0 | 0.0 | 0/10 |
| G *(changes RD-48)* profession only for deploy | 11% | 61% | 12.7 | 16.8 | 6.2 | 14.1 | 0.1 | 5.0 | 9.8 | 0.1 | 0/10 |
| H *(changes RD-48)* column only for deploy | 12% | 77% | 12.3 | 17.8 | 5.0 | 14.3 | 0.0 | 6.3 | 4.8 | 0.0 | 0/10 |

**Findings**

1. **Two causes of passing.** In 6 baseline games, 139 of 480 turns had no usable rotation. With
   unlimited resources 95 of those would have had a move (**poverty**); 44 would not (**geometry**) — mostly
   when all five of a player's workers stand in the Past. Each rotation changes only one of the two
   things a move needs (column or profession), and the Gate wheel also drags the Past ring, so for a
   given profession sometimes no column lines up at all.
2. **Any extra resources cut passing roughly in half** (B, C, D: 58% → 27–29%). Pass income (D) works
   differently from the others: its remaining passes are mostly *chosen*, not forced (41% forced), because
   a pass now pays — watch that it does not become the best move.
3. **Best of the rule-preserving options: start with 3 of each + a small pass income (I)** — 20% passes,
   3× the moves of the baseline, final TF 9. Still a negative score on average.
4. Relaxing RD-48 (G, H) helps most, but changes your ruling — shown for comparison only.
5. **Bigger problem: no variant ever completes a Project or raises Temporal Restoration** (TR 0.0, no
   game ends by TR in 90 games). Even with the movement fixed, the game cannot end except by a round
   limit. This is UR-36 (economy too slow) and needs its own look: Project costs and how TR is gained.

## Method

* **Players:** the greedy one-ply heuristic bot (`src/game/ai/Bot.ts`). For each turn it tries 8
  rotations × every distinct legal move (and passing), resolves card decisions greedily and keeps the
  best-evaluated result. It does not plan ahead or model opponents.
* **Runs:** 2 players, 4 games per variant (seeds `report-2p-0…3`), 400-turn cap (200 rounds),
  plus earlier diagnostic runs on seeds `probe-2p-0…2`. Raw tables: [`docs/balance/`](balance/).
* **Reproduce:** `npm run simulate -- --games 4 --players 2 --seed report --config '<json>'`, or the
  in-app **Simulation Lab**.
* **Caveat:** bot play is much weaker than human play, and 4 games per variant is a small sample.
  Read the numbers as *where to look*, not as verdicts. Everything below should be checked at the table.

## Headline results

| Variant | Ended (TR / cap) | Rounds | Completed Projects / player | Passes / player | LP: Projects · Achievements · Agendas · Other |
|---|---|---|---|---|---|
| A — current defaults | 0 / 4 | 200 (cap) | 1.1 | 1.0 | 11.6 · 25.1 · 24.6 · 15.0 |
| B — + market rotation (RD-43) | 0 / 4 | 200 (cap) | 0.9 | 32.9 | 9.6 · 25.8 · 22.8 · 12.8 |
| C — + rotation, no pass Fractures | 0 / 4 | 200 (cap) | 1.4 | 2.1 | 15.3 · 25.8 · 25.4 · 14.1 |
| D — C with TR target 4 | 4 / 0 | 173 | 1.1 | 1.1 | 11.8 · 25.8 · 23.8 · 12.1 |
| A on `probe` seeds (3 games) | 0 / 3 | 200 (cap) | 0 | 118.7 | 0 · 9.3 · 14.2 · 6.2 |
| C on `probe` seeds (3 games) | 0 / 3 | 200 (cap) | 1.5 | 0.8 | 16.7 · 23.8 · 25.8 · 12.7 |

## Findings

### 1. The economy is far too slow for the Temporal Restoration target (UR-36) — **all variants**
Bots complete about **1–1.5 Projects per player in 200 rounds**. No game reached TR 12; even a TR
target of 4 took ~173 rounds. A heavy euro usually ends in 10–25 rounds. Even if humans are 5–10×
more efficient than the bot, the scientific chain (Artifact → Technology → Facility → Project, then
three development steps, each needing a specific worker to return through Origin) is too long for
the current costs and target.

*Options:* shorten the chain (e.g. Projects need one Facility type fewer, or development stages
combine), make Project acquisition require prerequisites but development cheaper, award TR for
intermediate stages, or lower the TR target substantially (e.g. 6–8 for 2 players).

### 2. Projects are not the main source of Legacy Points
The spec says Projects should generate most LP. In simulation they give **~12–15 LP**, while
**Achievements (~25) and Agendas (~24)** each give about twice that. Project LP (7/10/14) is too low
relative to objective LP, or Projects are too hard to finish (see 1).

### 3. Stall loop: Portal Fracture spiral (UR-34) — **some games**
Each pass adds 1 TF to the shared Portal; every return from the Future must collect it. Once the
Portal holds several TF, returning costs more LP than it gains, so players pass instead, which adds
more TF. On the `probe` seeds this produced **~119 passes per player** and **no completed Projects**.
Turning pass contamination off (variant C) removed it completely (≤2 passes).

*Options:* collect only resources from the Portal (Fractures stay or decay), cap Portal TF, make
pass contamination land on the passer's own wheels only, or give the passer the Fracture directly.

### 4. Stall loop: Future blockade (UR-33)
The Future has 5 spaces for everyone and nothing forces a worker to leave. One bot held 4 of 5,
which blocked every opponent's Present → Future advance and then the Present itself.
*Options:* a Future worker must return on its owner's next turn; or a player may hold at most one
(or two) Future spaces; or a new arrival displaces the oldest worker.

### 5. Stall loop: market stagnation (UR-35)
Markets only refresh on purchase. If no market Technology matches anyone's Artifact types, nobody
can buy one and the whole chain stalls; one diagnostic game had **0 Technologies after 150 turns**.
RD-43 market rotation (now an option) fixes the mechanism. On the `report` seeds the effect on
Project counts was small, so its value is mainly as insurance against freezes.

### 6. Other signals
* **Future actions dominate** (~30% of all board moves): every Future visit draws Projects, so bots
  churn acquisitions they cannot develop.
* **Workforce maxes out:** players end with 13–15 workers; recruitment may be too cheap.
* **Wheel Enhancements were never installed** by bots (0 in every variant). Either they are too
  expensive for their effect, or the Explorer's Lab spot competes badly with its return-track bonus.
  Worth a human test.
* **Seat 1 won 75%** in every variant, but the same seeds were reused and n = 4: watch, don't act yet.
* **Achievements:** the accessible tier is claimed almost always; several ambitious ones never are.
  See the per-variant tables in `docs/balance/`.

## Proposed next steps

1. Rule on UR-33, UR-34 and UR-35 (each is a configurable switch or a small engine change).
2. Pick a target game length (e.g. 15–20 rounds) and tune Project prerequisites, costs, TR rewards
   and the TR target until simulations land near it. Then test with humans to calibrate the bot gap.
3. Raise Project LP or lower objective LP so Projects become the principal source of points.
4. Re-run with 20+ games per variant and 3–4 players once the stalls are resolved.
