import { useMemo, useState, type ReactNode } from 'react';
import { ArrowRight, Lightbulb, Undo2 } from 'lucide-react';
import { createGame } from '../../game/engine/GameEngine';
import { GATE_WHEEL_SIZE, NATURAL_DIRECTION, selectedGateSector, selectedProfessionSector } from '../../game/engine/RotationEngine';
import { validateRotation } from '../../game/engine/TurnEngine';
import { formatPile } from '../../game/engine/ResourceEngine';
import { useGameStore } from '../../game/state/gameStore';
import type { Direction } from '../../game/types/board';
import { ARTIFACT_TYPES, FACILITY_TYPES, PROJECT_TYPES, TECHNOLOGY_TYPES } from '../../game/types/cards';
import { MainBoard, type BoardInteraction } from '../board/MainBoard';
import { ACTION_EFFECT, ACTION_SYMBOL } from '../board/actionSymbols';
import { SEGMENTS, getSpace } from '../../game/data/board';
import { Wheel } from '../player/Wheel';
import { CATEGORY_COLOR, CATEGORY_ICON, TYPE_ICON, typeLabel } from '../cards/cardIcons';
import { GATE_GLYPH, GATE_NAME, PROFESSION_COLOR, PROFESSION_ICON, PROFESSION_LABEL, ResourceIcon, RestorationIcon } from '../ui/icons';

const READ_ONLY: BoardInteraction = {
  legalSpaces: new Set(),
  movableWorkers: new Set(),
  selectedWorkerId: null,
  canReturn: false,
  showIds: false,
  onSpace: () => {},
  onWorker: () => {},
  onOrigin: () => {},
};

/**
 * Designer request 2026-12-04: the rules as a teaching guide — first the idea and the goal, then one turn step by
 * step with an example, then the reference sections. Rule-decision numbers (RD-xx) are kept as small grey tags.
 */
const SECTIONS = [
  ['idea', 'The game in a minute'],
  ['setup', 'What you start with'],
  ['turn', 'Your turn, step by step'],
  ['journey', 'Moving workers: the two wheels'],
  ['rotation', 'Turning wheels & what it costs'],
  ['board', 'The time machine & its actions'],
  ['science', 'Building your science'],
  ['tokens', 'Tokens: Examination, License, Contract'],
  ['projects', 'Developing Projects'],
  ['lab', 'Coming home: Lab returns'],
  ['advanced', 'Masteries, goals, Enhancements'],
  ['fractures', 'Temporal Fractures'],
  ['end', 'End of the game & scoring'],
  ['tips', 'Tips for your first game'],
  ['glossary', 'Glossary'],
] as const;

function Section({ id, title, summary, children }: { id: string; title: string; summary?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-4">
      <h2>{title}</h2>
      {summary && (
        <p className="mb-3 rounded-lg border-l-4 border-brass-200/70 bg-brass-200/5 px-3 py-2 text-slate-200">
          <b className="mr-1 text-brass-100">In short:</b>
          {summary}
        </p>
      )}
      {children}
    </section>
  );
}

/** A rule-decision reference, kept small so it does not get in the way of reading. */
function Rd({ n }: { n: string }) {
  return <span className="ml-1 align-super text-[10px] text-slate-500">{n}</span>;
}

