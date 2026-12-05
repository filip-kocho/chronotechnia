import { useId, type ReactNode } from 'react';

/**
 * Designer request 2026-12-05: one fine-art figurine per action sector, drawn like a copper engraving — contour
 * lines, finer detail lines and cross-hatched shade. Every figure lives in a 100 × 100 box (centre 50,50, bottom
 * toward the board centre) and inks with `currentColor`, so the ring decides its colour.
 */

const OUT = 2.1; // contour
const DET = 1.1; // detail
const HAT = 0.65; // hatching

function O({ d, fill = 'none' }: { d: string; fill?: string }) {
  return <path d={d} fill={fill} stroke="currentColor" strokeWidth={OUT} strokeLinejoin="round" strokeLinecap="round" />;
}
function D({ d }: { d: string }) {
  return <path d={d} fill="none" stroke="currentColor" strokeWidth={DET} strokeLinejoin="round" strokeLinecap="round" />;
}

function E({ cx, cy, rx, ry, rot = 0, w = DET }: { cx: number; cy: number; rx: number; ry: number; rot?: number; w?: number }) {
  return <ellipse cx={cx} cy={cy} rx={rx} ry={ry} transform={`rotate(${rot} ${cx} ${cy})`} fill="none" stroke="currentColor" strokeWidth={w} />;
}

/** Engraver's shade: parallel lines (and optionally a second, crossing set) clipped to a shape. */
function H({ d, angle = 45, gap = 3.2, cross = false }: { d: string; angle?: number; gap?: number; cross?: boolean }) {
  const id = useId().replace(/:/g, '');
  const lines = (a: number) => {
    const out: ReactNode[] = [];
    for (let k = -80; k <= 80; k += gap)
      out.push(<line key={`${a}-${k}`} x1={-90} y1={k} x2={90} y2={k} transform={`translate(50 50) rotate(${a})`} />);
    return out;
  };
  return (
    <>
      <clipPath id={id}>
        <path d={d} />
      </clipPath>
      <g clipPath={`url(#${id})`} stroke="currentColor" strokeWidth={HAT} opacity={0.85}>
        {lines(angle)}
        {cross && lines(angle + 70)}
      </g>
    </>
  );
}

/** P1 Excavation — a pick and a spade crossed over a dig, an amphora half out of the earth. */
function Excavation() {
  const mound = 'M6 84 Q22 68 40 70 Q52 64 66 68 Q82 70 94 84 Z';
  return (
    <>
      <H d={mound} angle={-20} gap={2.6} />
      <O d={mound} />
      <D d="M18 80 Q24 76 30 78 M70 77 Q78 74 84 79 M42 80 Q48 77 54 80" />
      {/* amphora */}
      <O d="M45 70 C40 62 41 53 47 50 L47 45 L55 45 L55 50 C61 53 62 62 57 70" />
      <D d="M47 50 C42 50 41 46 44 44 M55 50 C60 50 61 46 58 44 M46 45 L56 45 M44 58 Q51 61 58 58 M44 63 Q51 66 58 63" />
      <H d="M51 51 C58 53 60 62 56 70 L51 70 Z" angle={80} gap={2.2} />
      {/* pick */}
      <O d="M18 66 L60 20 L63 23 L21 69 Z" />
      <O d="M44 12 Q62 10 80 30 L76 32 Q62 18 46 17 Z" />
      <D d="M58 19 L62 24" />
      {/* spade */}
      <O d="M82 64 L40 22 L43 19 L85 61 Z" />
      <O d="M33 22 L41 14 L45 18 L37 26 Z" />
      <O d="M80 60 L92 56 Q98 68 92 76 Q84 80 76 72 Z" />
      <H d="M80 60 L92 56 Q98 68 92 76 Q84 80 76 72 Z" angle={30} gap={2.4} />
    </>
  );
}

