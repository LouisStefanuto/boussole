import { describe, expect, it } from 'vitest';
import { frameFromCorners, frameProblem, georef, inMetropolitanFrance, makeFrame, sizePx, toL93, toWgs84 } from '../src/admin/mapgen/frame';
import { contour, contourLevels, mask, smooth } from '../src/admin/mapgen/terrain';
import { toLatLon, toPixel } from '../src/lib/geo';

const grid = (cols: number, rows: number, value: (x: number, y: number) => number) => ({
  data: Float32Array.from({ length: cols * rows }, (_, i) => value(i % cols, Math.floor(i / cols))),
  cols,
  rows,
});

describe('emprise', () => {
  // Valeurs de `make map` (src/boussole/mapping/geo.py) : carte du Crestet.
  const [x, y] = toL93({ lat: 45.0143, lon: 4.652 });
  const crestet = makeFrame(x - 600, y - 600, 1200, 1200);

  it('donne le même géoréférencement que `boussole map`', () => {
    const g = georef(crestet);
    expect(sizePx(crestet)).toEqual({ width: 2400, height: 2400 });
    expect(g.origin[0]).toBeCloseTo(45.00901166, 6);
    expect(g.origin[1]).toBeCloseTo(4.64422685, 6);
    expect(g.x[0]).toBeCloseTo(157539.5, 0);
    expect(g.y[1]).toBeCloseTo(-222080.3, 0);
  });

  it('place le centre au milieu de l’image, et revient au même point', () => {
    const g = georef(crestet);
    const centre = toPixel(g, 45.0143, 4.652);
    expect(centre.x).toBeCloseTo(1200, 0);
    expect(centre.y).toBeCloseTo(1200, 0);
    const back = toLatLon(g, centre.x, centre.y);
    expect(back.lat).toBeCloseTo(45.0143, 6);
    expect(back.lon).toBeCloseTo(4.652, 6);
  });

  it('accepte les coins dans n’importe quel ordre', () => {
    const a = toWgs84(844000, 6433000);
    const b = toWgs84(845000, 6433600);
    expect(frameFromCorners(a, b)).toEqual(frameFromCorners(b, a));
    expect(frameFromCorners(a, b)).toMatchObject({ widthM: 1000, heightM: 600, resolution: 0.5 });
  });

  it('borne la taille de la zone et celle de l’image', () => {
    expect(frameProblem(makeFrame(0, 0, 150, 500))).toMatch('trop petite');
    expect(frameProblem(makeFrame(0, 0, 3500, 500))).toMatch('trop grande');
    expect(sizePx(makeFrame(0, 0, 3000, 3000)).width).toBe(3200);
    expect(inMetropolitanFrance({ lat: -21, lon: 55 })).toBe(false);
  });
});

describe('relief et végétation', () => {
  it('trace les courbes d’une pente', () => {
    const slope = grid(11, 5, (x) => 100 + x);
    expect(contourLevels(slope, 5)).toEqual([105]);
    const segments = contour(slope, 104.5);
    expect(segments).toHaveLength(4);
    expect(segments.every(([x0, , x1]) => x0 === 4.5 && x1 === 4.5)).toBe(true);
  });

  it('comble les trous avant de lisser', () => {
    const holed = grid(20, 20, (x, y) => (x === 3 && y === 3 ? NaN : 50));
    const result = smooth(holed, 3);
    expect(Math.max(...result.data)).toBeCloseTo(50, 3);
    expect(Math.min(...result.data)).toBeCloseTo(50, 3);
  });

  it('ignore un pixel isolé et garde un massif', () => {
    expect(mask(grid(9, 9, (x, y) => (x === 4 && y === 4 ? 10 : 0)), 2.5).some(Boolean)).toBe(false);
    expect(mask(grid(9, 9, (x) => (x < 5 ? 10 : 0)), 2.5)[4 * 9 + 2]).toBe(1);
  });
});
