import { lazy, Suspense } from 'react';
import { useGameStore } from './game/state/gameStore';
import { GameScreen } from './components/screens/GameScreen';
import { MenuScreen } from './components/screens/MenuScreen';
import { SetupScreen } from './components/screens/SetupScreen';
import { Backdrop } from './components/ui/Backdrop';

// Secondary screens are code-split so the game itself loads faster (Phase 6 performance).
const RulesScreen = lazy(() => import('./components/screens/RulesScreen').then((m) => ({ default: m.RulesScreen })));
const CatalogScreen = lazy(() => import('./components/screens/CatalogScreen').then((m) => ({ default: m.CatalogScreen })));
const HistoryScreen = lazy(() => import('./components/screens/HistoryScreen').then((m) => ({ default: m.HistoryScreen })));
const SimulationLabScreen = lazy(() => import('./components/screens/SimulationLabScreen').then((m) => ({ default: m.SimulationLabScreen })));

function Loading() {
  return <p className="p-10 text-center text-sm text-slate-500">Loading…</p>;
}

export default function App() {
  const screen = useGameStore((s) => s.screen);
  const game = useGameStore((s) => s.game);
  const content = (() => {
    if (screen === 'setup') return <SetupScreen />;
    if (screen === 'rules') return <RulesScreen />;
    if (screen === 'catalog') return <CatalogScreen />;
    if (screen === 'lab') return <SimulationLabScreen />;
    if (screen === 'history' && game) return <HistoryScreen />;
    if (screen === 'game' && game) return <GameScreen game={game} />;
    return <MenuScreen />;
  })();
  return (
    <>
      <Backdrop />
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <div id="main-content">
        <Suspense fallback={<Loading />}>{content}</Suspense>
      </div>
    </>
  );
}
