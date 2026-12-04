import { BookOpen, Bug, EyeOff, FlaskConical, Library, Play, RotateCcw } from 'lucide-react';
import { useGameStore } from '../../game/state/gameStore';

export function MenuScreen() {
  const { setScreen, openCatalog, loadSaved, hasSave, game, toggleDebug, debug, error, privacy, togglePrivacy } = useGameStore();
  const canContinue = !!game || hasSave();
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-10 px-4">
      <div className="text-center">
        <div className="menu-sigil mx-auto mb-6" aria-hidden />
        <h1 className="font-display text-5xl tracking-[0.35em] text-brass-100 sm:text-6xl">CHRONOTECHNIA</h1>
        <p className="mt-3 italic text-slate-400">History is not written. It is forged.</p>
      </div>
      <nav className="flex w-full max-w-xs flex-col gap-2" aria-label="Main menu">
        <button className="btn-primary" onClick={() => setScreen('setup')}>
          <Play size={16} /> New game
        </button>
        <button className="btn-secondary" disabled={!canContinue} onClick={() => (game ? setScreen('game') : loadSaved())}>
          <RotateCcw size={16} /> Continue game
        </button>
        <button className="btn-secondary" onClick={() => useGameStore.getState().openRules('menu')}>
          <BookOpen size={16} /> Rules
        </button>
        <button className="btn-secondary" onClick={() => openCatalog('menu')}>
          <Library size={16} /> Card catalog
        </button>
        <button className="btn-secondary" onClick={() => setScreen('lab')}>
          <FlaskConical size={16} /> Simulation lab
        </button>
        <div className="mt-2 flex flex-col gap-2 border-t border-white/10 pt-3" role="group" aria-label="Settings">
          <button className={`btn-secondary ${privacy ? 'ring-1 ring-brass-200' : ''}`} onClick={togglePrivacy} aria-pressed={privacy}>
            <EyeOff size={16} /> Privacy screen between turns: {privacy ? 'on' : 'off'}
          </button>
          <button className={`btn-secondary ${debug ? 'ring-1 ring-violet-400' : ''}`} onClick={toggleDebug} aria-pressed={debug}>
            <Bug size={16} /> Debug tools: {debug ? 'on' : 'off'}
          </button>
        </div>
      </nav>
      {error && <p className="text-sm text-red-300">{error}</p>}
      <p className="text-[11px] text-slate-600">Phase 6 · polish &amp; balancing</p>
    </main>
  );
}
