# Chronotechnia — Game Specification (digital implementation)

> *History is not written. It is forged.*

This document is the implementation-facing digest of the Chronotechnia master development prompt.
It states **what the engine models**. Rules that are established are written plainly; anything the
engine assumes is cross-referenced to `RULES_DECISIONS.md` (prototype assumptions, IDs `RD-xx`) or
`UNRESOLVED_RULES.md` (open questions, IDs `UR-xx`).

No separate Game Rules / Card Catalog documents were present in the repository when this was
written (2026-11-24). The master prompt is the sole source.

---

## 1. Board architecture

### 1.1 Coordinate system
* Angles are measured in degrees **clockwise from 12 o'clock**.
* Five fixed external Gates sit at 72° intervals: index `0..4` = α β γ δ ε, Gate *i* centred on `i × 72°`,
  spanning `[i×72 − 36, i×72 + 36]`.
* All three rings rotate in **72° mechanical steps**. A ring's rotation is an unbounded integer
  `steps` (clockwise positive); alignment uses `steps mod 5`. Unbounded values are kept so the UI can
  animate in the true direction.
* A board space with base Gate `b` is aligned with Gate `(b + steps) mod 5`.

### 1.2 Past ring — 6 segments, 25 worker spaces

| Segment | Action | Base angular span | Base Gate | Spaces |
|---|---|---|---|---|
| P1 | Excavation | −36° → 0° (first half of α) | α | 3 |
| P2 | Temporal Anomaly | 0° → 36° (second half of α) | α | 2 |
| P3 | Material Recovery | 36° → 108° | β | 5 |
| P4 | Ancient Archives | 108° → 180° | γ | 5 |
| P5 | Lost Outpost | 180° → 252° | δ | 5 |
| P6 | Historical Expedition | 252° → 324° | ε | 5 |

The six segments are **not** equal 60° slices: P1 and P2 are 36° each. Because the ring moves in 72°
steps, P1/P2 always share one Gate region together.

### 1.3 Present ring — 5 equal segments, 20 spaces (RD-59)
M1 Research Institute, M2 Construction Complex, M3 Research Grants, M4 Recruitment Academy,
M5 Scientific Council — each 72°, base Gates α..ε, 4 spaces each (the 4th neutral, with its own counter).

### 1.4 Future ring — 4 segments, 15 spaces (RD-54 / RD-59: each discipline = profession spot + neutral spot + forfeit neutral spot)
| Segment | Span | Spaces (base Gate → discipline) |
|---|---|---|
| F1 | −36° → 108° (α+β, double width) | F1a: α → Mechanical, F1b: β → Structural |
| F2 | 108° → 180° | γ → Quantum |
| F3 | 180° → 252° | δ → Biological |
| F4 | 252° → 324° | ε → Temporal |

Every Future space has exactly one Gate at any time; the two F1 spaces are distinct.

### 1.5 Origin and the Future Portal
Origin (⊙) is the board centre — not a sixth external Gate. It hosts the **Future Portal**, a shared
public deposit pool fed by Future-ring rotation payments and pass contamination.

### 1.6 Worker-space specialization
Worker spots follow the designer table (RD-52). Each spot is marked with one profession (the first
listed in an action is its preferred spot, the second its secondary spot) or is neutral; neutral
spots are open to all professions (RD-44). Some neutral spots carry +1 or +2 personal Temporal
Fractures (`tf`). The board writes each action on its sector: name : word, symbols and capacity per spot (RD-53).

