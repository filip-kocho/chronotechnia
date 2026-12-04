# Unresolved Rules

Open design questions. The prototype keeps running using the default noted in each row (see the
linked `RD-xx` in `RULES_DECISIONS.md`). **None of these defaults should be treated as final.**

| ID | Question | Prototype default | Needs |
|---|---|---|---|
| UR-01 | ~~Exact alignment between selected Gate, selected Profession and movement~~ — resolved by RD-48. | RD-48 | — |
| UR-02 | ~~What Origin (⊙) means~~ — resolved by RD-50. | RD-50 | — |
| UR-03 | **Origin placement rule** at setup for the Gate wheel (fixed position? never adjacent to …?). | Fully random (RD-15) | Designer ruling |
| UR-04 | **Six-space board revision.** TF on 5th (+1) / 6th (+2) space of six-space actions implies some actions get 6 spaces. Which ones? Does the 25/15/5 structure change? | Baseline 25/15/5 kept; 6-space TF supported as data only (no action uses it) | Board revision approval |
| UR-05 | **Chronomancer return when TF < printed reward.** | Remove what exists (RD-11) | Designer ruling |
| UR-06 | ~~Starting resources~~ — resolved by RD-49 (1 of each; workers on track spot 1). | RD-49 | — |
| UR-07 | **Project completion location** — Personal Lab vs. Future deployment. | Lab (config `projectCompletion`), not yet exercised (Phase 3) | Designer ruling |
| UR-08 | ~~TR endgame threshold.~~ **Resolved by RD-65:** 6 × players (12 / 18 / 24); earlier RD-55 used 8 × players. | RD-55 | — |
| UR-09 | ~~Max active Research Agendas.~~ **Resolved by RD-55:** players + 1. | RD-55 | — |
| UR-10 | ~~TF end-game penalty value.~~ **Resolved by RD-55:** −1 LP per Fracture. | RD-55 | — |
| UR-11 | **Achievement setup** (5 revealed, 2/2/1 tiers). First-claimant bonus **removed by RD-55** (0); open-card display of players + 1, claimed cards taken (**RD-56**). | RD-32 / RD-55 / RD-56 | Balance |
| UR-12 | **Wheel Enhancement effects** need a rebalance for the deposit economy. | First-draft effects (RD-35) | Design pass |
| UR-13 | Is the **gearing direction** Gate-CW ⇒ Past-CW (and Profession ⇒ Present) same-sense, or reversed as by meshing gears? | Same sense (RD-13) | Physical prototype check |
| UR-14 | Can a player rotate the **Future ring purely to return** a worker (rotation is then only a payment into the portal)? Spec permits; confirm intent. | Allowed | Designer ruling |
| UR-15 | ~~Which worker spaces are preferred/secondary~~ — resolved by RD-52 (designer table). | RD-52 | — |
| UR-16 | Does a **worker move from the start area** count as "Lab" for deployment (assumed yes), and can workers on Tech/Facility/Project spaces deploy directly (Phase 3)? | Yes / yes | Confirm |
| UR-17 | **Starting player and turn order** (clockwise seat order assumed). | Seat 1, then ascending | Confirm |
| UR-18 | ~~M4 base price.~~ **Resolved by RD-53:** 3/4/5 Credits (preferred / secondary / neutral), one worker of any profession. | RD-53 | — |
| UR-19 | **Which profession** a recruit has: player's free choice, the selected profession, or tied to the space? | Free choice (RD-19) | Designer ruling |
| UR-20 | ~~Returning to a card worker space~~ — resolved for Technologies, Facilities and Projects by RD-25. Mastery and Enhancement spots remain for Phase 4. | RD-25 | Confirm RD-25 |
| UR-21 | ~~How P5 Lost Technologies differs from M1.~~ **Resolved by RD-53:** P5 is now Lost Outpost, an Energy/Credit → Materials/Knowledge exchange. Technologies come only from the M1 market. | RD-53 | — |
| UR-22 | Must a Project's Facility prerequisites be owned to **acquire** it, or only to develop it? | Only to develop (RD-26) | Designer ruling |
| UR-23 | **Balance of all 120 cards** (costs, rewards, LP/TR, passive strength). | First draft (RD-31) | Balance pass / playtests |
| UR-24 | What happens when a **deck runs out** (reshuffle unchosen cards? game-end trigger?). | Nothing more can be drawn (RD-22) | Designer ruling |
| UR-25 | Can an Architect **upgrade and operate** a Facility in the same return, and does upgrading need Technology prerequisites again? | Upgrade only (no operation); no re-check | Designer ruling |
| UR-26 | Do players **start with Research Agendas**, and how many (deal N keep M?). | Deal 1 (RD-33) | Designer ruling |
| UR-27 | **Agenda limit behaviour**: discard choice, oldest replaced, or refuse? | Oldest replaced (RD-34) | Designer ruling |
| UR-28 | **Who installs Wheel Enhancements, and how are they acquired?** The spec only names a "wheel enhancement operation" among Lab returns. | Returning Explorer, from a 4-card market (RD-36) | Designer ruling |
| UR-29 | **Mastery timing details**: can Instants be used on another player's turn? Do automatic Permanent/Triggered uses ever become optional? | Own turn only; always automatic (RD-37) | Designer ruling |
| UR-30 | **Achievement timing**: claimed at end of own turn (current) vs. immediately mid-turn vs. checked for all players every turn. | End of own turn (RD-32) | Designer ruling |
| UR-31 | **What exactly happens "after the endgame"** (spec §3): final round, immediate end, or a special final phase? Are there other end triggers (empty Project decks)? | Finish the round (RD-40) | Designer ruling |
| UR-32 | **Tie-breakers.** | Fewer TF, then more completed Projects (RD-41) | Designer ruling |
| UR-33 | **Future blockade.** The Future has only 5 spaces shared by all players and nothing forces a worker to leave. In simulation one player held 4 of 5, blocking every opponent's Present → Future advance (and then the Present). Should Future workers have to return (e.g. at their owner's next turn), or be displaceable? | No forced return | Designer ruling — see BALANCE_REPORT.md |
| UR-34 | **Portal Fracture spiral.** Each pass adds 1 TF to the shared Portal; every Future return must collect it. Once the Portal holds several TF, returning costs more LP than it gains, so players pass instead — which adds more TF. Is TF collection from the Portal meant to be optional / capped, or should pass contamination differ (RD-08)? | RD-08 as specified | Designer ruling — see BALANCE_REPORT.md |
| UR-35 | **Market stagnation.** *Resolved by RD-55 (round-start refill + paid replacement of the cards left).* Markets only refresh on purchase; if no market Technology matches any player's Artifact types, nobody can ever buy and the scientific chain stalls. Is there a market refresh rule? | None (RD-43 available as an option) | Designer ruling |
| UR-38 | ~~What Origin (⊙) allows~~ — resolved by RD-50 (return sector). | RD-50 | — |
| UR-39 | **Pass spiral under RD-48/RD-50.** Every move now needs both wheels aligned (the right profession plus the right column or ⊙), while opponents keep turning the Past ring and the shared Profession wheel. With 1 starting resource per type, aligning usually costs paid notches; a player who cannot move earns nothing. In simulation bots passed ~85% of turns and returned no workers in 100 turns (bot planning is one turn deep, so humans will do better). Consider: more starting resources, cheaper notches, a small income on a pass, or a free "free choice" sector. **Since RD-51 each pass costs the passer 1 TF (−2 LP at the end)**, so a spiral of passes is now also a scoring problem — re-run simulations. **Lever comparison 2026-11-28 (BALANCE_REPORT):** ~2/3 of forced passes are poverty, ~1/3 geometry; starting with 3 of each plus +1 K/C/E on a pass cut passing 58% → 20%. New config levers: `freeNaturalNotches`, `passIncome`. | Unchanged | Playtest + designer ruling |
| UR-37 | ~~Future access under RD-44~~ — resolved by RD-52: one Future spot per discipline, open only to its profession. | RD-52 | — |
| UR-36 | **Game length / economy speed.** Even with RD-43 on and pass contamination off, bots complete ~1.5 Projects each in 200 rounds; the TR target of 12 is never reached. Costs, rewards or the target need a large adjustment (or the bot is far weaker than humans). | Unchanged | Balance pass + human playtests |
