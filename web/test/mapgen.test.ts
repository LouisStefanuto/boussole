import { describe, expect, it } from 'vitest';
import { frameFromCorners, frameProblem, georef, inMetropolitanFrance, makeFrame, sizePx, toL93, toWgs84 } from '../src/admin/mapgen/frame';
import { toShapes } from '../src/admin/mapgen/sources';
import { contour, contourLevels, mask, smooth } from '../src/admin/mapgen/terrain';
import { toLatLon, toPixel } from '../src/lib/geo';

const grid = (cols: number, rows: number, value: (x: number, y: number) => number) => ({
  data: Float32Array.from({ length: cols * rows }, (_, i) => value(i % cols, Math.floor(i / cols))),
  cols,
  rows,
});

describe('extent', () => {
  // Values from `make map` (src/boussole/mapping/geo.py): Le Crestet map.
  const [x, y] = toL93({ lat: 45.0143, lon: 4.652 });
  const crestet = makeFrame(x - 600, y - 600, 1200, 1200);

  it('gives the same georeferencing as `boussole map`', () => {
    const g = georef(crestet);
    expect(sizePx(crestet)).toEqual({ width: 2400, height: 2400 });
    expect(g.origin[0]).toBeCloseTo(45.00901166, 6);
    expect(g.origin[1]).toBeCloseTo(4.64422685, 6);
    expect(g.x[0]).toBeCloseTo(157539.5, 0);
    expect(g.y[1]).toBeCloseTo(-222080.3, 0);
  });

  it('puts the centre in the middle of the image, and maps back to the same point', () => {
    const g = georef(crestet);
    const centre = toPixel(g, 45.0143, 4.652);
    expect(centre.x).toBeCloseTo(1200, 0);
    expect(centre.y).toBeCloseTo(1200, 0);
    const back = toLatLon(g, centre.x, centre.y);
    expect(back.lat).toBeCloseTo(45.0143, 6);
    expect(back.lon).toBeCloseTo(4.652, 6);
  });

  it('accepts the corners in any order', () => {
    const a = toWgs84(844000, 6433000);
    const b = toWgs84(845000, 6433600);
    expect(frameFromCorners(a, b)).toEqual(frameFromCorners(b, a));
    expect(frameFromCorners(a, b)).toMatchObject({ widthM: 1000, heightM: 600, resolution: 0.5 });
  });

  it('limits the area size and the image size', () => {
    expect(frameProblem(makeFrame(0, 0, 150, 500))).toMatch('trop petite');
    expect(frameProblem(makeFrame(0, 0, 3500, 500))).toMatch('trop grande');
    expect(sizePx(makeFrame(0, 0, 3000, 3000)).width).toBe(3200);
    expect(inMetropolitanFrance({ lat: -21, lon: 55 })).toBe(false);
  });
});

describe('terrain and vegetation', () => {
  it('draws the contours of a slope', () => {
    const slope = grid(11, 5, (x) => 100 + x);
    expect(contourLevels(slope, 5)).toEqual([105]);
    const segments = contour(slope, 104.5);
    expect(segments).toHaveLength(4);
    expect(segments.every(([x0, , x1]) => x0 === 4.5 && x1 === 4.5)).toBe(true);
  });

  it('fills holes before smoothing', () => {
    const holed = grid(20, 20, (x, y) => (x === 3 && y === 3 ? NaN : 50));
    const result = smooth(holed, 3);
    expect(Math.max(...result.data)).toBeCloseTo(50, 3);
    expect(Math.min(...result.data)).toBeCloseTo(50, 3);
  });

  it('ignores an isolated pixel and keeps a thicket', () => {
    expect(mask(grid(9, 9, (x, y) => (x === 4 && y === 4 ? 10 : 0)), 2.5).some(Boolean)).toBe(false);
    expect(mask(grid(9, 9, (x) => (x < 5 ? 10 : 0)), 2.5)[4 * 9 + 2]).toBe(1);
  });
});

describe('BD TOPO', () => {
  const line = { type: 'LineString', coordinates: [[4.65, 45.01, 300], [4.66, 45.02, 310]] };

  it('tells paths from tracks and roads, and drops what cannot be seen', () => {
    const road = (properties: object) => ({ geometry: line, properties });
    const shapes = toShapes('troncon_de_route', [
      road({ nature: 'Sentier' }),
      road({ nature: 'Route empierrée' }),
      road({ nature: 'Route à 1 chaussée', largeur_de_chaussee: 7 }),
      road({ nature: 'Route à 1 chaussée', position_par_rapport_au_sol: '-1' }),
      road({ nature: 'Route à 1 chaussée', etat_de_l_objet: 'En projet' }),
    ]);
    expect(shapes.map((s) => s.kind)).toEqual(['path', 'track', 'road']);
    expect(shapes[2].widthM).toBe(7);
    expect(shapes[0].rings).toEqual([[{ lat: 45.01, lon: 4.65 }, { lat: 45.02, lon: 4.66 }]]);
  });

  it('keeps one shape per polygon, with its holes', () => {
    const ring = [[4.65, 45.01], [4.66, 45.01], [4.66, 45.02], [4.65, 45.01]];
    const geometry = { type: 'MultiPolygon', coordinates: [[ring, ring], [ring]] };
    const shapes = toShapes('batiment', [{ geometry, properties: {} }]);
    expect(shapes.map((s) => s.rings.length)).toEqual([2, 1]);
  });
});
