import type { Card, Resource, Stack } from './types';

/** Triangular resource values — gameRules.md §7 */
export const STACK_VALUE: Record<number, number> = {
  1: 1,
  2: 3,
  3: 6,
  4: 10,
  5: 15,
  6: 21,
};

export function resourceValue(stack: Stack): number {
  if (stack.length === 0) return 0;
  return STACK_VALUE[stack.length] ?? stack.length;
}

/** Ascending consecutive values bottom→top. */
export function isSortedAscending(stack: Stack): boolean {
  if (stack.length <= 1) return true;
  for (let i = 1; i < stack.length; i++) {
    if (stack[i]!.value !== stack[i - 1]!.value + 1) return false;
  }
  return true;
}

/** Longest valid sorted top subsequence length (soft helper). */
export function maxSortedTopCount(stack: Stack): number {
  if (stack.length === 0) return 0;
  let count = 1;
  for (let i = stack.length - 1; i > 0; i--) {
    if (stack[i]!.value === stack[i - 1]!.value + 1) count++;
    else break;
  }
  return count;
}

export function takeTop(stack: Stack, count: number): { moved: Stack; rest: Stack } {
  if (count <= 0 || count > stack.length) {
    return { moved: [], rest: stack };
  }
  const moved = stack.slice(stack.length - count);
  const rest = stack.slice(0, stack.length - count);
  return { moved, rest };
}

export function canPlaceOnSorted(target: Stack, incoming: Stack, capacity: number): boolean {
  if (incoming.length === 0) return false;
  if (target.length + incoming.length > capacity) return false;
  if (!isSortedAscending(incoming)) return false;
  if (target.length === 0) return true;
  const top = target[target.length - 1]!;
  const bottom = incoming[0]!;
  return bottom.value === top.value + 1;
}

export function appendCards(stack: Stack, cards: Card[]): Stack {
  return [...stack, ...cards];
}

export function sameResource(stack: Stack, resource: Resource): boolean {
  return stack.every((c) => c.resource === resource);
}

export function capacityFor(slot: string, unsortedOut: boolean): number {
  if (unsortedOut || slot === 'output') return 8;
  return 6;
}
