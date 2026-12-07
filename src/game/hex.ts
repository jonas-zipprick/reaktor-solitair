import type { Axial, Direction } from './types';

/** Axial neighbor deltas — gameRules.md §18.2 */
export const DIR_DELTA: Record<Direction, Axial> = {
  E: { q: 1, r: 0 },
  NE: { q: 1, r: -1 },
  NW: { q: 0, r: -1 },
  W: { q: -1, r: 0 },
  SW: { q: -1, r: 1 },
  SE: { q: 0, r: 1 },
};

export const DIRECTIONS: Direction[] = ['E', 'NE', 'NW', 'W', 'SW', 'SE'];

export function axialKey(c: Axial): string {
  return `${c.q},${c.r}`;
}

export function addAxial(a: Axial, b: Axial): Axial {
  return { q: a.q + b.q, r: a.r + b.r };
}

export function neighbor(c: Axial, dir: Direction): Axial {
  return addAxial(c, DIR_DELTA[dir]);
}

export function rotateDirection(dir: Direction, steps: number): Direction {
  const i = DIRECTIONS.indexOf(dir);
  const n = ((i + steps) % 6 + 6) % 6;
  return DIRECTIONS[n]!;
}

export function rotateDirections(dirs: Direction[], steps: number): Direction[] {
  return dirs.map((d) => rotateDirection(d, steps));
}

/** Flat-top hex pixel layout for SVG. */
export function axialToPixel(c: Axial, size: number): { x: number; y: number } {
  const x = size * ((3 / 2) * c.q);
  const y = size * ((Math.sqrt(3) / 2) * c.q + Math.sqrt(3) * c.r);
  return { x, y };
}

export function hexPolygonPoints(cx: number, cy: number, size: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i);
    pts.push(`${cx + size * Math.cos(angle)},${cy + size * Math.sin(angle)}`);
  }
  return pts.join(' ');
}

export function exitMarker(
  cx: number,
  cy: number,
  size: number,
  dir: Direction,
): { x: number; y: number } {
  const angleMap: Record<Direction, number> = {
    E: 0,
    NE: -60,
    NW: -120,
    W: 180,
    SW: 120,
    SE: 60,
  };
  const angle = (Math.PI / 180) * angleMap[dir];
  const r = size * 0.72;
  return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
}