| ID | Action | Worker spots | Effect |
|---|---|---|---|
| P1 | Excavation | Explorer, Scientist, Neutral | Draw 3/2/1 Artifacts, keep 1 |
| P2 | Temporal Anomaly | Chronomancer, Explorer | Draw 3/2 Masteries, keep 1 |
| P3 | Material Recovery | Architect, Engineer, Neutral, Neutral (+1 TF), Neutral (+2 TF) | Gain 4/3/2/2/2 Materials |
| P4 | Ancient Archives | Scientist, Chronomancer, Neutral, Neutral (+1 TF), Neutral (+2 TF) | Gain 4/3/2/2/2 Knowledge |
| P5 | Lost Outpost | Engineer, Architect, Neutral, Neutral (+1 TF), Neutral (+2 TF) | Exchange: each Energy or Credit paid gives 3/2/1/1/1 Materials or Knowledge (any split) — RD-53 |
| P6 | Historical Expedition | Neutral ×3, Neutral (+1 TF), Neutral (+2 TF) | Choose 2 Materials, 2 Knowledge, or 1 of each |
| M1 | Research Institute | Engineer, Scientist, Neutral | Research Technology; discount 2/1/0 on any resource — RD-53 |
| M2 | Construction Complex | Architect, Engineer, Neutral | Construct Facility; Materials discount 2/1/0 |
| M3 | Research Grants | Chronomancer, Architect, Neutral | Gain 4/3/2 Credits |
| M4 | Recruitment Academy | Explorer, Chronomancer, Neutral | Recruit 1 worker of any of the five professions for 3/4/5 Credits — RD-53 |
| M5 | Scientific Council | Scientist, Explorer, Neutral | Draw 3/2/1 Research Agendas, keep 1 |
| F1-A | Mechanical Project | Engineer, Neutral | Draw 3/1 Mechanical Projects, keep 1 (RD-54) |
| F1-B | Structural Project | Architect, Neutral | Draw 3/1 Structural Projects, keep 1 (RD-54) |
| F2 | Quantum Project | Scientist, Neutral | Draw 3/1 Quantum Projects, keep 1 (RD-54) |
| F3 | Biological Project | Explorer, Neutral | Draw 3/1 Biological Projects, keep 1 (RD-54) |
| F4 | Temporal Project | Chronomancer, Neutral | Draw 3/1 Temporal Projects, keep 1 (RD-54) |

---

## 2. Personal Laboratory

* **Gate wheel (left)** — six physical positions holding tiles {α β γ δ ε ⊙}, randomly arranged at
  setup (UR-03). One notch = 60° of wheel = **one 72° step of the Past ring** (6→5 transmission, so the
  selected tile and the ring alignment drift relative to each other). Each player's Gate wheel is
  independent.
* **Profession wheel (right)** — five positions holding the five profession tiles, randomly
  arranged per player. **All players' Profession wheels share one rotation index** and the Present ring
  turns with them. Different arrangements ⇒ different selected professions per player.
* **Selection** — a fixed pointer at the top of each wheel. With sectors numbered clockwise from the
  top at rotation 0, the selected sector is `(−rotation) mod n`.
* **Five profession return tracks**, five numbered spots each.
* **Start area** — where starting workers wait before their first deployment.
* Inventory: Materials, Knowledge, Credits, Energy, personal Temporal Fractures.

### 2.1 Professions and workers
Explorer (compass), Engineer (wrench), Scientist (flask), Architect (drafting compass),
Chronomancer (hourglass). One of each at start; max 5 per profession / 15 total (enforced).
New workers come only from M4 Recruitment Academy and wait at the Lab entrance until deployed.

### 2.1a Action decisions
Moves onto P6 (Expedition gain) and M4 (which professions to recruit) carry an `ActionChoice` on the
`MOVE_WORKER` command. Optional decisions may be declined; invalid ones reject the move (RD-20).

### 2.2 Lab return bonus
| Profession | Spot *n* (1–5) reward |
|---|---|
| Explorer | +n Materials |
| Engineer | +n Energy |
| Scientist | +n Knowledge |
| Architect | +n Credits |
| Chronomancer | remove n personal TF (RD-11 fallback) |

Spot assignment: lowest available spot (RD-10, configurable).

---

## 3. Rotation economy

| Mechanism | Natural direction | Natural cost | Reverse cost | Deposits go to | Drives |
|---|---|---|---|---|---|
| Gate wheel | clockwise | 1st notch free, then 1 Energy/notch | 1 Knowledge/notch | own Gate-wheel sectors | Past ring |
| Profession wheel | counter-clockwise | 1st notch free, then 1 Credit/notch | 1 Knowledge/notch | own Profession-wheel sectors | Present ring + all Profession wheels |
| Future ring | clockwise | 1 Material/notch — **never free** | 1 Knowledge/notch | Future Portal (shared) | Future ring |

