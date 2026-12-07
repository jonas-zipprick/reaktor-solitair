import {
  BUILD_COST,
  coalPackagePrice,
  INDUSTRIAL_DEMAND,
  POP_DEMAND,
  powerMarketPrice,
  waterMarketPrice,
} from '../game/economy';
import { resourceValue } from '../game/stacks';
import { maxSelectable, useGame } from '../game/store';
import type { BuildKind, SlotId } from '../game/types';

const BUILD_OPTIONS: { kind: BuildKind; label: string }[] = [
  { kind: 'redirect', label: 'Umleitung' },
  { kind: 'splitter', label: 'Verteiler' },
  { kind: 'junction', label: 'Kreuzung' },
  { kind: 'storage', label: 'Speicher' },
  { kind: 'coalOven', label: 'Ofen' },
  { kind: 'disposal', label: 'Entsorgung' },
];

function ResDot({ r }: { r: string }) {
  return <span className={`dot ${r}`} />;
}

export function SidePanel() {
  const money = useGame((s) => s.money);
  const round = useGame((s) => s.round);
  const coalPackages = useGame((s) => s.coalPackages);
  const powerMarket = useGame((s) => s.powerMarket);
  const waterMarket = useGame((s) => s.waterMarket);
  const selection = useGame((s) => s.selection);
  const tiles = useGame((s) => s.tiles);
  const buildMode = useGame((s) => s.buildMode);
  const pendingRotation = useGame((s) => s.pendingRotation);
  const log = useGame((s) => s.log);
  const buyCoalPackage = useGame((s) => s.buyCoalPackage);
  const buyWaterOffer = useGame((s) => s.buyWaterOffer);
  const endRound = useGame((s) => s.endRound);
  const selectStack = useGame((s) => s.selectStack);
  const clearSelection = useGame((s) => s.clearSelection);
  const setBuildMode = useGame((s) => s.setBuildMode);
  const setRotation = useGame((s) => s.setRotation);
  const reset = useGame((s) => s.reset);

  const coalPrice = coalPackagePrice(coalPackages);
  const popDemand = POP_DEMAND[round] ?? 6;
  const indDemand = INDUSTRIAL_DEMAND[round] ?? 2;
  const powerPrice = powerMarketPrice(powerMarket, popDemand);
  const waterPrice = waterMarketPrice(waterMarket);

  const selTile = selection ? tiles.find((t) => t.id === selection.tileId) : null;
  const selStack = selTile && selection ? selTile.slots[selection.slot] ?? [] : [];
  const maxCount = selTile && selection ? maxSelectable(selTile, selection.slot) : 0;

  return (
    <aside className="side">
      <section className="panel">
        <h2>Rohstoffmarkt</h2>
        <p className="hint">
          Pakete: {coalPackages}/6 · Preis: {coalPrice ?? '—'} ¤
        </p>
        <div className="btn-row">
          <button
            className="primary"
            disabled={coalPrice === null || money < (coalPrice ?? 99)}
            onClick={buyCoalPackage}
          >
            Kohle kaufen
          </button>
        </div>
      </section>

      <section className="panel">
        <h2>Reinwassermarkt</h2>
        <p className="hint">
          Preis/Einheit: {waterPrice} ¤ · Referenzbedarf 4
        </p>
        <div className="offer-list">
          {waterMarket.length === 0 && <p className="hint">Keine Angebote</p>}
          {waterMarket.map((o) => {
            const cost = resourceValue(o.stack) * waterPrice;
            return (
              <div className="offer" key={o.id}>
                <span className="chip">
                  <ResDot r="cleanWater" />
                  {o.stack.map((c) => c.value).join('·')} · W{resourceValue(o.stack)}
                </span>
                <button disabled={money < cost} onClick={() => buyWaterOffer(o.id)}>
                  {cost} ¤
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <section className="panel">
        <h2>Strommarkt</h2>
        <p className="hint">
          Preis/Einheit: {powerPrice} ¤ · Bevölkerung {popDemand} · Industrie {indDemand}
        </p>
        <div className="offer-list">
          {powerMarket.length === 0 && <p className="hint">Keine Angebote</p>}
          {powerMarket.map((o) => (
            <div className="offer" key={o.id}>
              <span className="chip">
                <ResDot r="power" />
                {o.stack.map((c) => c.value).join('·')} · W{resourceValue(o.stack)}
              </span>
              <span className="hint">{o.seller}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="panel">
        <h2>Auswahl</h2>
        {!selection && (
          <p className="hint">
            Karte/Stapel auf Hex anklicken, dann Zielhex entlang Ausgang.
          </p>
        )}
        {selection && selTile && (
          <>
            <p className="hint">
              {selTile.kind} / {selection.slot}: {selStack.map((c) => c.value).join('·')}
            </p>
            <div className="stack-panel">
              {Array.from({ length: maxCount }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  className={`stack-btn${selection.count === n ? ' active' : ''}`}
                  onClick={() => selectStack(selection.tileId, selection.slot as SlotId, n)}
                >
                  Top {n}
                </button>
              ))}
            </div>
            <div className="btn-row" style={{ marginTop: '0.4rem' }}>
              <button className="ghost" onClick={clearSelection}>
                Abbrechen
              </button>
            </div>
          </>
        )}
      </section>

      <section className="panel">
        <h2>Bauen</h2>
        <div className="btn-row">
          {BUILD_OPTIONS.map((b) => (
            <button
              key={b.kind}
              className={buildMode === b.kind ? 'active' : ''}
              onClick={() => setBuildMode(buildMode === b.kind ? null : b.kind)}
            >
              {b.label} ({BUILD_COST[b.kind]}¤)
            </button>
          ))}
        </div>
        {buildMode && (
          <>
            <p className="hint">Drehung: {pendingRotation * 60}° — dann freies Nachbarfeld klicken.</p>
            <div className="btn-row">
              <button onClick={() => setRotation(pendingRotation + 1)}>Drehen</button>
              <button className="ghost" onClick={() => setBuildMode(null)}>
                Abbruch
              </button>
            </div>
          </>
        )}
      </section>

      <section className="panel">
        <h2>Runde</h2>
        <div className="btn-row">
          <button className="primary" onClick={endRound}>
            Runde beenden
          </button>
          <button onClick={reset}>Neu starten</button>
        </div>
      </section>

      <section className="panel">
        <h2>Protokoll</h2>
        <div className="log">
          {log.map((e) => (
            <div key={e.id}>{e.text}</div>
          ))}
        </div>
      </section>
    </aside>
  );
}
