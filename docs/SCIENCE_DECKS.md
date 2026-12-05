> **Superseded by RD-90 (2026-12-05):** every science deck now has 5 types × 6 cards (Maps removed; Institutional,
> Biological and Structural added). Each lower type is required 12 times — twice alone, every pair and every triple
> once. The lists live in `src/game/data/cards.ts`. The funnel below is kept for history.

# Science decks — 6 → 5 → 4 → 3 funnel (RD-64)

Status: **implemented (RD-64)**. The tables below use the research labels; the game assigns them as follows (rows were
relabelled so each type's easy cards fit its theme — the balance is unchanged by relabelling):

* Artifacts A1–A6 = Records, Tools, Samples, Anomalies, Relics, Maps
* Technologies (rows of the Technology table) — Fabrication = T1 row, Computation = T2, Medicine = T3, Energy = T4, Chronometry = T5
* Technology types T1–T5 inside Facility requirements = Energy, Computation, Fabrication, Medicine, Chronometry
* Facilities (rows) — Research = F1 row, Production = F2, Power = F3, Engineering = F4
* Facility types F1–F4 inside Project requirements = Production, Research, Power, Engineering
* Projects (rows) — Mechanical = P1 row, Temporal = P2, Quantum = P3

The exact lists live in `src/game/data/cards.ts` (`TECH_REQUIRES`, `FACILITY_REQUIRES`, `PROJECT_REQUIRES`).

| Deck | Cards | Own types × copies | Cards needing 1 / 2 / 3 types | Requirement symbols |
|---|---|---|---|---|
| Artifacts | 36 | 6 × 6 | – | – |
| Technologies | 30 | 5 × 6 | 10 / 10 / 10 | 60 (Artifact symbols) |
| Facilities | 24 | 4 × 6 | 8 / 8 / 8 | 48 (Technology symbols) |
| Projects | 18 | 3 × 6 | 6 / 6 / 6 | 36 (Facility symbols) |

Every own type gets **2 cards needing 1 type, 2 needing 2 and 2 needing 3**.

## Fairness rules

1. **Types:** every lower type appears the same number of times in the deck.
2. **Pairs:** every pair of lower types appears together on at least one card, and as evenly as possible.
3. **Own types:** each own type uses the lower types as evenly as possible.
4. **No repeats:** no requirement appears twice within the same group, unless the group is larger than the number of possible combinations.

## Technologies — 30 cards (over 6 Artifact types)

| Check | Result |
|---|---|
| Artifact symbols per type | 10 / 10 / 10 / 10 / 10 / 10 — **exact** |
| In 1-type cards | 2 / 2 / 2 / 2 / 1 / 1 (10 cards cannot split evenly over 6 types) |
| In 2-type cards | 3 / 3 / 3 / 3 / 4 / 4 — evens out the 1-type cards |
| In 3-type cards | 5 / 5 / 5 / 5 / 5 / 5 — a balanced block design: every pair exactly twice |
| Pair coverage (all cards) | every one of the 15 pairs appears 2–3 times |
| Per Technology type | **each type uses every Artifact type exactly twice** |

The 10 two-type cards are all 15 pairs except A5+A1, A1+A2, A2+A3, A3+A4 and A4+A6 (these pairs still appear twice among the three-type cards).

| Type | Needs 1 type | Needs 2 types | Needs 3 types |
|---|---|---|---|
| T1 | A2 · A3 | A1+A4 · A3+A6 | A1+A5+A6 · A2+A4+A5 |
| T2 | A1 · A2 | A2+A6 · A4+A5 | A1+A3+A5 · A3+A4+A6 |
| T3 | A3 · A4 | A1+A3 · A2+A5 | A1+A4+A6 · A2+A5+A6 |
| T4 | A1 · A5 | A1+A6 · A2+A4 | A2+A3+A6 · A3+A4+A5 |
| T5 | A4 · A6 | A3+A5 · A5+A6 | A1+A2+A3 · A1+A2+A4 |

## Facilities — 24 cards (over 5 Technology types)

48 symbols cannot split evenly over 5 types, so the best possible is ±1.

| Check | Result |
|---|---|
| Technology symbols per type | 9 / 10 / 10 / 9 / 10 — the best possible |
| In 1-type / 2-type / 3-type cards | 1/2/2/1/2 · 3/3/3/4/3 · 5/5/5/4/5 |
| Pair coverage | all 10 pairs, each 3–4 times |
| No repeats | 8 different pairs, 8 different triples |
| Per Facility type | each uses every Technology type 2–3 times |

| Type | Needs 1 type | Needs 2 types | Needs 3 types |
|---|---|---|---|
| F1 | T2 · T4 | T1+T4 · T3+T4 | T1+T2+T5 · T1+T3+T5 |
| F2 | T3 · T5 | T1+T2 · T4+T5 | T1+T3+T4 · T2+T3+T5 |
| F3 | T1 · T2 | T2+T3 · T3+T5 | T1+T4+T5 · T2+T4+T5 |
| F4 | T3 · T5 | T1+T5 · T2+T4 | T1+T2+T3 · T2+T3+T4 |

## Projects — 18 cards (over 4 Facility types)

| Check | Result |
|---|---|
| Facility symbols per type | 9 / 9 / 9 / 9 — **exact** |
| In 1-type / 2-type / 3-type cards | 2/1/1/2 · 3/3/3/3 · 4/5/5/4 |
| Pair coverage | all 6 pairs, each 3–5 times; all 6 pairs once among the 2-type cards |
| Repeats | only 4 triples exist, so 2 of the 6 three-type cards repeat (F1+F2+F3 twice, F2+F3+F4 twice) |
| Per Project type | **each type uses every Facility type exactly 3 times** |

| Type | Needs 1 type | Needs 2 types | Needs 3 types |
|---|---|---|---|
| P1 | F1 · F4 | F1+F4 · F2+F3 | F1+F2+F3 · F2+F3+F4 |
| P2 | F3 · F4 | F1+F3 · F2+F4 | F1+F2+F3 · F1+F2+F4 |
| P3 | F1 · F2 | F1+F2 · F3+F4 | F1+F3+F4 · F2+F3+F4 |

## Chance that a card is playable

Average over a deck with an equal 1 / 2 / 3 mix, by how many lower types the player owns:

| Types owned | Technologies (6) | Facilities (5) | Projects (4) |
|---|---|---|---|
| 1 | 6% | 7% | 8% |
| 2 | 13% | 17% | 22% |
| 3 | 25% | 33% | 50% |
| 4 | 42% | 60% | 100% |
| 5 | 67% | 100% | – |
