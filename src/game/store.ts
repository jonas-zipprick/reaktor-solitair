import { create } from 'zustand';
import {
  BUILD_COST,
  DEFAULT_EXITS,
  INDUSTRIAL_DEMAND,
  POP_DEMAND,
  coalPackagePrice,
  offerCost,
  powerMarketPrice,
  waterMarketPrice,
} from './economy';
import { drawCards, discardCards } from './decks';
import { axialKey, neighbor, rotateDirections } from './hex';
import {
  canPlaceOnSorted,
  isSortedAscending,
  maxSortedTopCount,
  resourceValue,
  takeTop,
} from './stacks';
import { createInitialState } from './setup';
import type {
  Axial,
  BuildKind,
  Card,
  Direction,
  GameState,
  HexTile,
  MarketOffer,
  SlotId,
} from './types';

function nid(s: GameState): [string, GameState] {
  return [`id-${s.nextId}`, { ...s, nextId: s.nextId + 1 }];
}

function log(s: GameState, text: string): GameState {
  const [id, s2] = nid(s);
  return { ...s2, log: [{ id, text }, ...s2.log].slice(0, 40) };
}

function tileMap(tiles: HexTile[]): Map<string, HexTile> {
  const m = new Map<string, HexTile>();
  for (const t of tiles) m.set(axialKey(t.coord), t);
  return m;
}

function updateTile(tiles: HexTile[], id: string, fn: (t: HexTile) => HexTile): HexTile[] {
  return tiles.map((t) => (t.id === id ? fn(t) : t));
}

function getSlot(tile: HexTile, slot: SlotId): Card[] {
  return tile.slots[slot] ?? [];
}

function setSlot(tile: HexTile, slot: SlotId, stack: Card[]): HexTile {
  return { ...tile, slots: { ...tile.slots, [slot]: stack } };
}

function slotCapacity(tile: HexTile, slot: SlotId): number {
  if (tile.kind === 'coalMarket' || tile.kind === 'coalOven') return 8;
  if (tile.kind === 'generator' && slot === 'output') return 8;
  if (tile.kind === 'storage') return 6;
  return 6;
}

function isUnsortedOutput(tile: HexTile, slot: SlotId): boolean {
  if (slot === 'output' && (tile.kind === 'coalMarket' || tile.kind === 'coalOven' || tile.kind === 'generator')) {
    return true;
  }
  return false;
}

function canTakeFrom(tile: HexTile, slot: SlotId, count: number): boolean {
  const stack = getSlot(tile, slot);
  if (count < 1 || count > stack.length) return false;
  const { moved } = takeTop(stack, count);
  if (isUnsortedOutput(tile, slot)) {
    // From production stacks: only top card or sorted top subsequence
    return isSortedAscending(moved);
  }
  return isSortedAscending(moved);
}

/** Process generator conversions — gameRules.md §9.2 */
function runGenerator(tile: HexTile, decks: GameState['decks'], discards: GameState['discards'], nextId: number): {
  tile: HexTile;
  decks: GameState['decks'];
  discards: GameState['discards'];
  nextId: number;
  produced: number;
} {
  let heat = [...(tile.slots.input ?? [])];
  let out = [...(tile.slots.output ?? [])];
  let reservoir = tile.reservoir ?? 0;
  let d = decks;
  let disc = discards;
  let nid = nextId;
  let produced = 0;

  while (heat.length > 0 && reservoir >= 1 && out.length + 2 <= 8) {
    const consumed = heat.pop()!;
    reservoir -= 1;
    const discarded = discardCards({ decks: d, discards: disc }, [consumed]);
    disc = discarded.discards;
    const drawn = drawCards({ decks: d, discards: disc }, 'power', 2);
    d = drawn.decks;
    disc = drawn.discards;
    out = [...out, ...drawn.cards];
    produced += drawn.cards.length;
  }

  return {
    tile: {
      ...tile,
      reservoir,
      slots: { ...tile.slots, input: heat, output: out },
    },
    decks: d,
    discards: disc,
    nextId: nid,
    produced,
  };
}