function Tip({ children }: { children: ReactNode }) {
  return (
    <p className="my-2 flex gap-2 rounded-lg bg-sky-950/40 px-3 py-2 text-sky-100">
      <Lightbulb size={16} className="mt-0.5 shrink-0 text-sky-300" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

function Example({ children }: { children: ReactNode }) {
  return (
    <div className="my-2 rounded-lg border border-white/10 bg-black/25 px-3 py-2">
      <p className="mb-1 text-[11px] uppercase tracking-[0.25em] text-brass-200">Example</p>
      {children}
    </div>
  );
}

export function RulesScreen() {
  const setScreen = useGameStore((s) => s.setScreen);
  const game = useGameStore((s) => s.game);
  const rulesBack = useGameStore((s) => s.rulesBack);
  const back = rulesBack === 'game' && game ? 'game' : 'menu';
  const demoBoard = useMemo(() => createGame({ seed: 'rules-board', players: [{ name: 'A', color: '#d9a441' }, { name: 'B', color: '#4fb3d9' }] }), []);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="gilded font-display text-3xl font-bold tracking-[0.3em]">RULES</h1>
        <button className="btn-secondary" onClick={() => setScreen(back)}>
          {back === 'game' ? 'Back to the game' : 'Back'}
        </button>
      </div>
      <div className="grid gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
        <nav className="panel h-fit p-3 text-sm lg:sticky lg:top-4" aria-label="Rules contents">
          <ol className="flex flex-col gap-1">
            {SECTIONS.map(([id, t], i) => (
              <li key={id}>
                <a href={`#${id}`} className="text-slate-300 hover:text-brass-100">
                  {i + 1}. {t}
                </a>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-[11px] text-slate-500">
            New to the game? Read 1–4, play, and come back to the rest when the game asks for it. Small grey tags (RD-xx) point to the
            rule decisions in docs/RULES_DECISIONS.md.
          </p>
        </nav>

        <article className="panel rules flex flex-col gap-8 p-6 text-sm leading-relaxed text-slate-300">
          <Section
            id="idea"
            title="1. The game in a minute"
            summary="Send workers through Past, Present and Future to gather resources and cards, build a chain of science from Artifacts to Projects, and complete Projects to restore time. Most Legacy Points (LP) wins."
          >
            <p>
              You lead a scientific Institution rebuilding a broken timeline. Your <b>workers</b> travel from your <b>Laboratory</b> into the{' '}
              <b>Past</b>, then the <b>Present</b>, then the <b>Future</b>, and come home through the <b>Origin ⊙</b> portal. Each place they stop
              is an <b>action</b>: it gives resources, workers, or cards.
            </p>
            <p>Cards build on each other — this chain is the heart of the game:</p>
            <ol>
              <li>
                <b>Artifacts</b> (dug up in the Past) unlock <b>Technologies</b>,
              </li>
              <li>
                <b>Technologies</b> unlock <b>Facilities</b>,
              </li>
              <li>
                <b>Facilities</b> unlock <b>Projects</b>,
              </li>
              <li>
                and completed <b>Projects</b> score the most LP and push <b>Temporal Restoration</b> <RestorationIcon size={14} className="inline-block align-[-2px]" /> forward. When <RestorationIcon size={14} className="inline-block align-[-2px]" /> reaches its target — or a player has
                completed 5 Projects — the game ends after the round <Rd n="RD-105" />.
              </li>
            </ol>
            <p>
              What makes CHRONOTECHNIA different: <b>you never pick a worker freely.</b> Two wheels on your board — the <b>Gate wheel</b> and the{' '}
              <b>Profession wheel</b> — decide which worker may move and where. Turning them costs resources, so planning your wheels is planning
              your turn.
            </p>
          </Section>

          <Section id="setup" title="2. What you start with" summary="Five workers (one per profession), 1 of each resource, one secret Agenda, and your two wheels.">
            <ul>
              <li>
                <b>Workers</b> — one of each profession, waiting on its <b>return track</b> in your Lab:{' '}
                {(['explorer', 'engineer', 'scientist', 'architect', 'chronomancer'] as const).map((p, i) => {
                  const Icon = PROFESSION_ICON[p];
                  return (
                    <span key={p}>
                      {i > 0 && ', '}
                      <span className="inline-flex items-center gap-1 whitespace-nowrap">
                        <Icon size={13} color={PROFESSION_COLOR[p]} /> {PROFESSION_LABEL[p]}
                      </span>
                    </span>
                  );
                })}
                . You can recruit more (up to 5 per profession, 15 in all).
              </li>
              <li>
                <b>Resources</b> — 1 each of Materials <ResourceIcon kind="materials" size={12} />, Knowledge <ResourceIcon kind="knowledge" size={12} />,
                Credits <ResourceIcon kind="credits" size={12} /> and Energy <ResourceIcon kind="energy" size={12} />. Temporal Fractures{' '}
                <ResourceIcon kind="tf" size={12} /> are bad: each costs 1 LP at the end.
              </li>
              <li>
                <b>A Research Agenda</b> — a secret goal scored at the end.
              </li>
              <li>
                <b>Your Gate wheel</b> (α β γ δ ⊙) and <b>Profession wheel</b> (the five professions). The Profession wheels of all players turn
                together.
              </li>
            </ul>
            <p>
              2–4 players. Each seat is a human (hot-seat on one screen) or a bot. Every player’s workers share one colour: red, blue, green or
              yellow.
            </p>
          </Section>

          <Section
            id="turn"
            title="3. Your turn, step by step"
            summary="(Optionally) turn wheels and exchange → move one worker one step (or bring one home) → the action happens."
          >
            <ol>
              <li>
                <b>Prepare (optional).</b> Turn any of your wheels — Gate wheel, Profession wheel, Future dial — as many notches as you can pay
                for, each wheel in one direction <Rd n="RD-76 / RD-78" />. The board previews the result; nothing is paid until you move, and
                Reset puts everything back. You may also <b>exchange</b> at any time on your turn: 2 Materials or 2 Knowledge → 1 Credit, 1 Credit →
                1 Materials or 1 Knowledge.
              </li>
              <li>
                <b>Move one worker one step</b> — click a glowing worker, then a glowing destination. Which workers glow depends on your wheels
                (section 4). If the space’s action needs a decision (which card, which token), a prompt asks you.
                <br />
                <i>Or</i> <b>Recalibrate</b> ↺: bring one of your board workers home — one in your selected Gate’s column, or of your selected
                profession (with ⊙ selected: of your selected profession only). It takes the lowest free spot of its return track and that spot’s
                reward, and 1 Fracture goes on the selected sector of the wheel you used.
                <br />
                <i>Only if you can do neither</i> may you <b>pass</b> ⊘.
              </li>
              <li>
                <b>Resolve</b> — in order: Fractures for a crowded spot, the action itself, then you collect whatever earlier payments wait on the
                selected sector of <b>both</b> your wheels (Gate and Profession), whether you turned them or not <Rd n="RD-95" />. A worker coming
                home also empties the Future Portal.
              </li>
              <li>
                <b>End of turn</b> — every public Achievement you now meet is claimed automatically. Next player.
              </li>
            </ol>
            <p>
              <b>Every action is mandatory</b>: you can only move to a spot whose action you can carry out (pay the recruit, take or reserve a
              card…), and then you must do it. Spots you cannot use simply do not glow.
            </p>
            <Example>
              <p>
                Your Gate wheel shows <b>β</b> and your Profession wheel <b>Engineer</b>. Only Engineers may move, and only within the β column. Your
                Engineer is home, so it can go to the Past space in column β. You would rather use your Explorer: turn the Profession wheel (1 Credit per
                notch) until it shows <b>Explorer</b>, then move the Explorer instead.
              </p>
            </Example>
            <p className="text-xs text-slate-400">
              Keyboard: Tab moves between wheel arrows, workers and glowing spaces; Enter or Space activates; Esc clears the wheel preview and
              selection.
            </p>
          </Section>

          <Section
            id="journey"
            title="4. Moving workers: the two wheels"
            summary="The Profession wheel says WHO may move; the Gate wheel says WHERE (one column of the board, or ⊙ = come home from the Future)."
          >
            <JourneyDiagram />
            <ul>
              <li>
                <b>Profession wheel</b> — only workers of the selected profession may move.
              </li>
              <li>
                <b>Gate wheel</b>:
                <ul>
                  <li>
                    a Gate <b>α, β, γ or δ</b> = one column of the board. A worker steps one stage inside that column: Lab → Past, Past →
                    Present, or Present → Future.
                  </li>
                  <li>
                    <b>Origin ⊙</b> = the portal. A worker of the selected profession standing anywhere in the Future goes back to your Lab{' '}
                    <Rd n="RD-50" />.
                  </li>
                </ul>
              </li>
              <li>
                <b>Spots are marked with professions.</b> A worker may only use a spot of its own profession or a neutral (unmarked) spot.
              </li>
              <li>
                <b>From home</b>, only the last worker on each return track can leave (the track is a stack) <Rd n="RD-75" />.
              </li>
              <li>
                <b>Back in the Lab</b> you choose: the worker’s <b>return track</b> (take that spot’s resources), or one of your <b>cards</b> to
                use it (section 10).
              </li>
            </ul>
            <Example>
              <p>
                With <b>α</b> and <b>Explorer</b> selected, only Explorers in the α column (or at home) can move, one step. With <b>⊙</b> and{' '}
                <b>Explorer</b>, only Explorers in the Future can move — home.
              </p>
            </Example>
          </Section>

          <Section
            id="rotation"
            title="5. Turning wheels & what it costs"
            summary="Every notch costs 1 resource. The payment is left on the wheel sector you turned away from — and you (or anyone) collect it later by selecting that sector again."
          >
            <table>
              <thead>
                <tr>
                  <th>Wheel</th>
                  <th>Natural (brass arrow)</th>
                  <th>Reverse (violet arrow)</th>
                  <th>Payment goes to</th>
                  <th>Also turns</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Gate wheel (α β γ δ ⊙)</td>
                  <td>
                    clockwise: 1 <ResourceIcon kind="materials" size={11} />
                  </td>
                  <td>
                    counter-clockwise: 1 <ResourceIcon kind="knowledge" size={11} />
                  </td>
                  <td>the Gate sector you leave</td>
                  <td>the Past ring (90° per notch)</td>
                </tr>
                <tr>
                  <td>Profession wheel (shared)</td>
                  <td>
                    counter-clockwise: 1 <ResourceIcon kind="credits" size={11} />
                  </td>
                  <td>
                    clockwise: 1 <ResourceIcon kind="knowledge" size={11} />
                  </td>
                  <td>the Profession sector you leave</td>
                  <td>the Present ring and everyone’s Profession wheel</td>
                </tr>
                <tr>
                  <td>Future dial</td>
                  <td>
                    clockwise: 1 <ResourceIcon kind="energy" size={11} />
                  </td>
                  <td>
                    counter-clockwise: 1 <ResourceIcon kind="knowledge" size={11} />
                  </td>
                  <td>the Future Portal</td>
                  <td>the Future ring</td>
                </tr>
              </tbody>
            </table>
            <p>
              Payments stay where they land. When you later select that sector and move a worker, you collect them — but never on the same turn you
              paid them. Turning a ring also moves its actions under different Gate columns, so a wheel turn can bring the action you want into
              reach. Every Gate wheel notch also adds 1 resource to the Lost Outpost basin (section 6) <Rd n="RD-72" />.
            </p>
            <RotationDemo />
          </Section>

          <Section
            id="board"
            title="6. The time machine & its actions"
            summary="Three rings — Past (resources, Artifacts, Masteries), Present (Technologies, Facilities, Agendas, recruits) and Future (Projects) — turning under four fixed Gate columns."
          >
            <div className="grid items-center gap-4 md:grid-cols-[minmax(0,320px)_1fr]">
              <div className="aspect-square w-full max-w-[320px]">
                <MainBoard game={demoBoard} ui={READ_ONLY} />
              </div>
              <div>
                <p>
                  Three rings rotate in 90° steps under four fixed Gates (α β γ δ) <Rd n="RD-69" />. Origin ⊙ and the shared Future Portal sit in
                  the centre.
                </p>
                <ul>
                  <li>
                    <b>Past</b> — 5 actions: dig up Artifacts (Excavation), gain Masteries (Anomaly), Materials (Material Recovery), Knowledge
                    (Ancient Archives), and the <b>Lost Outpost</b>, whose basin fills by 1 resource with every Gate wheel turn and is taken whole
                    by the worker who lands there <Rd n="RD-72 / RD-83" />.
                  </li>
                  <li>
                    <b>Present</b> — 4 actions: research a Technology (Research Institute), build a Facility (Construction Complex), Research
                    Grants, and the Scientific Council (draw Agendas <i>or</i> recruit a worker) <Rd n="RD-70 / RD-80" />.
                  </li>
                  <li>
                    <b>Future</b> — 3 Project actions: Quantum, Temporal, and one half-ring sector with three spots — Explorer (Biological),
                    Architect (Structural) and Engineer (Mechanical); the worker placed decides which Project type is drawn. Each Project action also has one
                    neutral spot (1 TF, draws nothing, the worker returns at once) <Rd n="RD-68 / RD-97 / RD-98" />.
                  </li>
                </ul>
              </div>
            </div>
            <h3>How to read a spot</h3>
            <ul>
              <li>
                <b>Worker icon on the spot</b>: bold ring = <b>preferred</b> profession (best reward), thin ring = <b>secondary</b>, dashed “any
                worker” = <b>neutral</b>.
              </li>
              <li>
                <b>The numbers in brackets</b> are the action's strength on each kind of spot: <b>preferred / secondary / neutral</b>. An arrow
                means “draw, then keep”: <i>EXCAVATION : ARTIFACT (3/2/1→1)</i> = draw 3 Artifacts on the preferred spot, 2 on the secondary, 1 on a
                neutral spot, and keep 1. A <b>0</b> means that spot does not do the action — <i>PROJECT (3/0→1)</i>: the preferred spot draws 3
                Projects, the neutral return spot draws none. Numbers without an arrow, like <i>GAIN 4/3/2/1</i>, are amounts per spot in order.
              </li>
              <li>
                <b>Rest the pointer on any spot</b> to see exactly what it does: the action, who may stand there, and its extras.
              </li>
              <li>
                <b>Green ▲</b> marks what you <b>gain</b>, <b>red ▼</b> what you <b>pay</b>. Red badges (+1 / +2) are Fractures for crowded neutral
                spots.
              </li>
              <li>
                Many spots add a <b>bonus</b> when you take them (a resource, a random Artifact or Mastery, removed Fractures…). A counter of 0 means
                the action is forfeit on that spot.
              </li>
              <li>
                The light purple Future spots are <b>quick Origin</b> spots ⊙: no action, 1 Fracture, and the worker comes home at once.
              </li>
              <li>
                <b>Material Recovery</b> and <b>Ancient Archives</b> each keep a small basin: every use adds 1 Materials / 1 Knowledge to it, and
                the last, greyish <b>hand spot</b> takes the whole basin <Rd n="RD-73" />.
              </li>
            </ul>
            <ActionTable />
          </Section>

          <Section
            id="science"
            title="7. Building your science"
            summary="To get a card you must OWN at least one card of each type it requires. Nothing is used up; the card's price is paid in resources."
          >
            <DependencyDiagram />
            <p>
              Every Technology names the Artifact types it needs, every Facility the Technology types, every Project the Facility types. Owning one
              card of each listed type is enough — and it stays yours, so one Artifact can unlock many Technologies.
            </p>
            <table>
              <thead>
                <tr>
                  <th>Card</th>
                  <th>Where you get it</th>
                  <th>Requires</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Artifact</td>
                  <td>Excavation (Past) — draw, keep 1; some spots give a random one</td>
                  <td>nothing</td>
                </tr>
                <tr>
                  <td>Technology</td>
                  <td>Research Institute (Present)</td>
                  <td>its Artifact types + its cost</td>
                </tr>
                <tr>
                  <td>Facility</td>
                  <td>Construction Complex (Present)</td>
                  <td>its Technology types + its cost</td>
                </tr>
                <tr>
                  <td>Project</td>
                  <td>a Future action of its type</td>
                  <td>its Facility types (no cost to start)</td>
                </tr>
              </tbody>
            </table>
            <p>
              Card prices <Rd n="RD-103" />: a Technology's research cost, a Facility's build and upgrade costs and each Project stage cost are
              <b> three times</b> the base resources (Fractures in a stage cost are not tripled). Card texts show the tripled prices.
            </p>
            <h3>At the Research Institute or Construction Complex, choose one</h3>
            <ul>
              <li>
                <b>Buy now</b> a market card, with your spot’s discount (2 / 1 / 0);
              </li>
              <li>
                <b>Play from your hand</b> at full cost;
              </li>
              <li>
                <b>Reserve</b> a market card into your hand, for free — handy when you cannot pay yet;
              </li>
              <li>
                or take a <b>License</b> / <b>Contract</b> token (section 8).
              </li>
            </ul>
            <p>
              <b>Your hand</b> holds at most <b>3</b> cards <Rd n="RD-103" /> and scores nothing. With a full hand you may still reserve a card by discarding a
              hand card to the bottom of its deck <Rd n="RD-93" />. <b>Free play</b> <Rd n="RD-79" />: any time on your turn you may
              play hand cards whose requirements you meet — Technologies and Facilities at full cost, Projects for free. Playable hand cards blink.
            </p>
            <p>
              <b>Card limits</b> <Rd n="RD-90" /> <Rd n="RD-99" /> <Rd n="RD-102" />: you hold at most <b>3 cards in hand</b> <Rd n="RD-103" />, <b>5 Agendas</b>, <b>5 Achievements</b> and <b>5 Temporal Masteries</b>,
              and own at most <b>one card of each type</b> of Artifact, Technology, Facility and Project (5 types each). The number of your workers
              does not limit your cards. Whenever a limit is reached you may discard or give up a card to take the new one — for a type you
              already own, the card of that type. It goes to the bottom of its deck; a card a worker stands on cannot be given up. Your
              laboratory shows each count and its limit (e.g. 2/5).
            </p>
            <p>
              <b>You always decide</b> <Rd n="RD-96" />: no card leaves your hand or your laboratory unless you choose it. Whenever taking a card
              would cost you one — a same-type swap, a card limit, a full hand, the Agenda limit, or a bonus Artifact or Mastery from a spot or
              tile — you are asked which card to give up, or you may <b>not take</b> the new card (a drawn card then goes to the bottom of its
              deck). A tile that costs a card or a worker lets you pick which hand card, Artifact or worker to discard.
            </p>
            <p>
              <b>Open markets.</b> The Technology, Facility and Wheel Enhancement markets and the public Achievements each show players + 1 cards.
              A taken card leaves a gap until the <b>start of the next round</b>, when everything refills. On your turn you may pay <b>1 Credit per
              card</b> in a market to replace them all (↻ above the market).
            </p>
            <Tip>
              Before you take a second card of a type you already own, ask whether it opens anything new. A card of a <i>new</i> type usually
              unlocks more.
            </Tip>
          </Section>

          <Section
            id="tokens"
            title="8. Tokens: Examination, License, Contract"
            summary="A token stands in once for a card type you are missing. Buy one for Credits (+1 Fracture), or trade a card in for them with Acquisition."
          >
            <table>
              <thead>
                <tr>
                  <th>Token</th>
                  <th>Stands in for</th>
                  <th>Used when you…</th>
                  <th>Bought at</th>
                  <th>Price by spot</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>○ Examination</td>
                  <td>one Artifact type</td>
                  <td>research a Technology</td>
                  <td>Ancient Archives, spots 1–4 (instead of the Knowledge)</td>
                  <td>1 / 2 / 3 / 4 Credits + 1 TF</td>
                </tr>
                <tr>
                  <td>⬡ License</td>
                  <td>one Technology type</td>
                  <td>build a Facility</td>
                  <td>Research Institute (instead of a card)</td>
                  <td>2 / 3 / 4 / 5 Credits + 1 TF</td>
                </tr>
                <tr>
                  <td>□ Contract</td>
                  <td>one Facility type</td>
                  <td>start a Project</td>
                  <td>Construction Complex (instead of a card)</td>
                  <td>3 / 4 / 5 / 6 Credits + 1 TF</td>
                </tr>
              </tbody>
            </table>
            <ul>
              <li>
                You choose the type. A token stays in your supply until it is <b>spent</b>; owned card types are always used first{' '}
                <Rd n="RD-81 / RD-85" />.
              </li>
              <li>
                <b>One per type:</b> you cannot take a token of a type you already hold as a token, or have a card of in play (Artifact,
                Technology or Facility) <Rd n="RD-86" /> <Rd n="RD-106" />.
              </li>
              <li>
                <b>Discarded when you own the type:</b> as soon as you gain an Artifact, Technology or Facility of a type you hold a token for,
                that token is discarded <Rd n="RD-103" />.
              </li>
              <li>Tokens are not cards: they score nothing and count for no Agenda or Achievement.</li>
              <li>Facility types only matter to <b>start</b> a Project; once started it develops without them.</li>
            </ul>
            <h3>Acquisition — trade a card for tokens</h3>
            <p>
              On spots 1–4 of <b>Material Recovery</b>, instead of the Materials, you may give up a Technology, Facility or Project{' '}
              <b>from your hand</b> <Rd n="RD-89" />. You get an Examination / License / Contract for <b>every type that
              card requires</b>, except types you already hold as a token or have a card of in play, plus <b>3 / 2 / 1 / 0 Credits</b> by spot. You can always give the card
              up, even if it gives no token. The card goes to the bottom of its deck <Rd n="RD-86" /> <Rd n="RD-104" /> <Rd n="RD-106" />.
            </p>
            <Example>
              <p>
                On the second spot you give up the Project <b>Era Convergence</b> (needs Production, Research and Institutional) while owning{' '}
                <b>Town Registry</b> (an Institutional Facility). You take a Production Contract and a Research Contract, and 2 Credits.
              </p>
            </Example>
          </Section>

          <Section
            id="projects"
            title="9. Developing Projects"
            summary="Start a Project in the Future, then bring Scientists home onto it three times — paying each stage — to complete it."
          >
            <div className="flex flex-wrap items-center gap-2">
              {['Initiated', 'Researched', 'Implemented', 'Completed'].map((s, i) => (
                <span key={s} className="flex items-center gap-2">
                  <span className={`rounded-lg border px-3 py-2 text-xs ${i === 3 ? 'border-amber-300/60 bg-amber-900/30 text-amber-100' : 'border-violet-300/40 bg-violet-950/40'}`}>
                    {i + 1}. {s}
                  </span>
                  {i < 3 && <ArrowRight size={14} className="text-slate-500" />}
                </span>
              ))}
            </div>
            <ol>
              <li>
                <b>Start</b> (Initiated): at a Future action, take a drawn Project — or one from your hand — whose Facility types you own (or cover
                with Contracts). Or reserve it into your hand.
              </li>
              <li>
                <b>Develop</b>: a <b>Scientist</b> returning from the Future (Gate wheel on ⊙, Profession wheel on Scientist) may go onto the
                Project’s card spot instead of its return track; pay that stage’s cost and the Project moves up one stage.
              </li>
              <li>
                After the third development it is <b>Completed</b>: it scores its LP and advances Temporal Restoration.
              </li>
            </ol>
            <Tip>
              Plan the return: get a Scientist into the Future, keep the resources for the next stage, then turn your wheels to ⊙ and Scientist on
              the same turn.
            </Tip>
          </Section>

          <Section
            id="lab"
            title="10. Coming home: Lab returns"
            summary="A returning worker either takes its return-track reward or works on one of your cards."
          >
            <table>
              <thead>
                <tr>
                  <th>Profession</th>
                  <th>Return track (spot n)</th>
                  <th>…or card spot</th>
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ['explorer', 'materials', 'enhancement', 'install a Wheel Enhancement from the market (Explorer spot between your wheels)'],
                    ['engineer', 'energy', 'technology', 'activate a Technology'],
                    ['scientist', 'knowledge', 'project', 'develop a Project one stage'],
                    ['architect', 'credits', 'facility', 'operate or upgrade a Facility'],
                    ['chronomancer', 'tf', 'mastery', 'recharge a Temporal Mastery'],
                  ] as const
                ).map(([p, r, c, text]) => {
                  const Icon = PROFESSION_ICON[p];
                  const Cat = CATEGORY_ICON[c];
                  return (
                    <tr key={p}>
                      <td>
                        <span className="inline-flex items-center gap-1">
                          <Icon size={14} color={PROFESSION_COLOR[p]} /> {PROFESSION_LABEL[p]}
                        </span>
                      </td>
                      <td>
                        <span className="inline-flex items-center gap-1">
                          {r === 'tf' ? '−n' : '+n'} <ResourceIcon kind={r} size={12} />
                        </span>
                      </td>
                      <td>
                        <span className="inline-flex items-center gap-1">
                          <Cat size={13} color={CATEGORY_COLOR[c]} /> {text}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p>
              Workers come home to the <b>lowest free spot</b> of their track, so the more workers of a profession are home, the bigger the next
              reward. A worker stays where it returned until it is sent out again. A card spot is only offered if you can pay its cost.
            </p>
          </Section>

          <Section id="advanced" title="11. Masteries, goals, Enhancements" summary="Extra powers and goals that reward specialising.">
            <ul>
              <li>
                <b>Temporal Masteries</b> (from the Temporal Anomaly in the Past): Permanent ∞ and Triggered 🔔 abilities work automatically and
                spend one charge; Instant ▶ ones you use on your turn. A returning Chronomancer recharges them ↻. A Mastery holds at most{' '}
                <b>3 charges</b>, Technology bonus included <Rd n="RD-107" />.
              </li>
              <li>
                <b>Three kinds of ability</b> <Rd n="RD-100" /> <Rd n="RD-101" />: <b>Technologies</b> improve your own board — every one is
                different, six each for your wheels, your exchanges, your return track, the spots on your cards, and your card capacity (hand,
                Agendas, Mastery charges, or one more card seen when drawing). <b>Facilities</b> (Level II) improve the actions on the main board — extra gains and
                cheaper building. <b>Masteries</b> work on time — the Future rings, Fractures, workers coming home and your other Masteries.
              </li>
              <li>
                <b>Legacy Points from cards</b> <Rd n="RD-100" />: an Engineer activating a Technology gains 1 / 2 / 3 LP (for 1 / 2 / 3 required
                Artifact types); an Architect operating a Facility gains 1 / 2 / 3 LP at Level I and 3 / 4 / 5 LP at Level II, and 1 / 2 / 3 LP
                for upgrading it (for 1 / 2 / 3 required Technology types). A Project's development stages only cost resources and each gains its
                LP — 1 / 2 / 4, 2 / 3 / 5 or 3 / 4 / 7 — and completing it adds its Temporal Restoration. Some stages also cost TF: you discard
                that many Fractures from your supply, if you have them <Rd n="RD-101" />. Only Projects change Temporal Restoration.
              </li>
              <li>
                <b>Scientific Achievements</b> — public goals on open cards (players + 1). At the end of your turn you claim every one you meet; its
                place refills at the start of the next round. A scored Achievement goes into your area under your Agendas; you may score at most
                5 <Rd n="RD-94" />.
              </li>
              <li>
                <b>Research Agendas</b> — private goals scored at the end. You start with one; the Scientific Council offers more (hold at most
                5: to take another, choose one to return <Rd n="RD-94" />). Agendas that score per item have no maximum <Rd n="RD-100" />.
              </li>
              <li>
                <b>Wheel Enhancements</b> — tiles for your wheels. A returning Explorer on the Explorer spot installs one over a sector that shows one
                of its symbols, paying its cost. When that sector is selected you may use any of its symbols (Level II: two, Level III: three), and a
                Level I tile also gives a reward after your move. There are 15 Gate tiles (symbols α β γ δ ⊙) and 15 Profession tiles; a tile
                showing ⊙ also works as Origin, so workers may return through it <Rd n="RD-91" />.
              </li>
            </ul>
          </Section>

          <Section
            id="fractures"
            title="12. Temporal Fractures"
            summary="Fractures (TF) are damage to time: each one in your supply costs 1 LP at the end. Take them only when the gain is worth it."
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg bg-red-950/30 p-3">
                <p className="mb-1 flex items-center gap-1 font-semibold text-red-200">
                  <ResourceIcon kind="tf" size={14} /> You gain Fractures from
                </p>
                <ul>
                  <li>crowded neutral spots (+1 / +2, red badge) and quick Origin spots</li>
                  <li>tokens (+1 each) and passing (+1)</li>
                  <li>collecting a sector or the Portal that holds Fractures</li>
                  <li>powerful Artifacts, Technologies, Facilities, Masteries and Projects</li>
                </ul>
              </div>
              <div className="rounded-lg bg-emerald-950/30 p-3">
                <p className="mb-1 font-semibold text-emerald-200">You shed Fractures with</p>
                <ul>
                  <li>Chronomancers returning to their track (−1…−5)</li>
                  <li>the Temporal Anomaly’s bonus spots</li>
                  <li>Medicine Technologies, some Facilities and many Masteries</li>
                  <li>shield, cleansing and guard Enhancements</li>
                </ul>
              </div>
            </div>
            <p>
              Passing also puts 1 Fracture on your selected Gate sector, the selected Profession sector and the Future Portal — whoever collects them
              later takes them. A Recalibrate puts 1 on the selected sector of the wheel it used.
            </p>
          </Section>

          <Section
            id="end"
            title="13. End of the game & scoring"
            summary="When Temporal Restoration reaches 5 per player (10 / 15 / 20, RD-100), or a player has completed 5 Projects (RD-105), finish the round so everyone has had the same number of turns; then count LP."
          >
            <p>
              Each completed Project advances Temporal Restoration <RestorationIcon size={14} className="inline-block align-[-2px]" /> by its <RestorationIcon size={14} className="inline-block align-[-2px]" /> value. The <b>final round</b> begins when <RestorationIcon size={14} className="inline-block align-[-2px]" /> reaches
              the target, or when a player has <b>completed 5 Projects</b> <Rd n="RD-105" />: play continues until the last player has had a turn.
              An optional round limit (setup) can also end the game.
            </p>
            <p>
              <b>Final LP</b> = completed Projects + Achievements + revealed Agendas + LP on other cards − 1 per Fracture. <b>Ties:</b> fewer
              Fractures, then more completed Projects.
            </p>
          </Section>

          <Section id="tips" title="14. Tips for your first game">
            <ul>
              <li>
                <b>Work backwards from a Project.</b> Look at the Projects you can get, note the Facility types they need, then the Technology and
                Artifact types behind those. That is your shopping list.
              </li>
              <li>
                <b>Preview before you pay.</b> Click a wheel arrow and the board shows the new options at once; Reset if you do not like them. Often a single notch brings a better worker or column into play.
              </li>
              <li>
                <b>Use the free exchanges.</b> One Credit short? Trade 2 Materials or 2 Knowledge for it — at any time on your turn.
              </li>
              <li>
                <b>Keep Scientists flowing to the Future.</b> Projects only grow when a Scientist comes home onto them.
              </li>
              <li>
                <b>Mind the Fractures.</b> Every one is −1 LP. A Chronomancer return cleans up several at once.
              </li>
              <li>
                <b>Reserve when you cannot pay.</b> Reserving is free and keeps a key card for a later free play.
              </li>
            </ul>
          </Section>

          <Section id="glossary" title="15. Glossary">
            <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[170px_1fr]">
              {(
                [
                  ['LP', 'Legacy Points — the score.'],
                  ['Temporal Restoration', 'The shared track (clock icon) that ends the game.'],
                  ['TF', 'Temporal Fracture — each costs 1 LP at the end.'],
                  ['Gate (α β γ δ)', 'One of four fixed columns of the board; your Gate wheel selects one.'],
                  ['Origin ⊙', 'The portal in the centre; with ⊙ selected, workers come home from the Future.'],
                  ['Notch', 'One step of a wheel; each costs 1 resource.'],
                  ['Sector', 'One segment of a wheel; payments wait on sectors until collected.'],
                  ['Preferred / secondary / neutral', 'Who may use a spot and how strong it is (bold ring / thin ring / any worker).'],
                  ['Return track', 'The row of spots in your Lab where a profession’s workers wait.'],
                  ['Recalibrate ↺', 'Bring a board worker straight home instead of moving.'],
                  ['Hand', 'Up to 3 reserved cards, played later at full cost.'],
                  ['Token', 'Examination / License / Contract: stands in once for a missing type.'],
                  ['Basin', 'A pool of resources on a Past action that grows until someone takes it.'],
                ] as const
              ).map(([term, text]) => (
                <div key={term} className="contents">
                  <dt className="font-semibold text-slate-200">{term}</dt>
                  <dd className="text-slate-300">{text}</dd>
                </div>
              ))}
            </dl>
          </Section>
        </article>
      </div>
    </div>
  );
}

/** Interactive example: the real Gate / Profession wheel and the engine's own cost and deposit rules. */
function RotationDemo() {
  const base = useMemo(() => {
    const g = createGame({ seed: 'rules-demo', players: [{ name: 'You', color: '#d9a441' }, { name: 'Rival', color: '#4fb3d9' }] });
    g.players[0]!.inventory = { materials: 9, knowledge: 9, credits: 9, energy: 9, tf: 0 };
    return g;
  }, []);
  const [mech, setMech] = useState<'gate' | 'profession'>('gate');
  const [preview, setPreview] = useState<{ dir: Direction; n: number } | null>(null);
  const check = preview ? validateRotation(base, mech, preview.dir, preview.n) : null;
  const shown = check?.ok ? check.after : base;
  const player = shown.players[0]!;

  const nudge = (dir: Direction) =>
    setPreview((p) => {
      const max = base.config.maxNotches[mech];
      if (!p) return { dir, n: 1 };
      if (p.dir === dir) return { dir, n: Math.min(max, p.n + 1) };
      return p.n > 1 ? { dir: p.dir, n: p.n - 1 } : null;
    });
  const arrow = (dir: Direction) => ({
    costKind: (mech === 'gate' ? (dir === 'cw' ? 'materials' : 'knowledge') : dir === 'ccw' ? 'credits' : 'knowledge') as 'materials' | 'knowledge' | 'credits',
    natural: NATURAL_DIRECTION[mech] === dir,
    firstFree: NATURAL_DIRECTION[mech] === dir,
    pending: preview?.dir === dir ? preview.n : 0,
    disabled: false,
    onClick: () => nudge(dir),
    label: `${mech} ${dir}`,
  });

  return (
    <div className="mt-3 grid items-center gap-4 rounded-xl border border-white/10 bg-black/25 p-4 md:grid-cols-[260px_1fr]">
      <div className="aspect-[364/332] w-full max-w-[260px]">
        {mech === 'gate' ? (
          <Wheel
            id="demo-gw"
            title="Example Gate wheel"
            sectorCount={GATE_WHEEL_SIZE}
            rotation={player.gateWheel.rotation}
            selectedSector={selectedGateSector(player)}
            sectors={player.gateWheel.sectors}
            accent="#f1c75b"
            tileLabel={(i) => GATE_NAME[player.gateWheel.tiles[i]!]}
            arrows={{ cw: arrow('cw'), ccw: arrow('ccw') }}
            renderTile={(i) => (
              <text textAnchor="middle" dominantBaseline="central" fontSize={28} fontFamily="Cinzel, serif" fill="#f0d897">
                {GATE_GLYPH[player.gateWheel.tiles[i]!]}
              </text>
            )}
          />
        ) : (
          <Wheel
            id="demo-pw"
            title="Example Profession wheel"
            sectorCount={5}
            rotation={shown.board.professionRotation}
            selectedSector={selectedProfessionSector(shown)}
            sectors={player.professionWheel.sectors}
            accent="#a9d3ef"
            tileLabel={(i) => PROFESSION_LABEL[player.professionWheel.tiles[i]!]}
            arrows={{ cw: arrow('cw'), ccw: arrow('ccw') }}
            renderTile={(i) => {
              const prof = player.professionWheel.tiles[i]!;
              const Icon = PROFESSION_ICON[prof];
              return <Icon x={-13} y={-13} width={26} height={26} color={PROFESSION_COLOR[prof]} />;
            }}
          />
        )}
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-xs uppercase tracking-[0.25em] text-brass-200">Try it</p>
        <div className="flex gap-2">
          {(['gate', 'profession'] as const).map((m) => (
            <button
              key={m}
              className={`btn-sm ${mech === m ? 'btn-sm-on' : ''}`}
              onClick={() => {
                setMech(m);
                setPreview(null);
              }}
            >
              {m === 'gate' ? 'Gate wheel' : 'Profession wheel'}
            </button>
          ))}
          <button className="btn-icon" onClick={() => setPreview(null)} aria-label="Reset example" title="Reset">
            <Undo2 size={14} />
          </button>
        </div>
        <p>Click the arrows. Small numbers on the sectors (shown as +n) are this turn’s payments, waiting to be collected on a later turn.</p>
        {check?.plan && (
          <p className="font-mono text-xs">
            {preview!.n} notch{preview!.n > 1 ? 'es' : ''} {preview!.dir.toUpperCase()} → cost {formatPile(check.plan.cost)}
            {check.plan.deposits.length > 0 && `, deposited on ${check.plan.deposits.length} sector${check.plan.deposits.length > 1 ? 's' : ''}`}
          </p>
        )}
      </div>
    </div>
  );
}

function JourneyDiagram() {
  const steps: [string, string][] = [
    ['LAB', '#b08d3c'],
    ['PAST', '#a67c3d'],
    ['PRESENT', '#5f93b5'],
    ['FUTURE', '#8f72d6'],
    ['⊙ ORIGIN', '#e9cf8a'],
  ];
  return (
    <svg viewBox="0 0 720 120" className="w-full max-w-3xl" role="img" aria-label="Worker journey: Lab, Past, Present, Future, Origin, back to Lab">
      <defs>
        <marker id="jr-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill="#9aa3b5" />
        </marker>
      </defs>
      {steps.map(([label, color], i) => {
        const x = 20 + i * 140;
        return (
          <g key={label}>
            <rect x={x} y={20} width={110} height={44} rx={10} fill="#111626" stroke={color} strokeWidth={2} />
            <text x={x + 55} y={47} textAnchor="middle" fill={color} fontFamily="Cinzel, serif" fontSize={15} fontWeight={700}>
              {label}
            </text>
            {i < steps.length - 1 && <line x1={x + 112} y1={42} x2={x + 138} y2={42} stroke="#9aa3b5" strokeWidth={2} markerEnd="url(#jr-arrow)" />}
          </g>
        );
      })}
      <path d="M 635 66 C 635 112, 75 112, 75 68" fill="none" stroke="#9aa3b5" strokeWidth={2} strokeDasharray="5 5" markerEnd="url(#jr-arrow)" />
      <text x={355} y={110} textAnchor="middle" fill="#9aa3b5" fontSize={12}>
        return track or card spot
      </text>
    </svg>
  );
}

function DependencyDiagram() {
  const cols = [
    ['artifact', ARTIFACT_TYPES],
    ['technology', TECHNOLOGY_TYPES],
    ['facility', FACILITY_TYPES],
    ['project', PROJECT_TYPES],
  ] as const;
  return (
    <div className="flex flex-wrap items-stretch gap-2">
      {cols.map(([cat, types], i) => {
        const Cat = CATEGORY_ICON[cat];
        return (
          <div key={cat} className="flex items-center gap-2">
            <div className="rounded-lg border p-2" style={{ borderColor: `${CATEGORY_COLOR[cat]}88` }}>
              <p className="mb-1 flex items-center gap-1 text-xs font-semibold" style={{ color: CATEGORY_COLOR[cat] }}>
                <Cat size={13} /> {typeLabel(cat)}s
              </p>
              <ul className="!list-none !pl-0 text-[11px]">
                {(types as readonly string[]).map((t) => {
                  const Icon = TYPE_ICON[t]!;
                  return (
                    <li key={t} className="flex items-center gap-1">
                      <Icon size={11} /> {typeLabel(t)}
                    </li>
                  );
                })}
              </ul>
            </div>
            {i < cols.length - 1 && <ArrowRight size={16} className="text-slate-500" aria-hidden />}
          </div>
        );
      })}
      <p className="w-full text-[11px] text-slate-500">
        Every dependent category: 10 cards need one type, 10 need two, 10 need three.
      </p>
    </div>
  );
}

/** Actions and worker spots, generated from the board data (RD-52). */
function ActionTable() {
  const rows = SEGMENTS.flatMap((seg) => {
    if (seg.timeline !== 'future') return [{ id: seg.id, name: seg.name, actionId: seg.actionId, spaceIds: seg.spaceIds }];
    // One row per Future action (RD-68: one per Project type).
    const disciplines = [...new Set(seg.spaceIds.map((sid) => getSpace(sid).discipline!))];
    return disciplines.map((d, i) => ({
      id: disciplines.length > 1 ? `${seg.id}-${'AB'[i]}` : seg.id,
      name: `${d.charAt(0).toUpperCase()}${d.slice(1)} Project`,
      actionId: seg.actionId,
      spaceIds: seg.spaceIds.filter((sid) => getSpace(sid).discipline === d),
    }));
  });
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="text-slate-400">
          <tr>
            <th className="py-1 pr-2">ID</th>
            <th className="py-1 pr-2">Action</th>
            <th className="py-1 pr-2">Worker spots</th>
            <th className="py-1">Effect</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const sym = ACTION_SYMBOL[r.actionId];
            const Icon = sym.icon;
            return (
              <tr key={r.id} className="border-t border-white/5 align-middle">
                <td className="whitespace-nowrap py-1 pr-2 font-mono text-slate-400">{r.id}</td>
                <td className="py-1 pr-2">
                  <span className="inline-flex items-center gap-1.5">
                    <Icon size={14} color={sym.color} />
                    {r.name}
                  </span>
                </td>
                <td className="py-1 pr-2">
                  <span className="inline-flex flex-wrap items-center gap-1">
                    {r.spaceIds.map((sid) => {
                      const sp = getSpace(sid);
                      const prof = sp.preferred ?? sp.secondary;
                      const PIcon = prof ? PROFESSION_ICON[prof] : null;
                      return (
                        <span
                          key={sid}
                          title={prof ? `${PROFESSION_LABEL[prof]}${sp.preferred ? ' (preferred)' : ' (secondary)'}` : `Neutral${sp.tf ? ` (+${sp.tf} TF)` : ''}`}
                          className={`inline-flex h-5 items-center gap-0.5 rounded-full border px-1 border-slate-400 ${sp.preferred ? 'border-2' : sp.secondary ? '' : 'border-dashed'}`}
                        >
                          {PIcon ? <PIcon size={12} color={PROFESSION_COLOR[prof!]} /> : <span className="text-[10px] text-slate-400">N</span>}
                          {sp.tf > 0 && <span className="text-[10px] font-bold text-red-300">+{sp.tf}</span>}
                        </span>
                      );
                    })}
                  </span>
                </td>
                <td className="py-1 text-slate-300">{r.actionId === 'F' ? `Draw 3/1 ${r.name}s, keep 1` : ACTION_EFFECT[r.actionId]}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