/** P2 Temporal Anomaly — an hourglass caught in a spiralling rift. */
function TemporalAnomaly() {
  return (
    <>
      {/* the rift: tilted rings of disturbed time around the glass */}
      <E cx={50} cy={50} rx={44} ry={16} rot={-24} />
      <E cx={50} cy={50} rx={38} ry={11} rot={-24} w={0.7} />
      <E cx={50} cy={50} rx={46} ry={22} rot={-24} w={0.5} />
      <O d="M34 14 L66 14 M34 86 L66 86" />
      <O d="M30 10 L70 10 L70 14 L30 14 Z M30 86 L70 86 L70 90 L30 90 Z" />
      <O d="M36 14 C36 34 48 42 48 50 C48 58 36 66 36 86 M64 14 C64 34 52 42 52 50 C52 58 64 66 64 86" />
      <D d="M33 14 L33 86 M67 14 L67 86" />
      {/* sand */}
      <H d="M40 28 C42 36 48 42 50 46 C52 42 58 36 60 28 Z" angle={0} gap={1.8} />
      <H d="M38 84 C40 74 46 70 50 68 C54 70 60 74 62 84 Z" angle={0} gap={1.8} cross />
      <D d="M50 48 L50 68" />
      {/* sparks of the rift */}
      <D d="M16 30 l4 2 M84 70 l-4 -2 M20 74 l3 -3 M80 26 l-3 3 M12 52 l5 0 M88 48 l-5 0" />
    </>
  );
}

/** P3 Material Recovery — a mine cart heaped with salvaged cogs and plates. */
function MaterialRecovery() {
  const body = 'M14 46 L86 46 L78 76 L22 76 Z';
  return (
    <>
      <H d={body} angle={60} gap={2.6} />
      <O d={body} />
      <D d="M18 54 L82 54 M30 46 L33 76 M50 46 L50 76 M70 46 L67 76" />
      {/* heap */}
      <O d="M22 46 C24 34 34 30 40 34 C44 24 58 24 62 32 C70 28 80 36 78 46" />
      {/* a cog in the heap */}
      <O d="M56 22 l3 0 l1 4 l3 1.5 l3 -2.5 l2 2 l-2.5 3 l1.5 3 l4 1 l0 3 l-4 1 l-1.5 3 l2.5 3 l-2 2 l-3 -2.5 l-3 1.5 l-1 4 l-3 0 l-1 -4 l-3 -1.5 l-3 2.5 l-2 -2 l2.5 -3 l-1.5 -3 l-4 -1 l0 -3 l4 -1 l1.5 -3 l-2.5 -3 l2 -2 l3 2.5 l3 -1.5 Z" />
      <O d="M57.5 30 m-4 0 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0" />
      <D d="M28 40 l8 -4 l4 6 M42 38 l6 2 M70 40 l-6 -3 l-3 5" />
      {/* wheels and rail */}
      <O d="M30 82 m-7 0 a7 7 0 1 0 14 0 a7 7 0 1 0 -14 0 M70 82 m-7 0 a7 7 0 1 0 14 0 a7 7 0 1 0 -14 0" />
      <D d="M30 82 m-2 0 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0 M70 82 m-2 0 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0" />
      <O d="M6 90 L94 90" />
      <D d="M12 90 l0 4 M28 90 l0 4 M44 90 l0 4 M60 90 l0 4 M76 90 l0 4 M90 90 l0 4" />
    </>
  );
}