/** Soft coal oven: drop coal cards onto oven → heat on output (§9.1) */
function feedCoalOven(
  tile: HexTile,
  coal: Card[],
  decks: GameState['decks'],
  discards: GameState['discards'],
): {
  ok: boolean;
  tile: HexTile;
  decks: GameState['decks'];
  discards: GameState['discards'];
  reason?: string;
} {
  const out = tile.slots.output ?? [];
  if (out.length + coal.length * 2 > 8) {
    return { ok: false, tile, decks, discards, reason: 'Wärmeausgang voll' };
  }
  let d = decks;
  let disc = discards;
  let output = [...out];
  for (const c of coal) {
    const discarded = discardCards({ decks: d, discards: disc }, [c]);
    disc = discarded.discards;
    const drawn = drawCards({ decks: d, discards: disc }, 'heat', 2);
    d = drawn.decks;
    disc = drawn.discards;
    if (drawn.cards.length < 2) {
      return { ok: false, tile, decks, discards, reason: 'Nicht genug Wärmekarten' };
    }
    output = [...output, ...drawn.cards];
  }
  return {
    ok: true,
    tile: { ...tile, slots: { ...tile.slots, output } },
    decks: d,
    discards: disc,
  };
}

type Store = GameState & {
  reset: () => void;
  selectStack: (tileId: string, slot: SlotId, count: number) => void;
  clearSelection: () => void;
  moveSelectionTo: (targetTileId: string, targetSlot: SlotId, viaExit?: Direction) => void;
  buyCoalPackage: () => void;
  buyWaterOffer: (offerId: string) => void;
  endRound: () => void;
  setBuildMode: (kind: BuildKind | null) => void;
  setRotation: (steps: number) => void;
  placeBuild: (coord: Axial) => void;
};

