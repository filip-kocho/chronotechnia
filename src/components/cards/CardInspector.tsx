import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { useGameStore } from '../../game/state/gameStore';
import { CardView } from './CardView';

/** Modal detail view of one card, opened from any card. Escape or backdrop click closes it. */
export function CardInspector() {
  const { inspectCardId, setInspect, game } = useGameStore();
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!inspectCardId) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setInspect(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inspectCardId, setInspect]);
  if (!inspectCardId) return null;

  // Show the viewer's ownership state for this card, if any player owns it.
  // (Research Agendas are private, so their owner is never shown.)
  let level: 1 | 2 | undefined;
  let stage: 1 | 2 | 3 | 4 | undefined;
  let charges: number | undefined;
  let owner: string | undefined;
  for (const p of game?.players ?? []) {
    const f = p.assets.facilities.find((x) => x.id === inspectCardId);
    const pr = p.assets.projects.find((x) => x.id === inspectCardId);
    const m = p.assets.masteries.find((x) => x.id === inspectCardId);
    const onWheel = [...p.gateWheel.enhancements, ...p.professionWheel.enhancements].includes(inspectCardId);
    const owned = f || pr || m || onWheel || p.assets.artifacts.includes(inspectCardId) || p.assets.technologies.includes(inspectCardId);
    if (owned) owner = p.name;
    if (f) level = f.level;
    if (pr) stage = pr.stage;
    if (m) charges = m.charges;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setInspect(null)} role="dialog" aria-modal="true" aria-label="Card details">
      <div className="relative scale-125 sm:scale-150" onClick={(e) => e.stopPropagation()}>
        <CardView cardId={inspectCardId} level={level} stage={stage} charges={charges} />
        {owner && <p className="mt-1 text-center text-[10px] text-slate-300">Owned by {owner}</p>}
        <button ref={closeRef} className="btn-icon absolute -right-3 -top-3 bg-slate-900" onClick={() => setInspect(null)} aria-label="Close">
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