/** P4 Ancient Archives — an unrolled scroll with a quill and an inkwell. */
function AncientArchives() {
  return (
    <>
      {/* the sheet between its two rollers */}
      <O d="M16 30 L74 30 L74 72 L16 72 Z" />
      <H d="M16 30 L74 30 L74 36 L16 36 Z M16 66 L74 66 L74 72 L16 72 Z" angle={0} gap={1.6} />
      {/* rollers with knobbed ends */}
      <O d="M12 20 L78 20 L78 30 L12 30 Z M12 72 L78 72 L78 82 L12 82 Z" />
      <H d="M12 26 L78 26 L78 30 L12 30 Z M12 78 L78 78 L78 82 L12 82 Z" angle={0} gap={1.3} />
      <O d="M12 25 m-4 0 a4 6 0 1 0 8 0 a4 6 0 1 0 -8 0 M78 25 m-4 0 a4 6 0 1 0 8 0 a4 6 0 1 0 -8 0 M12 77 m-4 0 a4 6 0 1 0 8 0 a4 6 0 1 0 -8 0 M78 77 m-4 0 a4 6 0 1 0 8 0 a4 6 0 1 0 -8 0" />
      {/* script and a drawn diagram */}
      <D d="M22 42 Q28 39 34 42 T46 42 T58 41 M22 49 Q27 46 32 49 T44 49 M22 56 Q30 53 38 56 T52 56 M22 63 Q27 60 32 63 T42 63" />
      <D d="M60 54 m-7 0 a7 7 0 1 0 14 0 a7 7 0 1 0 -14 0 M60 47 L60 61 M53 54 L67 54 M55 49 L65 59" />
      {/* inkwell and quill */}
      <O d="M80 78 L94 78 L92 90 L82 90 Z" />
      <H d="M80 78 L94 78 L92 90 L82 90 Z" angle={70} gap={1.8} cross />
      <O d="M88 80 C82 62 80 40 92 14 C96 34 94 58 88 80" />
      <D d="M88 80 C88 58 90 36 92 14 M88 62 l-4 -3 M89 52 l-5 -4 M90 42 l-5 -4 M91 32 l-4 -4 M89 60 l3 -4 M90 48 l3 -4" />
    </>
  );
}

/** P5 Lost Outpost — a ruined watchtower on a crag, its pennant still flying. */
function LostOutpost() {
  return (
    <>
      <O d="M4 92 L22 74 L32 78 L44 66 L58 70 L70 62 L84 74 L96 92 Z" />
      <H d="M4 92 L22 74 L32 78 L44 66 L58 70 L70 62 L84 74 L96 92 Z" angle={-35} gap={2.4} />
      {/* tower */}
      <O d="M36 68 L40 26 L62 26 L66 68" />
      <O d="M36 26 L66 26 L66 18 L62 18 L62 22 L56 22 L56 18 L50 18 L50 22 L44 22 L44 14 L40 18 L36 18 Z" />
      <D d="M39 36 L63 36 M38 46 L64 46 M37 56 L65 56 M45 26 L44 36 M55 36 L56 46 M47 46 L46 56 M57 56 L58 66" />
      <O d="M48 40 Q51 33 54 40 L54 50 L48 50 Z" />
      <H d="M48 40 Q51 33 54 40 L54 50 L48 50 Z" angle={90} gap={1.4} />
      <H d="M56 26 L62 26 L66 68 L58 68 Z" angle={60} gap={2.2} />
      {/* broken top and pennant */}
      <D d="M62 18 L66 14 L64 22" />
      <O d="M44 14 L44 2" />
      <O d="M44 3 Q54 4 60 8 Q52 10 44 10" />
    </>
  );
}

/** M1 Research Institute — a retort over a burner, bubbling into a flask. */
function ResearchInstitute() {
  return (
    <>
      {/* retort */}
      <O d="M30 58 m-16 0 a16 16 0 1 0 32 0 a16 16 0 1 0 -32 0" />
      <O d="M40 46 Q56 30 82 34 L82 38 Q58 36 44 50" />
      <H d="M16 62 Q30 70 44 62 A16 16 0 0 1 16 62 Z" angle={0} gap={1.8} />
      <D d="M22 52 Q24 48 28 47" />
      <D d="M26 64 m-1.5 0 a1.5 1.5 0 1 0 3 0 a1.5 1.5 0 1 0 -3 0 M33 66 m-1 0 a1 1 0 1 0 2 0 a1 1 0 1 0 -2 0" />
      {/* stand and burner */}
      <O d="M14 76 L46 76 M18 76 L14 92 M42 76 L46 92 M10 92 L50 92" />
      <O d="M26 92 L26 86 L34 86 L34 92" />
      <D d="M30 84 Q27 80 30 77 Q33 80 30 84" />
      {/* receiving flask */}
      <O d="M78 40 L78 54 L68 78 Q66 84 72 84 L88 84 Q94 84 92 78 L82 54 L82 40" />
      <H d="M71 72 L89 72 L92 79 Q92 84 88 84 L72 84 Q67 84 68 79 Z" angle={0} gap={1.6} cross />
      <D d="M76 40 L84 40 M80 66 m-1 0 a1 1 0 1 0 2 0 a1 1 0 1 0 -2 0 M84 60 m-1 0 a1 1 0 1 0 2 0 a1 1 0 1 0 -2 0" />
      {/* vapour */}
      <D d="M80 30 Q76 24 80 18 Q84 12 80 6 M86 28 Q83 22 86 17" />
    </>
  );
}

