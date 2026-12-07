/** Core domain types for Kraftwerk solo (gameRules.md §3, §6–§19). */

export type Resource =
  | 'coal'
  | 'heat'
  | 'power'
  | 'rawWater'
  | 'filteredWater'
  | 'cleanWater';

export type Direction = 'E' | 'NE' | 'NW' | 'W' | 'SW' | 'SE';

export type Axial = { q: number; r: number };

export type Card = {
  id: string;
  resource: Resource;
  value: number; // 2–7
};

/** Bottom → top. Last card is the top card. */
export type Stack = Card[];

export type TileKind =
  | 'coalMarket'
  | 'coalOven'
  | 'waterImport'
  | 'generator'
  | 'splitter'
  | 'powerExport'
  | 'redirect'
  | 'junction'
  | 'storage'
  | 'disposal'
  | 'combinedConverter';

export type SlotId = 'main' | 'a' | 'b' | 'input' | 'output';

export type HexTile = {
  id: string;
  kind: TileKind;
  coord: Axial;
  /** Absolute exit directions after placement. */
  exits: Direction[];
  /** Stack slots on this tile. */
  slots: Partial<Record<SlotId, Stack>>;
  /** Soft: fixed tiles cannot be rotated/removed. */
  fixed?: boolean;
  /** Generator clean-water reservoir (resource value units). */
  reservoir?: number;
};

export type MarketOffer = {
  id: string;
  stack: Stack;
  seller: 'bank' | 'player' | 'external';
};

export type GamePhase = 'playing' | 'won' | 'lost';

export type LogEntry = {
  id: string;
  text: string;
};

export type BuildKind = Exclude<
  TileKind,
  'coalMarket' | 'waterImport' | 'powerExport'
>;

export type Selection = {
  tileId: string;
  slot: SlotId;
  /** Number of cards from the top of the stack. */
  count: number;
} | null;

export type GameState = {
  phase: GamePhase;
  round: number; // 1–8
  money: number;
  stability: number;
  tiles: HexTile[];
  /** Coal packages available 0–6 */
  coalPackages: number;
  /** Player power market offers */
  powerMarket: MarketOffer[];
  /** External clean-water offers */
  waterMarket: MarketOffer[];
  decks: Record<Resource, Card[]>;
  discards: Record<Resource, Card[]>;
  selection: Selection;
  buildMode: BuildKind | null;
  pendingRotation: number; // 0–5 steps of 60°
  log: LogEntry[];
  nextId: number;
};