* One direction per manipulation; at least one notch.
* Maximum notches per manipulation: wheel size − 1 (RD-03).
* Payment for each notch is deposited on the sector **the pointer leaves** during that notch (RD-02).
* Deposits are never returned to the supply; they stay until collected.

### 3.1 Collection
* After a worker move, the active player collects the **settled** contents of the selected sector of the
  wheel they rotated this turn (Gate or Profession).
* A worker returning Future → Origin → Lab collects the **settled** contents of the Future Portal,
  regardless of which mechanism was rotated.
* Collected TF goes to the collector's personal supply.
* **No same-turn recovery:** every deposit made during a turn is placed in a *fresh* bucket and becomes
  *settled* only at end of turn (RD-01).

### 3.2 Future rotation legality
The Future ring may only be chosen if, after the rotation, the player has a legal qualifying movement
(Present → Future, or Future → Origin → Lab), and that movement then becomes mandatory (no pass).

---

## 4. Turn structure

1. **Rotate ONE wheel or pass** (RD-51) — either choose one mechanism (Gate wheel, Profession wheel or
   Future ring) and rotate it (direction + notches; pay; deposit; drive rings), or pass without rotating
   and receive 1 personal Temporal Fracture (the turn ends).
2. **Move one worker** — mandatory after a rotation; a rotation that leaves no legal move is refused.
   (The UI commits the rotation and the move together.)
3. **Resolve** — occupy space → space TF → action effect → collection(s) → Lab-return bonus.
4. **End turn** — settle fresh deposits, next player.

## 5. Worker journey

`LAB → PAST → PRESENT → FUTURE → ORIGIN → LAB`. No skipping. Movement legality lives in
`src/game/engine/MovementEngine.ts` and follows the prototype model RD-04/RD-05:

* **Deploy (Lab → Past):** worker's profession must equal the active player's selected profession;
  destination is any free space in a Past segment aligned with the selected Gate (Origin tile: RD-05).
* **Advance (Past → Present, Present → Future):** radial — the worker drops to the ring directly
  inside its current Gate region.
* **Return (Future → Origin → Lab):** always available; collect portal, then Lab return bonus.

## 6. Temporal Fractures
Tracked separately: personal supply, each Gate-wheel sector, each Profession-wheel sector, Future
Portal. Sources: crowded neutral spots (+1 / +2, RD-52), passing instead of rotating (+1, RD-51),
optional pass contamination (RD-08, off), collection of contaminated deposits. Removal: Chronomancer return. End-game penalty
−2 LP per personal TF (configurable).

## 7. Timeline actions (Phase 1 resolution)

| ID | Neutral / Secondary / Preferred | Phase 1 status |
|---|---|---|
| P1 | draw 1/2/3 keep 1 Artifact (discovery effect applies) | implemented (Phase 3) |
| P2 | draw 2/3 keep 1 Mastery (no neutral spot) | implemented (Phase 4) |
| P3 | +2/3/4 Materials | implemented |
| P4 | +2/3/4 Knowledge | implemented |
| P5 | Lost Outpost: pay any Energy / Credits, each gives 1/2/3 Materials or Knowledge, split as chosen (RD-53) | implemented |
| P6 | choose 2M / 2K / 1M+1K | implemented |
| M1 | research a Technology from the market, −0/1/2 on any resource (largest first, RD-53) | implemented |
| M2 | construct a Facility from the market, −0/1/2 Materials (RD-52) | implemented |
| M3 | +2/3/4 Credits (Architect secondary, Chronomancer preferred) | implemented |
| M4 | recruit 1 worker of any profession for 5C / 4C / 3C (RD-53) | implemented |
| M5 | draw 1/2/3 Research Agendas, keep 1 | implemented (Phase 4) |
| F* | draw 3 (profession spot) / 1 (neutral spot) Projects of the space's discipline, keep 1 (Initiated, RD-54) | implemented |

## 8. Scientific system (Phase 3)
ARTIFACTS → TECHNOLOGIES → FACILITIES → PROJECTS. A requirement is met by **owning** at least one
card of each required type; nothing is consumed. Resource costs are paid separately.