/** M2 Construction Complex — a steam crane hoisting a riveted girder. */
function ConstructionComplex() {
  return (
    <>
      {/* base and cab */}
      <O d="M10 90 L60 90 M14 90 L14 74 L44 74 L44 90" />
      <H d="M14 74 L44 74 L44 90 L14 90 Z" angle={45} gap={2.4} />
      <O d="M20 74 L20 64 L32 64 L32 74 M24 64 L24 54 L28 54 L28 64" />
      <D d="M25 52 Q22 46 26 42 Q30 38 27 32" />
      <O d="M20 90 m-4 0 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0 M38 90 m-4 0 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0" />
      {/* lattice jib */}
      <O d="M36 74 L80 12 M42 74 L84 16" />
      <D d="M37 72 L43 70 M40 68 L46 64 M44 62 L50 58 M48 56 L54 52 M52 50 L58 46 M56 44 L62 40 M60 38 L66 34 M64 32 L70 28 M68 26 L74 22 M72 20 L78 18" />
      <D d="M43 70 L40 68 M46 64 L44 62 M50 58 L48 56 M54 52 L52 50 M58 46 L56 44 M62 40 L60 38 M66 34 L64 32 M70 28 L68 26 M74 22 L72 20" />
      {/* cable, hook, girder */}
      <D d="M82 14 L82 54" />
      <O d="M82 54 q-3 4 0 6 q3 2 2 -2" />
      <O d="M62 62 L96 62 L96 70 L62 70 Z" />
      <H d="M62 62 L96 62 L96 70 L62 70 Z" angle={90} gap={2} />
      <D d="M66 66 m-1 0 a1 1 0 1 0 2 0 a1 1 0 1 0 -2 0 M92 66 m-1 0 a1 1 0 1 0 2 0 a1 1 0 1 0 -2 0 M82 60 L70 62 M82 60 L92 62" />
    </>
  );
}

/** M3 Research Grants — a balance with a purse of coins outweighing a quill. */
function ResearchGrants() {
  return (
    <>
      <O d="M50 16 L50 84 M36 88 L64 88 M42 84 L58 84" />
      <O d="M50 16 m-3 0 a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0" />
      {/* tilted beam */}
      <O d="M14 30 L86 22" />
      <D d="M14 30 L8 54 M14 30 L22 52 M86 22 L78 44 M86 22 L94 44" />
      {/* left pan with coins (heavier, lower) */}
      <O d="M4 54 Q15 62 26 52" />
      <O d="M8 52 a4 1.6 0 1 0 8 0 a4 1.6 0 1 0 -8 0 M10 49 a4 1.6 0 1 0 8 0 a4 1.6 0 1 0 -8 0 M12 46 a4 1.6 0 1 0 8 0 a4 1.6 0 1 0 -8 0" />
      {/* right pan with a quill */}
      <O d="M74 44 Q86 52 98 44" />
      <D d="M78 42 Q88 34 96 30 M84 40 l2 -4 M88 37 l2 -4" />
      {/* purse at the foot */}
      <O d="M24 88 C16 88 14 76 22 70 L20 66 L30 66 L28 70 C36 76 34 88 26 88 Z" />
      <H d="M24 88 C16 88 14 76 22 70 L28 70 C36 76 34 88 26 88 Z" angle={50} gap={2} cross />
      <O d="M74 88 m-6 0 a6 2.4 0 1 0 12 0 a6 2.4 0 1 0 -12 0 M74 84 m-6 0 a6 2.4 0 1 0 12 0 a6 2.4 0 1 0 -12 0 M74 80 m-6 0 a6 2.4 0 1 0 12 0 a6 2.4 0 1 0 -12 0" />
    </>
  );
}

