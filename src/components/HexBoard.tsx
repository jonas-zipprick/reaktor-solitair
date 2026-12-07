import { axialKey, axialToPixel, exitMarker, hexPolygonPoints, neighbor } from '../game/hex';
import type { Axial, Direction, HexTile, SlotId } from '../game/types';
import { maxSelectable, useGame } from '../game/store';
import { resourceValue } from '../game/stacks';

const SIZE = 54;
const LABEL: Record<string, string> = {
  coalMarket: 'KOHLEMARKT',
  coalOven: 'OFEN',
  waterImport: 'IMPORT H₂O',
  generator: 'GENERATOR',
  splitter: 'VERTEILER',
  powerExport: 'EXPORT',
  redirect: 'UMLEITUNG',
  junction: 'KREUZUNG',
  storage: 'SPEICHER',
  disposal: 'ENTSORGUNG',
  combinedConverter: 'KOMBI',
};

function defaultSlot(t: HexTile): SlotId {
  if (t.slots.output && (t.slots.output?.length ?? 0) > 0) return 'output';
  if (t.slots.main) return 'main';
  if (t.slots.output) return 'output';
  if (t.slots.input) return 'input';
  if (t.slots.a) return 'a';
  return 'main';
}

function stackSummary(t: HexTile): string {
  const parts: string[] = [];
  for (const [slot, stack] of Object.entries(t.slots)) {
    if (!stack || stack.length === 0) continue;
    const top = stack[stack.length - 1]!;
    parts.push(`${slot[0]}:${stack.length}[${top.value}]`);
  }
  if (t.kind === 'generator') parts.push(`H₂O:${t.reservoir ?? 0}`);
  return parts.join(' ') || 'leer';
}

function pickTargetSlot(t: HexTile): SlotId {
  if (t.kind === 'generator') return 'input';
  if (t.kind === 'storage') return 'a';
  if (t.slots.main) return 'main';
  if (t.slots.input) return 'input';
  return 'main';
}

export function HexBoard() {
  const tiles = useGame((s) => s.tiles);
  const selection = useGame((s) => s.selection);
  const buildMode = useGame((s) => s.buildMode);
  const selectStack = useGame((s) => s.selectStack);
  const moveSelectionTo = useGame((s) => s.moveSelectionTo);
  const placeBuild = useGame((s) => s.placeBuild);

  const occupied = new Set(tiles.map((t) => axialKey(t.coord)));
  const buildTargets: Axial[] = [];
  if (buildMode) {
    const seen = new Set<string>();
    for (const t of tiles) {
      for (const dir of ['E', 'NE', 'NW', 'W', 'SW', 'SE'] as Direction[]) {
        const n = neighbor(t.coord, dir);
        const k = axialKey(n);
        if (!occupied.has(k) && !seen.has(k)) {
          seen.add(k);
          buildTargets.push(n);
        }
      }
    }
  }

  const allCoords = [...tiles.map((t) => t.coord), ...buildTargets];
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const c of allCoords) {
    const { x, y } = axialToPixel(c, SIZE);
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  const pad = SIZE * 1.5;
  const width = maxX - minX + pad * 2;
  const height = maxY - minY + pad * 2;
  const ox = -minX + pad;
  const oy = -minY + pad;

  const selectedTile = selection
    ? tiles.find((t) => t.id === selection.tileId)
    : null;

  const dropIds = new Set<string>();
  if (selectedTile) {
    for (const dir of selectedTile.exits) {
      const n = neighbor(selectedTile.coord, dir);
      const hit = tiles.find((t) => t.coord.q === n.q && t.coord.r === n.r);
      if (hit) dropIds.add(hit.id);
    }
  }

  return (
    <div className="board-wrap">
      <svg
        className="board-svg"
        viewBox={`0 0 ${width} ${height}`}
        width={Math.max(width, 640)}
        height={Math.max(height, 420)}
        role="img"
        aria-label="Kraftwerk Hex-Brett"
      >
        {buildTargets.map((c) => {
          const { x, y } = axialToPixel(c, SIZE);
          const cx = x + ox;
          const cy = y + oy;
          return (
            <polygon
              key={axialKey(c)}
              className="hex-face buildable"
              points={hexPolygonPoints(cx, cy, SIZE - 2)}
              onClick={() => placeBuild(c)}
            />
          );
        })}

        {tiles.map((t) => {
          const { x, y } = axialToPixel(t.coord, SIZE);
          const cx = x + ox;
          const cy = y + oy;
          const selected = selection?.tileId === t.id;
          const drop = dropIds.has(t.id);
          const slot = defaultSlot(t);
          const max = maxSelectable(t, slot);

          return (
            <g key={t.id}>
              <polygon
                className={`hex-face${selected ? ' selected' : ''}${drop ? ' drop-target' : ''}`}
                points={hexPolygonPoints(cx, cy, SIZE - 2)}
                onClick={() => {
                  if (selection && drop) {
                    moveSelectionTo(t.id, pickTargetSlot(t));
                    return;
                  }
                  if (max > 0 && !buildMode) {
                    selectStack(t.id, slot, 1);
                  }
                }}
              />
              <text className="hex-label" x={cx} y={cy - 8}>
                {LABEL[t.kind] ?? t.kind}
              </text>
              <text className="hex-sub" x={cx} y={cy + 8}>
                {stackSummary(t)}
              </text>
              {Object.entries(t.slots).map(([slotName, stack], i) => {
                if (!stack || stack.length === 0) return null;
                return (
                  <text
                    key={slotName}
                    className="hex-sub"
                    x={cx}
                    y={cy + 22 + i * 11}
                    style={{ cursor: 'pointer', fill: '#e6c35c' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      const m = maxSelectable(t, slotName as SlotId);
                      if (m > 0) selectStack(t.id, slotName as SlotId, 1);
                    }}
                  >
                    {slotName}:{stack.map((c) => c.value).join('·')}·W{resourceValue(stack)}
                  </text>
                );
              })}
              {t.exits.map((dir) => {
                const p = exitMarker(cx, cy, SIZE - 2, dir);
                return <circle key={dir} className="exit-dot" cx={p.x} cy={p.y} r={3.5} />;
              })}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
