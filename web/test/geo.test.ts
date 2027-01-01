import { describe, expect, it } from 'vitest';
import { georefFromAnchors, metersPerPixel, pathLength, toPixel } from '../src/lib/geo';

// Carte de 1000 x 1000 px couvrant environ 1 km autour de 45° N, nord en haut.
const dLat = 1000 / 111_320;
const dLon = dLat / Math.cos((45 * Math.PI) / 180);
const georef = georefFromAnchors([
  { x: 0, y: 1000, lat: 45, lon: 4.6 },
  { x: 1000, y: 1000, lat: 45, lon: 4.6 + dLon },
  { x: 0, y: 0, lat: 45 + dLat, lon: 4.6 },
]);

describe('géoréférencement', () => {
  it('place un point connu au bon endroit', () => {
    const p = toPixel(georef, 45 + dLat / 2, 4.6 + dLon / 4);
    expect(p.x).toBeCloseTo(250, 3);
    expect(p.y).toBeCloseTo(500, 3);
  });

  it('donne les distances en mètres', () => {
    expect(metersPerPixel(georef)).toBeCloseTo(1, 3);
    expect(pathLength(georef, [{ x_px: 0, y_px: 0 }, { x_px: 300, y_px: 400 }])).toBeCloseTo(500, 0);
  });

  it('refuse des points alignés ou confondus', () => {
    const a = { x: 0, y: 0, lat: 45, lon: 4.6 };
    const b = { x: 1, y: 1, lat: 45.001, lon: 4.601 };
    const c = { x: 2, y: 2, lat: 45.002, lon: 4.602 };
    expect(() => georefFromAnchors([a, b, c])).toThrow();
    expect(() => georefFromAnchors([a, a, b])).toThrow();
  });
});