| Category | Types (icon) | Requires | Worker spot | Data |
|---|---|---|---|---|
| Artifacts ×30 | Records, Tools, Samples, Anomalies, Relics | — | — | discovery effects |
| Technologies ×30 | Energy, Computation, Fabrication, Medicine, Chronometry | Artifact types | Engineer → activation | cost, learned passive, activation |
| Facilities ×30 | Production, Research, Power, Institutional, Engineering | Technology types only | Architect → operate / upgrade | cost, Level I op, upgrade cost, Level II op, advanced passive |
| Projects ×30 | Mechanical, Quantum, Biological, Structural, Temporal | Facility types | Scientist → develop | 3 stage costs + stage effects, LP, TR |

* **Prerequisite distribution** per dependent category: 10 single, 10 pair, 10 triple; every pair and
  triple exactly once; every predecessor type 12×; no repeats (RD-30, verified by tests).
* **Effects** are structured data (`gain`, `removeTf`, `cleanseWheels`, `lp`, `tr`, `gainPer`) with
  explicit handlers in `EffectEngine`; card text is generated from the data.
* **Passives** (`actionBonus`, `returnBonus`, `freeNotch`, `discount`, `tfShield`) in `PassiveEngine`.
* **Project stages**: 1 Initiated → 2 Researched → 3 Implemented → 4 Completed. Completion gives LP
  and Temporal Restoration.

## 9. Advanced systems (Phase 4)

| System | Count / types | Acquired | Used |
|---|---|---|---|
| Temporal Masteries | 30: 10 Permanent (∞), 10 Instant (▶), 10 Triggered (🔔); capacity 1–3 charges | P2 Temporal Anomaly: reveal 1/2/3, keep 1 (full charges) | Permanent / Triggered fire automatically (1 charge each); Instant invoked on your turn; Chronomancer return recharges (↻) |
| Scientific Achievements | 30: 10 accessible (3 LP), 10 intermediate (5 LP), 10 ambitious (8 LP) | 5 revealed at setup (2/2/1) | Claimed automatically at end of own turn; once per player; first claimant +2 LP |
| Research Agendas | 30 in 6 themes (specialization, diversification, reconstruction, industry, workforce, fractures) | 1 dealt at setup; M5 reveals 1/2/3, may take 1 (limit 2) | Private; threshold or per-unit LP at game end |
| Wheel Enhancements | 30: 15 Gate wheel, 15 Profession wheel | Returning Explorer installs one from a 4-card market on a chosen sector | Effect applies while that sector is selected |

Goals use a shared data model: `Metric` (e.g. owned Technologies, distinct Artifact types, completed
Projects, workers, personal TF) and `Condition` (metric ≥ / ≤ value), evaluated by `MetricEngine`.

## 10. Endgame (Phase 5)
* Completed Projects advance **Temporal Restoration**. Reaching the target (default 12/15/18 for
  2–4 players) at the end of a turn starts the **final round**; the game ends when that round
  completes, so every player has the same number of turns (RD-40). Optional round limit.
* **Final LP** = completed-Project LP + Achievement LP + Agenda LP + other LP − 2 × personal TF.
  Ties: fewer TF, then more completed Projects (RD-41).
* Every command is recorded; origin + commands replay the game exactly (history viewer).

Every profession now has a Lab card spot: Engineer → Technology, Architect → Facility, Scientist →
Project, Chronomancer → Mastery, Explorer → Wheel Enhancement.

## 11. Designer rulings (2026-11-25)
* **2–4 players**, colours **red, blue, green, yellow**; all of a player's worker tokens share that colour.
* **The two wheels pick the move** (RD-48 / RD-50, 2026-11-26): the selected profession picks one
  worker type. A selected Gate α–ε picks one column, inside which that type may step Lab → Past,
  Past → Present or Present → Future. Selected Origin ⊙ allows only Future → Origin → Lab returns
  (any Future space); in the Lab the player chooses the return track or a card spot.
* **Start** (RD-49): workers on spot 1 of their return tracks; one of each resource.
* **Space eligibility:** a worker may only occupy a space marked with its own profession or an unmarked
  ("any") space — on every move. Marks still set preferred / secondary / neutral rewards.
