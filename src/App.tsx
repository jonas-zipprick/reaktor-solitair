import { HexBoard } from './components/HexBoard';
import { SidePanel } from './components/SidePanel';
import { useGame } from './game/store';
import './styles/game.css';

export default function App() {
  const round = useGame((s) => s.round);
  const money = useGame((s) => s.money);
  const stability = useGame((s) => s.stability);
  const phase = useGame((s) => s.phase);
  const reset = useGame((s) => s.reset);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <h1>Reaktor Solitair</h1>
          <span className="tag">Kraftwerk · Solo · v0.2 Playtest</span>
        </div>
        <div className="hud-stats">
          <div className="stat">
            <span className="label">Runde</span>
            <span className="value">
              {round}/8
            </span>
          </div>
          <div className="stat">
            <span className="label">Kapital</span>
            <span className="value">{money} ¤</span>
          </div>
          <div className={`stat${stability <= 3 ? ' danger' : stability <= 5 ? ' warn' : ''}`}>
            <span className="label">Stabilität</span>
            <span className="value">{stability}/8</span>
          </div>
        </div>
      </header>

      <div className="main">
        <HexBoard />
        <SidePanel />
      </div>

      <footer className="footer">
        Regeln: gameRules.md (Spielanleitung v0.2) · Soft-Playtest: Bewegung entlang Ausgänge,
        Produktion automatisch, Solo §19
      </footer>

      {(phase === 'won' || phase === 'lost') && (
        <div className="overlay">
          <div className="overlay-card">
            <h2>{phase === 'won' ? 'Sieg' : 'Netzausfall'}</h2>
            <p>
              {phase === 'won'
                ? 'Das Versorgungsnetz hat acht Runden gehalten.'
                : 'Die Stabilität ist auf 0 gesunken.'}
            </p>
            <button className="primary" onClick={reset}>
              Neue Partie
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