/** M5 Scientific Council — an academy portico with a pediment and an astrolabe above. */
function ScientificCouncil() {
  return (
    <>
      <O d="M10 40 L50 18 L90 40 Z" />
      <H d="M10 40 L50 18 L90 40 Z" angle={0} gap={2} />
      <O d="M50 31 m-5 0 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0" />
      <O d="M8 40 L92 40 L92 46 L8 46 Z M8 84 L92 84 L92 90 L8 90 Z M4 90 L96 90 L96 94 L4 94 Z" />
      {[18, 34, 50, 66, 82].map((x) => (
        <g key={x}>
          <O d={`M${x - 4} 46 L${x - 4} 84 M${x + 4} 46 L${x + 4} 84`} />
          <D d={`M${x - 5} 49 L${x + 5} 49 M${x - 5} 81 L${x + 5} 81 M${x - 1.5} 52 L${x - 1.5} 79 M${x + 1.5} 52 L${x + 1.5} 79`} />
        </g>
      ))}
      <H d="M22 46 L30 46 L30 84 L22 84 Z M54 46 L62 46 L62 84 L54 84 Z" angle={90} gap={1.6} />
      {/* armillary on the apex */}
      <O d="M50 12 m-6 0 a6 6 0 1 0 12 0 a6 6 0 1 0 -12 0" />
      <D d="M44 12 L56 12 M50 6 L50 18 M45 9 Q50 15 55 9" />
    </>
  );
}

/** F1 Biological / Structural / Mechanical — a clockwork beetle: living form, built frame, turning gears. */
function ClockworkBeetle() {
  return (
    <>
      {/* legs */}
      <D d="M34 44 L18 36 L10 40 M32 56 L14 56 L8 62 M34 68 L20 78 L16 88 M66 44 L82 36 L90 40 M68 56 L86 56 L92 62 M66 68 L80 78 L84 88" />
      {/* antennae */}
      <D d="M44 18 Q36 8 26 8 M56 18 Q64 8 74 8" />
      {/* head and thorax */}
      <O d="M40 26 Q50 12 60 26 Q50 30 40 26 Z" />
      <O d="M32 36 Q50 22 68 36 Q50 42 32 36 Z" />
      <H d="M32 36 Q50 22 68 36 Q50 42 32 36 Z" angle={0} gap={1.8} />
      {/* wing cases */}
      <O d="M50 38 C30 38 26 60 30 74 C34 88 50 92 50 92 C50 92 66 88 70 74 C74 60 70 38 50 38 Z" />
      <O d="M50 38 L50 92" />
      <H d="M50 38 C30 38 26 60 30 74 C34 88 50 92 50 92 Z" angle={60} gap={2.4} />
      {/* rivets (structure) and an exposed gear (mechanism) */}
      <D d="M36 50 m-1 0 a1 1 0 1 0 2 0 a1 1 0 1 0 -2 0 M34 64 m-1 0 a1 1 0 1 0 2 0 a1 1 0 1 0 -2 0 M38 78 m-1 0 a1 1 0 1 0 2 0 a1 1 0 1 0 -2 0" />
      <O d="M60 62 m-9 0 a9 9 0 1 0 18 0 a9 9 0 1 0 -18 0" />
      <D d="M60 62 m-3 0 a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0 M60 51 L60 55 M60 69 L60 73 M49 62 L53 62 M67 62 L71 62 M52 54 L55 57 M65 67 L68 70 M68 54 L65 57 M55 67 L52 70" />
    </>
  );
}

