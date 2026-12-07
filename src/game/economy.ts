import { resourceValue } from './stacks';
import type { MarketOffer, Stack } from './types';

/** Coal package price by available packages — gameRules.md §12.2 */
export function coalPackagePrice(packages: number): number | null {
  if (packages <= 0) return null;
  if (packages > 6) return 1;
  return 7 - packages;
}

/** Population demand per round — gameRules.md §14.1 (Strom) */
export const POP_DEMAND = [0, 6, 5, 8, 7, 9, 6, 10, 8] as const;

/** Industrial buyer demand — gameRules.md §19.2 */
export const INDUSTRIAL_DEMAND = [0, 2, 3, 3, 4, 3, 4, 4, 5] as const;

/** Product market price vs open demand — gameRules.md §13.2 */
export function productUnitPrice(offerTotal: number, openDemand: number): number {
  const diff = offerTotal - openDemand;
  if (diff <= -4) return 3;
  if (diff >= 4) return 1;
  return 2;
}

export function marketOfferTotal(offers: MarketOffer[]): number {
  return offers.reduce((sum, o) => sum + resourceValue(o.stack), 0);
}

/** Soft solo: external water market uses fixed reference demand of 4 (§19.1). */
export function waterMarketPrice(offers: MarketOffer[]): number {
  return productUnitPrice(marketOfferTotal(offers), 4);
}

export function powerMarketPrice(offers: MarketOffer[], openPopDemand: number): number {
  return productUnitPrice(marketOfferTotal(offers), openPopDemand);
}

export function offerCost(stack: Stack, unitPrice: number): number {
  return resourceValue(stack) * unitPrice;
}

export const BUILD_COST: Record<string, number> = {
  redirect: 1,
  splitter: 2,
  junction: 3,
  storage: 3,
  coalOven: 4,
  combinedConverter: 6,
  disposal: 2,
  generator: 6,
};

export const DEFAULT_EXITS: Record<string, import('./types').Direction[]> = {
  redirect: ['E'],
  splitter: ['E', 'SE'],
  junction: ['E', 'SE', 'NE'],
  storage: ['E'],
  coalOven: ['E'],
  combinedConverter: ['E'],
  disposal: [],
  generator: ['E'],
};
