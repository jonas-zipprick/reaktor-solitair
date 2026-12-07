import { buildDeck, emptyDecks, drawCards } from './decks';
import type { GameState, HexTile, MarketOffer, Resource } from './types';

function makeIdFactory(start = 1) {
  let n = start;
  return () => `id-${n++}`;
}

/** Kraftwerk start layout — gameRules.md §18.2 */
export function createStartTiles(nextId: () => string): HexTile[] {
  return [
    {
      id: nextId(),
      kind: 'coalMarket',
      coord: { q: -2, r: 0 },
      exits: ['E'],
      slots: { output: [] },
      fixed: true,
    },
    {
      id: nextId(),
      kind: 'coalOven',
      coord: { q: -1, r: 0 },
      exits: ['E'],
      slots: { output: [] },
      fixed: true,
    },
    {
      id: nextId(),
      kind: 'waterImport',
      coord: { q: 0, r: -1 },
      exits: ['SE'],
      slots: { main: [] },
      fixed: true,
    },
    {
      id: nextId(),
      kind: 'generator',
      coord: { q: 0, r: 0 },
      exits: ['E'],
      slots: { input: [], output: [] },
      reservoir: 0,
      fixed: true,
    },
    {
      id: nextId(),
      kind: 'splitter',
      coord: { q: 1, r: 0 },
      exits: ['E', 'SE'],
      slots: { main: [] },
      fixed: true,
    },
    {
      id: nextId(),
      kind: 'splitter',
      coord: { q: 1, r: 1 },
      exits: ['NW', 'NE'],
      slots: { main: [] },
      fixed: true,
    },
    {
      id: nextId(),
      kind: 'powerExport',
      coord: { q: 2, r: 0 },
      exits: [],
      slots: {},
      fixed: true,
    },
  ];
}

export function createInitialState(): GameState {
  const next = makeIdFactory(1);
  const resources: Resource[] = [
    'coal',
    'heat',
    'power',
    'rawWater',
    'filteredWater',
    'cleanWater',
  ];

  let decks = emptyDecks();
  const discards = emptyDecks();
  for (const r of resources) {
    decks[r] = buildDeck(r, next);
  }

  // Three neutral single-card offers on power + water markets (§18.1 / §19.1)
  const powerMarket: MarketOffer[] = [];
  const waterMarket: MarketOffer[] = [];

  for (let i = 0; i < 3; i++) {
    const d = drawCards({ decks, discards }, 'power', 1);
    decks = d.decks;
    if (d.cards[0]) {
      powerMarket.push({
        id: next(),
        stack: [d.cards[0]],
        seller: 'bank',
      });
    }
  }
  for (let i = 0; i < 3; i++) {
    const d = drawCards({ decks, discards }, 'cleanWater', 1);
    decks = d.decks;
    if (d.cards[0]) {
      waterMarket.push({
        id: next(),
        stack: [d.cards[0]],
        seller: 'external',
      });
    }
  }

  // Capture nextId counter from string ids — soft approach: parse max
  let maxId = 100;
  const bump = () => {
    maxId += 1;
    return `id-${maxId}`;
  };
  // Rebuild with consistent counter by using bump for tiles after decks
  // Simpler: just continue from a high start
  const tiles = createStartTiles(bump);

  return {
    phase: 'playing',
    round: 1,
    money: 24,
    stability: 8,
    tiles,
    coalPackages: 5,
    powerMarket,
    waterMarket,
    decks,
    discards,
    selection: null,
    buildMode: null,
    pendingRotation: 0,
    log: [
      {
        id: bump(),
        text: 'Kraftwerk Solo — Runde 1. Stabilität 8. Halte das Netz über 8 Runden.',
      },
    ],
    nextId: maxId + 1,
  };
}