/** F2 Quantum Project — a coil throwing lightning around an atom. */
function QuantumCoil() {
  return (
    <>
      {/* atom */}
      <O d="M50 22 m-3 0 a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0" fill="currentColor" />
      <E cx={50} cy={22} rx={20} ry={7} />
      <E cx={50} cy={22} rx={20} ry={7} rot={60} />
      <E cx={50} cy={22} rx={20} ry={7} rot={-60} />
      {/* coil */}
      <O d="M42 44 L58 44 L58 84 L42 84 Z" />
      <D d="M42 48 L58 50 M42 52 L58 54 M42 56 L58 58 M42 60 L58 62 M42 64 L58 66 M42 68 L58 70 M42 72 L58 74 M42 76 L58 78 M42 80 L58 82" />
      <O d="M34 84 L66 84 L70 94 L30 94 Z" />
      <H d="M34 84 L66 84 L70 94 L30 94 Z" angle={0} gap={1.6} cross />
      <O d="M50 40 m-8 0 a8 4 0 1 0 16 0 a8 4 0 1 0 -16 0" />
      {/* lightning */}
      <O d="M40 38 L28 44 L34 46 L18 58" />
      <O d="M60 38 L74 42 L68 46 L84 56" />
      <D d="M24 36 l-6 -2 M78 34 l6 -2 M14 62 l-4 4 M88 60 l4 4" />
    </>
  );
}

/** F3 Temporal Project — an open pocket watch on its chain, its gears showing. */
function PocketWatch() {
  return (
    <>
      <O d="M50 56 m-32 0 a32 32 0 1 0 64 0 a32 32 0 1 0 -64 0" />
      <O d="M50 56 m-27 0 a27 27 0 1 0 54 0 a27 27 0 1 0 -54 0" />
      <H d="M50 56 m-32 0 a32 32 0 1 0 64 0 a32 32 0 1 0 -64 0 Z M50 56 m-27 0 a27 27 0 1 1 54 0 a27 27 0 1 1 -54 0 Z" angle={30} gap={1.8} />
      {/* crown, bow and chain */}
      <O d="M46 24 L54 24 L54 18 L46 18 Z" />
      <O d="M44 18 Q50 6 56 18" />
      <D d="M50 8 Q62 2 70 8 q4 4 8 2 q4 -2 8 2 q4 4 8 2" />
      {/* hour marks */}
      <D d="M50 31 L50 35 M50 77 L50 81 M25 56 L29 56 M71 56 L75 56 M37.5 34.3 L39.5 37.8 M62.5 34.3 L60.5 37.8 M37.5 77.7 L39.5 74.2 M62.5 77.7 L60.5 74.2 M28.3 43.5 L31.8 45.5 M71.7 43.5 L68.2 45.5 M28.3 68.5 L31.8 66.5 M71.7 68.5 L68.2 66.5" />
      {/* hands */}
      <O d="M50 56 L50 38 M50 56 L62 62" />
      {/* exposed gear at the bottom */}
      <D d="M50 66 m-7 0 a7 7 0 1 0 14 0 a7 7 0 1 0 -14 0 M50 66 m-2 0 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0 M50 57 L50 59 M50 73 L50 75 M41 66 L43 66 M57 66 L59 66" />
      <O d="M50 56 m-2 0 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0" fill="currentColor" />
    </>
  );
}

/** One figurine per action sector (the Future's mixed sector shares one). */
export const SECTOR_FIGURE: Record<string, () => ReactNode> = {
  P1: Excavation,
  P2: TemporalAnomaly,
  P3: MaterialRecovery,
  P4: AncientArchives,
  P5: LostOutpost,
  M1: ResearchInstitute,
  M2: ConstructionComplex,
  M3: ResearchGrants,
  M5: ScientificCouncil,
  F1: ClockworkBeetle,
  F2: QuantumCoil,
  F3: PocketWatch,
};
