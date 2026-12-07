import type { Card, Resource } from './types';

const VALUES = [2, 3, 4, 5, 6, 7] as const;

function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** 36 cards per resource (6 of each value 2–7) — gameRules.md §4 */
export function buildDeck(resource: Resource, nextId: () => string): Card[] {
  const cards: Card[] = [];
  for (const v of VALUES) {
    for (let i = 0; i < 6; i++) {
      cards.push({ id: nextId(), resource, value: v });
    }
  }
  return shuffle(cards);
}

export function emptyDecks(): Record<Resource, Card[]> {
  return {
    coal: [],
    heat: [],
    power: [],
    rawWater: [],
    filteredWater: [],
    cleanWater: [],
  };
}

export type DrawState = {
  decks: Record<Resource, Card[]>;
  discards: Record<Resource, Card[]>;
};

export function drawCards(
  state: DrawState,
  resource: Resource,
  count: number,
): { cards: Card[]; decks: Record<Resource, Card[]>; discards: Record<Resource, Card[]> } {
  let deck = [...state.decks[resource]];
  let discard = [...state.discards[resource]];
  const cards: Card[] = [];

  for (let i = 0; i < count; i++) {
    if (deck.length === 0) {
      if (discard.length === 0) break;
      deck = shuffle(discard);
      discard = [];
    }
    const c = deck.pop();
    if (!c) break;
    cards.push(c);
  }

  return {
    cards,
    decks: { ...state.decks, [resource]: deck },
    discards: { ...state.discards, [resource]: discard },
  };
}

export function discardCards(
  state: DrawState,
  cards: Card[],
): { decks: Record<Resource, Card[]>; discards: Record<Resource, Card[]> } {
  const discards = { ...state.discards };
  for (const c of cards) {
    discards[c.resource] = [...discards[c.resource], c];
  }
  return { decks: state.decks, discards };
}
