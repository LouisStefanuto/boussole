// Dessin de la carte, avec les couleurs habituelles de la course d'orientation.
// Reprend src/boussole/mapping/render.py.
//
// Jaune : terrain découvert. Blanc : bois. Vert clair : végétation basse.
// Brun : courbes et routes. Noir : bâti, chemins, murs. Bleu : eau.
import { northTilt, pixel, sizePx, type Frame } from './frame';
import type { Element } from './sources';
import { contour, contourLevels, mask, smooth, type Grid } from './terrain';

const YELLOW = '#ffdd9a';
const WHITE = '#ffffff';
const LIGHT_GREEN = '#c6e7b4';
const BROWN = '#bf6524';
const ROAD = '#ebbe91';
const BLACK = '#141414';
const BUILDING = '#4b4b4b';
const BLUE = '#0091d7';
const NORTH = '#3c5a96';

const LOW_VEGETATION_M = 0.8;
const CANOPY_M = 2.5;
const ATTRIBUTION = '© contributeurs OpenStreetMap (ODbL) · LiDAR HD © IGN (Licence Ouverte)';

// Largeur en mètres des routes ; les autres voies sont des sentiers.
const ROADS: Record<string, number> = {
  motorway: 10, trunk: 9, primary: 8, secondary: 7, tertiary: 6,
  unclassified: 4.5, residential: 4.5, living_street: 4, pedestrian: 4, service: 3,
};
const BARRIERS = new Set(['wall', 'retaining_wall', 'city_wall', 'fence', 'hedge']);

type Point = [number, number];

export interface MapOptions {
  title: string;
  scale: number;
  /** Équidistance des courbes, en mètres. */
  interval: number;
}

export function render(frame: Frame, ground: Grid, height: Grid, elements: Element[], options: MapOptions): HTMLCanvasElement {
  const size = sizePx(frame);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d')!;
  const metres = (value: number) => Math.max(1, value / frame.resolution);

  const path = (points: Point[]) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  };
  const line = (points: Point[], colour: string, width: number, dash: number[] = []) => {
    path(points);
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  const polygon = (points: Point[], colour: string) => {
    path(points);
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
    ctx.strokeStyle = BLACK;
    ctx.lineWidth = 1;
    ctx.stroke();
  };

  drawVegetation(ctx, height, size);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Courbes de niveau ; une maîtresse toutes les cinq.
  const terrain = smooth(ground, 3);
  const [sx, sy] = [size.width / (terrain.cols - 1), size.height / (terrain.rows - 1)];
  for (const level of contourLevels(terrain, options.interval)) {
    const index = Math.round(level / options.interval) % 5 === 0;
    ctx.beginPath();
    for (const [x0, y0, x1, y1] of contour(terrain, level)) {
      ctx.moveTo(x0 * sx, y0 * sy);
      ctx.lineTo(x1 * sx, y1 * sy);
    }
    ctx.strokeStyle = BROWN;
    ctx.lineWidth = metres(index ? 1.6 : 0.8);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';

  const shapes = elements
    .map((e) => ({ tags: e.tags ?? {}, points: (e.geometry ?? []).map((p) => pixel(frame, p)) }))
    .filter((s) => s.points.length > 1);

  for (const { tags, points } of shapes) {
    if (tags.natural === 'water' && points.length > 2) polygon(points, BLUE);
    else if (tags.waterway) line(points, BLUE, metres(2));
    else if (tags.landuse === 'cemetery') line(points, BLACK, metres(1));
  }

  const roads = shapes.filter((s) => s.tags.highway in ROADS);
  for (const { tags, points } of roads) line(points, BLACK, metres(ROADS[tags.highway] + 1.4));
  for (const { tags, points } of roads) line(points, ROAD, metres(ROADS[tags.highway]));

  for (const { tags, points } of shapes) {
    const { highway, barrier } = tags;
    if (highway && !(highway in ROADS) && highway !== 'proposed') {
      line(points, BLACK, metres(1.4), [(highway === 'track' ? 8 : 3.5) / frame.resolution, 1.5 / frame.resolution]);
    } else if (BARRIERS.has(barrier)) line(points, BLACK, metres(1));
  }

  for (const { tags, points } of shapes) {
    if (tags.building && points.length > 2) polygon(points, BUILDING);
  }

  // Lignes du nord géographique, tous les 250 m.
  const shift = Math.tan(northTilt(frame)) * size.height;
  const spacing = 250 / frame.resolution;
  const arrow = 12 * metres(0.6);
  for (let x = spacing / 2; x < size.width; x += spacing) {
    const top: Point = [x + shift / 2, 0];
    line([[x - shift / 2, size.height], top], NORTH, metres(0.6));
    polygon([top, [top[0] - arrow / 3, arrow], [top[0] + arrow / 3, arrow]], NORTH);
  }

  drawLegend(ctx, frame, size, options);
  return canvas;
}

function drawVegetation(ctx: CanvasRenderingContext2D, grid: Grid, size: { width: number; height: number }) {
  ctx.fillStyle = YELLOW;
  ctx.fillRect(0, 0, size.width, size.height);
  for (const [threshold, colour] of [[LOW_VEGETATION_M, LIGHT_GREEN], [CANOPY_M, WHITE]] as const) {
    const layer = document.createElement('canvas');
    layer.width = grid.cols;
    layer.height = grid.rows;
    const g = layer.getContext('2d')!;
    const image = g.createImageData(grid.cols, grid.rows);
    const rgb = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));
    mask(grid, threshold).forEach((on, i) => on && image.data.set([...rgb, 255], i * 4));
    g.putImageData(image, 0, 0);
    ctx.drawImage(layer, 0, 0, size.width, size.height);
  }
}

function drawLegend(ctx: CanvasRenderingContext2D, frame: Frame, size: { width: number; height: number }, { title, scale, interval }: MapOptions) {
  const unit = Math.max(10, Math.floor(size.width / 90));
  const head = `${title} · 1:${scale} · courbes : ${interval} m · nord en haut`;
  const bar = 100 / frame.resolution;
  const big = `${unit * 1.4}px system-ui, sans-serif`;
  const small = `${unit}px system-ui, sans-serif`;
  ctx.font = big;
  const headWidth = ctx.measureText(head).width;
  ctx.font = small;
  const width = Math.max(headWidth, ctx.measureText(ATTRIBUTION).width, bar) + 2 * unit;
  const top = size.height - unit * 7;

  ctx.fillStyle = WHITE;
  ctx.fillRect(0, top, width, size.height - top);
  ctx.strokeStyle = BLACK;
  ctx.lineWidth = 2;
  ctx.strokeRect(0, top, width, size.height - top);

  const y = top + unit * 3.2;
  ctx.beginPath();
  ctx.moveTo(unit, y);
  ctx.lineTo(unit + bar, y);
  for (const x of [unit, unit + bar / 2, unit + bar]) {
    ctx.moveTo(x, y - unit / 2);
    ctx.lineTo(x, y + unit / 2);
  }
  ctx.stroke();

  ctx.fillStyle = BLACK;
  ctx.textBaseline = 'top';
  ctx.font = big;
  ctx.fillText(head, unit, top + unit * 0.5);
  ctx.font = small;
  ctx.fillText('100 m', unit * 1.6 + bar, y - unit * 0.6);
  ctx.fillText(ATTRIBUTION, unit, top + unit * 4.8);
}
