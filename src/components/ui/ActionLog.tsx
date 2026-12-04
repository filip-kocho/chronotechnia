import type { GameState } from '../../game/types/game';

const KIND_COLOR: Record<string, string> = {
  rotate: '#e9cf8a',
  move: '#a9d3ef',
  pass: '#9aa3b5',
  collect: '#6ff2e0',
  tf: '#ff8f84',
  action: '#c9e6b8',
  system: '#9aa3b5',
};

export function ActionLog({ game }: { game: GameState }) {
  const entries = [...game.log].reverse().slice(0, 60);
  return (
    <section className="panel flex min-h-0 flex-col p-3" aria-label="Action log">
      <h3 className="mb-2 text-xs uppercase tracking-[0.25em] text-brass-200">Action log</h3>
      <ol className="flex max-h-72 flex-col gap-0.5 overflow-y-auto pr-1 text-[11.5px] leading-snug" aria-live="polite">
        {entries.map((e, i) => (
          <li key={game.log.length - i} className="flex gap-2">
            <span className="w-7 shrink-0 text-right font-mono text-slate-500">{e.turn}</span>
            <span className="h-2 w-2 shrink-0 translate-y-1 rounded-full" style={{ background: game.players[e.player]?.color }} />
            <span style={{ color: KIND_COLOR[e.kind] }}>{e.text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
