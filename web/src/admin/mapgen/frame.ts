// Emprise de la carte en Lambert-93 et géoréférencement vers les pixels.
// Reprend src/boussole/mapping/geo.py.
import proj4 from 'proj4';
import { georefFromAnchors } from '../../lib/geo';
import type { Georef } from '../../lib/types';

const L93 =
  '+proj=lcc +lat_0=46.5 +lon_0=3 +lat_1=49 +lat_2=44 +x_0=700000 +y_0=6600000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs';
const projection = proj4('WGS84', L93);

export const MIN_SIDE_M = 200;
export const MAX_SIDE_M = 3000;
/** Au-delà, certains téléphones peinent à afficher l'image. */
const MAX_PIXELS_PER_SIDE = 3200;

export interface LatLon {
  lat: number;
  lon: number;
}

/** Rectangle nord-grille en Lambert-93, rendu à une résolution donnée. */
export interface Frame {
  xmin: number;
  ymin: number;
  widthM: number;
  heightM: number;
  /** Mètres par pixel. */
  resolution: number;
}

export function toL93({ lat, lon }: LatLon): [number, number] {
  return projection.forward([lon, lat]) as [number, number];
}

export function toWgs84(x: number, y: number): LatLon {
  const [lon, lat] = projection.inverse([x, y]);
  return { lat, lon };
}

export function inMetropolitanFrance({ lat, lon }: LatLon): boolean {
  return lat > 41 && lat < 51.5 && lon > -5.5 && lon < 9.8;
}

export function makeFrame(xmin: number, ymin: number, widthM: number, heightM: number): Frame {
  const resolution = Math.max(0.5, Math.max(widthM, heightM) / MAX_PIXELS_PER_SIDE);
  return { xmin, ymin, widthM, heightM, resolution };
}

/** Rectangle dont deux coins opposés ont été choisis sur le fond de plan. */
export function frameFromCorners(a: LatLon, b: LatLon): Frame {
  const [ax, ay] = toL93(a);
  const [bx, by] = toL93(b);
  return makeFrame(
    Math.round(Math.min(ax, bx)),
    Math.round(Math.min(ay, by)),
    Math.round(Math.abs(bx - ax)),
    Math.round(Math.abs(by - ay)),
  );
}

/** Pourquoi ce rectangle ne convient pas, ou `null`. */
export function frameProblem({ widthM, heightM }: Frame): string | null {
  if (Math.min(widthM, heightM) < MIN_SIDE_M) return `Zone trop petite : au moins ${MIN_SIDE_M} m de côté.`;
  if (Math.max(widthM, heightM) > MAX_SIDE_M) return `Zone trop grande : au plus ${MAX_SIDE_M / 1000} km de côté.`;
  return null;
}

export function sizePx(f: Frame): { width: number; height: number } {
  return { width: Math.round(f.widthM / f.resolution), height: Math.round(f.heightM / f.resolution) };
}

export function pixel(f: Frame, point: LatLon): [number, number] {
  const [x, y] = toL93(point);
  return [(x - f.xmin) / f.resolution, (f.ymin + f.heightM - y) / f.resolution];
}

/** Coins dans l'ordre : bas gauche, bas droit, haut droit, haut gauche. */
export function corners(f: Frame): LatLon[] {
  const [x1, y1] = [f.xmin + f.widthM, f.ymin + f.heightM];
  return [toWgs84(f.xmin, f.ymin), toWgs84(x1, f.ymin), toWgs84(x1, y1), toWgs84(f.xmin, y1)];
}

export function georef(f: Frame): Georef {
  const { width, height } = sizePx(f);
  const [bottomLeft, bottomRight, , topLeft] = corners(f);
  return georefFromAnchors([
    { x: 0, y: height, ...bottomLeft },
    { x: width, y: height, ...bottomRight },
    { x: 0, y: 0, ...topLeft },
  ]);
}

/** Angle en radians entre le nord géographique et le nord de la grille, vu dans l'image. */
export function northTilt(f: Frame): number {
  const centre = toWgs84(f.xmin + f.widthM / 2, f.ymin + f.heightM / 2);
  const [x0, y0] = toL93(centre);
  const [x1, y1] = toL93({ lat: centre.lat + 0.001, lon: centre.lon });
  return Math.atan2(x1 - x0, y1 - y0);
}