export const useGame = create<Store>((set, get) => ({
  ...createInitialState(),

  reset: () => set({ ...createInitialState() }),

  clearSelection: () => set({ selection: null }),

  selectStack: (tileId, slot, count) => {
    const s = get();
    const tile = s.tiles.find((t) => t.id === tileId);
    if (!tile) return;
    if (!canTakeFrom(tile, slot, count)) return;
    set({ selection: { tileId, slot, count } });
  },

  moveSelectionTo: (targetTileId, targetSlot) => {
    let s: GameState = get();
    const sel = s.selection;
    if (!sel) return;
    if (sel.tileId === targetTileId && sel.slot === targetSlot) {
      set({ selection: null });
      return;
    }

    const from = s.tiles.find((t) => t.id === sel.tileId);
    const to = s.tiles.find((t) => t.id === targetTileId);
    if (!from || !to) return;

    // Soft adjacency: must be neighbors; exit check if from has exits
    const dq = to.coord.q - from.coord.q;
    const dr = to.coord.r - from.coord.r;
    const exitOk =
      from.exits.length === 0 ||
      from.exits.some((dir) => {
        const n = neighbor(from.coord, dir);
        return n.q === to.coord.q && n.r === to.coord.r;
      }) ||
      // Soft: also allow moving into oven/generator/export from any adjacent built tile
      (Math.abs(dq) + Math.abs(dr) + Math.abs(-dq - dr)) / 2 === 1;

    // Stricter for normal transport: require exit
    const needsExit = !['coalOven', 'generator', 'powerExport', 'disposal'].includes(to.kind);
    if (needsExit) {
      const hasExit = from.exits.some((dir) => {
        const n = neighbor(from.coord, dir);
        return n.q === to.coord.q && n.r === to.coord.r;
      });
      if (!hasExit) {
        set(log(s, 'Kein gültiger Ausgang zu diesem Feld.'));
        return;
      }
    } else if (!exitOk && from.kind !== 'waterImport') {
      // For sinks, still require adjacency
      const dist = (Math.abs(dq) + Math.abs(dr) + Math.abs(-dq - dr)) / 2;
      if (dist !== 1) {
        set(log(s, 'Ziel nicht benachbart.'));
        return;
      }
      // Soft: require an exit pointing that way when exits exist
      if (from.exits.length > 0) {
        const hasExit = from.exits.some((dir) => {
          const n = neighbor(from.coord, dir);
          return n.q === to.coord.q && n.r === to.coord.r;
        });
        if (!hasExit) {
          set(log(s, 'Ausgang zeigt nicht zum Ziel.'));
          return;
        }
      }
    }

    const fromStack = getSlot(from, sel.slot);
    const { moved, rest } = takeTop(fromStack, sel.count);
    if (moved.length === 0) return;

    // Destination rules
    if (to.kind === 'disposal') {
      const discarded = discardCards(
        { decks: s.decks, discards: s.discards },
        moved,
      );
      s = {
        ...s,
        tiles: updateTile(s.tiles, from.id, (t) => setSlot(t, sel.slot, rest)),
        decks: discarded.decks,
        discards: discarded.discards,
        selection: null,
      };
      set(log(s, `Entsorgt ${moved.length} Karte(n).`));
      return;
    }

    if (to.kind === 'powerExport') {
      if (!moved.every((c) => c.resource === 'power') || !isSortedAscending(moved)) {
        set(log(s, 'Export braucht sortierten Stromstapel.'));
        return;
      }
      if (resourceValue(moved) + s.powerMarket.reduce((a, o) => a + resourceValue(o.stack), 0) > 24) {
        set(log(s, 'Strommarkt voll (max. 24 Ressourcenwerte).'));
        return;
      }
      const [offerId, s2] = nid(s);
      s = {
        ...s2,
        tiles: updateTile(s2.tiles, from.id, (t) => setSlot(t, sel.slot, rest)),
        powerMarket: [
          ...s2.powerMarket,
          { id: offerId, stack: moved, seller: 'player' },
        ],
        selection: null,
      };
      set(log(s, `Strom angeboten (Wert ${resourceValue(moved)}).`));
      return;
    }

    if (to.kind === 'coalOven') {
      if (!moved.every((c) => c.resource === 'coal')) {
        set(log(s, 'Ofen akzeptiert nur Kohle.'));
        return;
      }
      const result = feedCoalOven(to, moved, s.decks, s.discards);
      if (!result.ok) {
        set(log(s, result.reason ?? 'Ofen blockiert.'));
        return;
      }
      s = {
        ...s,
        tiles: s.tiles.map((t) => {
          if (t.id === from.id) return setSlot(t, sel.slot, rest);
          if (t.id === to.id) return result.tile;
          return t;
        }),
        decks: result.decks,
        discards: result.discards,
        selection: null,
      };
      set(log(s, `Kohleofen: ${moved.length} Kohle → ${moved.length * 2} Wärme.`));
      return;
    }

    if (to.kind === 'generator') {
      // Heat → input; clean water → reservoir
      if (moved.every((c) => c.resource === 'heat')) {
        const input = getSlot(to, 'input');
        if (input.length + moved.length > 6) {
          set(log(s, 'Wärmeeingang voll.'));
          return;
        }
        // Soft: heat input accepts unsorted dump for playtest pace
        const tile = setSlot(to, 'input', [...input, ...moved]);
        const gen = runGenerator(tile, s.decks, s.discards, s.nextId);
        s = {
          ...s,
          tiles: s.tiles.map((t) => {
            if (t.id === from.id) return setSlot(t, sel.slot, rest);
            if (t.id === to.id) return gen.tile;
            return t;
          }),
          decks: gen.decks,
          discards: gen.discards,
          nextId: gen.nextId,
          selection: null,
        };
        set(
          log(
            s,
            gen.produced
              ? `Wärme zugeführt, Generator erzeugt ${gen.produced} Strom.`
              : 'Wärme in Generator geladen.',
          ),
        );
        return;
      }
      if (moved.every((c) => c.resource === 'cleanWater')) {
        const val = resourceValue(moved);
        const res = (to.reservoir ?? 0) + val;
        if (res > 21) {
          set(log(s, 'Reinwasservorrat max. 21.'));
          return;
        }
        const discarded = discardCards({ decks: s.decks, discards: s.discards }, moved);
        let tile: HexTile = { ...to, reservoir: res };
        const gen = runGenerator(tile, discarded.decks, discarded.discards, s.nextId);
        s = {
          ...s,
          tiles: s.tiles.map((t) => {
            if (t.id === from.id) return setSlot(t, sel.slot, rest);
            if (t.id === to.id) return gen.tile;
            return t;
          }),
          decks: gen.decks,
          discards: gen.discards,
          nextId: gen.nextId,
          selection: null,
        };
        set(
          log(
            s,
            gen.produced
              ? `Reinwasser +${val}, Generator erzeugt ${gen.produced} Strom.`
              : `Reinwasser +${val} in Generatorvorrat.`,
          ),
        );
        return;
      }
      set(log(s, 'Generator: Wärme auf Eingang oder Reinwasser zuführen.'));
      return;
    }

    if (to.kind === 'coalMarket' || to.kind === 'waterImport') {
      // Only import accepts external placement of clean water via buy; coal market no inbound
      if (to.kind === 'coalMarket') {
        set(log(s, 'Auf den Rohstoffmarkt dürfen keine Karten bewegt werden.'));
        return;
      }
    }

    // Normal transport / storage
    let destSlot: SlotId = 'main';
    if (to.kind === 'storage') destSlot = targetSlot === 'b' ? 'b' : 'a';
    else if (to.slots.main !== undefined) destSlot = 'main';
    else if (to.slots[targetSlot] !== undefined) destSlot = targetSlot;

    const dest = getSlot(to, destSlot);
    const cap = slotCapacity(to, destSlot);

    if (isUnsortedOutput(to, destSlot)) {
      set(log(s, 'Produktionsausgang: keine Fremdeinlage.'));
      return;
    }

    if (!canPlaceOnSorted(dest, moved, cap)) {
      set(log(s, 'Stapelregel oder Kapazität verletzt.'));
      return;
    }

    s = {
      ...s,
      tiles: s.tiles.map((t) => {
        if (t.id === from.id) return setSlot(t, sel.slot, rest);
        if (t.id === to.id) return setSlot(t, destSlot, [...dest, ...moved]);
        return t;
      }),
      selection: null,
    };
    set(log(s, `Bewegt ${moved.length} Karte(n).`));
  },

  buyCoalPackage: () => {
    let s: GameState = get();
    const price = coalPackagePrice(s.coalPackages);
    if (price === null) {
      set(log(s, 'Keine Kohlepakete verfügbar.'));
      return;
    }
    if (s.money < price) {
      set(log(s, 'Nicht genug Geld.'));
      return;
    }
    const market = s.tiles.find((t) => t.kind === 'coalMarket');
    if (!market) return;
    const out = market.slots.output ?? [];
    if (out.length + 3 > 8) {
      set(log(s, 'Kohlemarkt-Ausgang voll.'));
      return;
    }
    const drawn = drawCards({ decks: s.decks, discards: s.discards }, 'coal', 3);
    if (drawn.cards.length < 3) {
      set(log(s, 'Nicht genug Kohlekarten im Stapel.'));
      return;
    }
    s = {
      ...s,
      money: s.money - price,
      coalPackages: s.coalPackages - 1,
      decks: drawn.decks,
      discards: drawn.discards,
      tiles: updateTile(s.tiles, market.id, (t) =>
        setSlot(t, 'output', [...(t.slots.output ?? []), ...drawn.cards]),
      ),
    };
    set(log(s, `Kohlepaket gekauft für ${price} ¤.`));
  },

  buyWaterOffer: (offerId) => {
    let s: GameState = get();
    const offer = s.waterMarket.find((o) => o.id === offerId);
    if (!offer) return;
    const unit = waterMarketPrice(s.waterMarket);
    const cost = offerCost(offer.stack, unit);
    if (s.money < cost) {
      set(log(s, `Zu teuer (${cost} ¤).`));
      return;
    }
    const imp = s.tiles.find((t) => t.kind === 'waterImport');
    if (!imp) return;
    const main = imp.slots.main ?? [];
    if (!canPlaceOnSorted(main, offer.stack, 6)) {
      set(log(s, 'Importfeld: Stapelregel/Kapazität.'));
      return;
    }
    s = {
      ...s,
      money: s.money - cost,
      waterMarket: s.waterMarket.filter((o) => o.id !== offerId),
      tiles: updateTile(s.tiles, imp.id, (t) =>
        setSlot(t, 'main', [...(t.slots.main ?? []), ...offer.stack]),
      ),
    };
    set(log(s, `Reinwasser gekauft für ${cost} ¤ (Wert ${resourceValue(offer.stack)}).`));
  },

  endRound: () => {
    let s: GameState = get();
    if (s.phase !== 'playing') return;

    const round = s.round;
    const popDemand = POP_DEMAND[round] ?? 6;
    const indDemand = INDUSTRIAL_DEMAND[round] ?? 2;
    let money = s.money;

    // 1) Industrial buyer (§19.2) — oldest offers first
    {
      let need = indDemand;
      const remaining: MarketOffer[] = [];
      let industrialPaid = 0;
      let working = [...s.powerMarket];
      for (const offer of s.powerMarket) {
        if (need <= 0) {
          remaining.push(offer);
          continue;
        }
        const unit = powerMarketPrice(working, popDemand);
        const val = resourceValue(offer.stack);
        if (offer.seller === 'player') {
          money += val * unit;
          industrialPaid += val * unit;
        }
        const discarded = discardCards({ decks: s.decks, discards: s.discards }, offer.stack);
        s = { ...s, decks: discarded.decks, discards: discarded.discards };
        working = working.filter((o) => o.id !== offer.id);
        need -= val;
      }
      s = log(
        { ...s, money, powerMarket: remaining },
        `Handelspartner kauft Strom (Bedarf ${indDemand}), +${industrialPaid} ¤.`,
      );
    }

    // 2) Population (§14.2 / §15)
    {
      const openDemand = popDemand;
      let need = openDemand;
      const remaining: MarketOffer[] = [];
      let paidUnits = 0;
      let consumed = 0;
      let working = [...s.powerMarket];
      for (const offer of s.powerMarket) {
        if (need <= 0) {
          remaining.push(offer);
          continue;
        }
        const unit = powerMarketPrice(working, need);
        const val = resourceValue(offer.stack);
        const paid = Math.min(val, need);
        paidUnits += paid;
        consumed += val;
        if (offer.seller === 'player') {
          money += paid * unit;
        }
        const discarded = discardCards({ decks: s.decks, discards: s.discards }, offer.stack);
        s = { ...s, decks: discarded.decks, discards: discarded.discards };
        working = working.filter((o) => o.id !== offer.id);
        need -= val;
      }

      const undersupply = Math.max(0, openDemand - paidUnits);
      const oversupply = Math.max(0, consumed - openDemand);
      let stabilityDelta = 0;
      if (undersupply === 0 && oversupply === 0 && consumed > 0) {
        stabilityDelta += 1;
      } else if (consumed === 0 && openDemand > 0) {
        stabilityDelta -= openDemand;
      } else {
        stabilityDelta -= undersupply;
        stabilityDelta -= oversupply;
      }
      const surplus = remaining.reduce((a, o) => a + resourceValue(o.stack), 0);
      stabilityDelta -= Math.max(0, surplus - 6);

      const stability = Math.min(8, Math.max(0, s.stability + stabilityDelta));
      s = log(
        { ...s, money, powerMarket: remaining, stability },
        `Bevölkerung: Bedarf ${openDemand}, geliefert ${consumed}. Stabilität ${stabilityDelta >= 0 ? '+' : ''}${stabilityDelta} → ${stability}.`,
      );

      if (stability <= 0) {
        set(log({ ...s, phase: 'lost' }, 'Netz zusammengebrochen. Niederlage.'));
        return;
      }
    }

    // 3) Refill coal +2 (§12.4)
    s = { ...s, coalPackages: Math.min(6, s.coalPackages + 2) };

    // 4) Win check / advance round
    if (round >= 8) {
      set(log({ ...s, phase: 'won', round: 8 }, 'Acht Runden überstanden — Sieg!'));
      return;
    }

    const nextRound = round + 1;
    s = { ...s, round: nextRound };

    // 5) External supplier (§19.1)
    {
      const current = s.waterMarket.reduce((a, o) => a + resourceValue(o.stack), 0);
      let capacity = 24 - current;
      const added: MarketOffer[] = [];
      for (let i = 0; i < 4 && capacity >= 1; i++) {
        const drawn = drawCards({ decks: s.decks, discards: s.discards }, 'cleanWater', 1);
        s = { ...s, decks: drawn.decks, discards: drawn.discards };
        if (!drawn.cards[0]) break;
        const [id, s2] = nid(s);
        s = s2;
        added.push({ id, stack: [drawn.cards[0]], seller: 'external' });
        capacity -= 1;
      }
      s = log(
        { ...s, waterMarket: [...s.waterMarket, ...added] },
        `Runde ${nextRound}. Externer Lieferant: ${added.length} Wasserangebote.`,
      );
    }

    set(s);
  },

  setBuildMode: (kind) => set({ buildMode: kind, selection: null, pendingRotation: 0 }),

  setRotation: (steps) => set({ pendingRotation: ((steps % 6) + 6) % 6 }),

  placeBuild: (coord) => {
    let s: GameState = get();
    const kind = s.buildMode;
    if (!kind) return;
    const key = axialKey(coord);
    const occupied = tileMap(s.tiles);
    if (occupied.has(key)) {
      set(log(s, 'Feld belegt.'));
      return;
    }
    // Must be adjacent to existing tile
    const adj = (['E', 'NE', 'NW', 'W', 'SW', 'SE'] as Direction[]).some((d) =>
      occupied.has(axialKey(neighbor(coord, d))),
    );
    if (!adj) {
      set(log(s, 'Muss an eigenes Feld angrenzen.'));
      return;
    }
    const cost = BUILD_COST[kind] ?? 1;
    if (s.money < cost) {
      set(log(s, `Bau kostet ${cost} ¤.`));
      return;
    }
    const exits = rotateDirections(DEFAULT_EXITS[kind] ?? ['E'], s.pendingRotation);
    const [id, s2] = nid(s);
    const tile: HexTile = {
      id,
      kind,
      coord,
      exits,
      slots:
        kind === 'storage'
          ? { a: [], b: [] }
          : kind === 'coalOven' || kind === 'combinedConverter' || kind === 'generator'
            ? { input: [], output: [] }
            : kind === 'disposal'
              ? {}
              : { main: [] },
      reservoir: kind === 'generator' || kind === 'combinedConverter' ? 0 : undefined,
    };
    // Soft: combinedConverter acts like a second coalOven for heat→… skip full rules; treat as coalOven alias visually
    s = {
      ...s2,
      money: s2.money - cost,
      tiles: [...s2.tiles, tile],
      buildMode: null,
      pendingRotation: 0,
    };
    set(log(s, `Gebaut: ${kind} für ${cost} ¤.`));
  },
}));

export function stackLabel(stack: Card[]): string {
  if (stack.length === 0) return '—';
  return stack.map((c) => c.value).join('·');
}

export function maxSelectable(tile: HexTile, slot: SlotId): number {
  const stack = tile.slots[slot] ?? [];
  return maxSortedTopCount(stack);
}
