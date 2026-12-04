import { BookOpen, Bug, EyeOff, FlaskConical, Library, Play, RotateCcw } from 'lucide-react';
import { useGameStore } from '../../game/state/gameStore';
import { Astrolabe } from '../ui/Astrolabe';

export function MenuScreen() {
  const { setScreen, openCatalog, loadSaved, hasSave, game, toggleDebug, debug, error, privacy, togglePrivacy } = useGameStore();
  const canContinue = !!game || hasSave();
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 px-4 py-10">
      <div className="menu-rise flex flex-col items-center text-center">
        <Astrolabe size={230} />
        <h1 className="gilded mt-6 font-display text-5xl font-bold tracking-[0.35em] sm:text-6xl">CHRONOTECHNIA</h1>
        <div className="ornament mt-4 w-full max-w-md">✦</div>
        <p className="mt-3 font-display text-sm italic tracking-[0.2em] text-brass-100/80">History is not written. It is forged.</p>
      </div>
      <nav className="panel menu-rise menu-rise-2 flex w-full max-w-sm flex-col gap-2 p-6" aria-label="Main menu">
        <button className="btn-primary py-2.5" onClick={() => setScreen('setup')}>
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
        <div className="ornament my-1 text-[9px]">◆</div>
        <div className="flex flex-col gap-2" role="group" aria-label="Settings">
          <button className={`btn-secondary ${privacy ? 'ring-1 ring-brass-200' : ''}`} onClick={togglePrivacy} aria-pressed={privacy}>
            <EyeOff size={16} /> Privacy screen between turns: {privacy ? 'on' : 'off'}
          </button>
          <button className={`btn-secondary ${debug ? 'ring-1 ring-violet-400' : ''}`} onClick={toggleDebug} aria-pressed={debug}>
            <Bug size={16} /> Debug tools: {debug ? 'on' : 'off'}
          </button>
        </div>
      </nav>
      {error && <p className="text-sm text-red-300">{error}</p>}
      <p className="font-display text-[11px] tracking-[0.3em] text-brass-200/50">PHASE 6 · POLISH &amp; BALANCING</p>
    </main>
  );
}
