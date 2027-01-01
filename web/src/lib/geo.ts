import type { Georef } from './types';

export interface Anchor {
  x: number;
  y: number;
  lat: number;
  lon: number;
}

const METERS_PER_DEGREE = 111_320;

function det3(m: number[][]): number {
  return (
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
    m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
    m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
  );
}

function solve3(m: number[][], v: number[]): [number, number, number] {
  const d = det3(m);
  return [0, 1, 2].map((col) => {
    const mc = m.map((row, i) => row.map((value, j) => (j === col ? v[i] : value)));
    return det3(mc) / d;
  }) as [number, number, number];
}

/** Transformation affine à partir de 3 points connus. */
export function georefFromAnchors(anchors: Anchor[]): Georef {
  if (anchors.length !== 3) throw new Error('Il faut exactement 3 points');
  const origin: [number, number] = [anchors[0].lat, anchors[0].lon];
  const m = anchors.map((a) => [a.lon - origin[1], a.lat - origin[0], 1]);
  // Rejette les points confondus ou alignés : la surface du triangle doit compter.
  const [p, q, r] = m;
  const area = Math.abs(det3(m));
  const side = (u: number[], w: number[]) => Math.hypot(u[0] - w[0], u[1] - w[1]);
  const longest = Math.max(side(p, q), side(q, r), side(p, r));
  if (!(area > 0.05 * longest * longest)) throw new Error('Les 3 points sont alignés ou confondus');
  return {
    origin,
    x: solve3(m, anchors.map((a) => a.x)),
    y: solve3(m, anchors.map((a) => a.y)),
  };
}

export function toPixel(g: Georef, lat: number, lon: number): { x: number; y: number } {
  const dlat = lat - g.origin[0];
  const dlon = lon - g.origin[1];
  return {
    x: g.x[0] * dlon + g.x[1] * dlat + g.x[2],
    y: g.y[0] * dlon + g.y[1] * dlat + g.y[2],
  };
}

/** Inverse de `toPixel`. */
export function toLatLon(g: Georef, x: number, y: number): { lat: number; lon: number } {
  const [a, b, c] = g.x;
  const [d, e, f] = g.y;
  const det = a * e - b * d;
  return {
    lat: g.origin[0] + (a * (y - f) - d * (x - c)) / det,
    lon: g.origin[1] + (e * (x - c) - b * (y - f)) / det,
  };
}

/** Longueur en mètres d'un déplacement exprimé en pixels. */
export function pixelDistance(g: Georef, dx: number, dy: number): number {
  const [a, b] = g.x;
  const [d, e] = g.y;
  const det = a * e - b * d;
  const dlon = (e * dx - b * dy) / det;
  const dlat = (a * dy - d * dx) / det;
  const cos = Math.cos((g.origin[0] * Math.PI) / 180);
  return Math.hypot(dlon * METERS_PER_DEGREE * cos, dlat * METERS_PER_DEGREE);
}

export function metersPerPixel(g: Georef): number {
  return (pixelDistance(g, 100, 0) + pixelDistance(g, 0, 100)) / 200;
}

export function pathLength(g: Georef, points: { x_px: number; y_px: number }[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += pixelDistance(g, points[i].x_px - points[i - 1].x_px, points[i].y_px - points[i - 1].y_px);
  }
  return total;
}
