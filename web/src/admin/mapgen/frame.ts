// Map extent in Lambert-93 and georeferencing to pixels.
// Mirrors src/boussole/mapping/geo.py.
import proj4 from 'proj4';
import { georefFromAnchors } from '../../lib/geo';
import type { Georef } from '../../lib/types';

const L93 =
  '+proj=lcc +lat_0=46.5 +lon_0=3 +lat_1=49 +lat_2=44 +x_0=700000 +y_0=6600000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs';
const projection = proj4('WGS84', L93);

export const MIN_SIDE_M = 200;
export const MAX_SIDE_M = 3000;
/** Beyond this, some phones struggle to display the image. */
const MAX_PIXELS_PER_SIDE = 3200;

export interface LatLon {
  lat: number;
  lon: number;
}

/** Grid-north rectangle in Lambert-93, rendered at a given resolution. */
export interface Frame {
  xmin: number;
  ymin: number;
  widthM: number;
  heightM: number;
  /** Metres per pixel. */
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

/** Rectangle with two opposite corners picked on the base map. */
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

/** Why this rectangle is not suitable, or `null`. */
export function frameProblem({ widthM, heightM }: Frame): string | null {
  if (Math.min(widthM, heightM) < MIN_SIDE_M) return `Area too small: each side must be at least ${MIN_SIDE_M} m.`;
  if (Math.max(widthM, heightM) > MAX_SIDE_M) return `Area too large: each side must be at most ${MAX_SIDE_M / 1000} km.`;
  return null;
}

export function sizePx(f: Frame): { width: number; height: number } {
  return { width: Math.round(f.widthM / f.resolution), height: Math.round(f.heightM / f.resolution) };
}

export function pixel(f: Frame, point: LatLon): [number, number] {
  const [x, y] = toL93(point);
  return [(x - f.xmin) / f.resolution, (f.ymin + f.heightM - y) / f.resolution];
}

/** Corners in order: bottom left, bottom right, top right, top left. */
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

/** Angle in radians between true north and grid north, as seen in the image. */
export function northTilt(f: Frame): number {
  const centre = toWgs84(f.xmin + f.widthM / 2, f.ymin + f.heightM / 2);
  const [x0, y0] = toL93(centre);
  const [x1, y1] = toL93({ lat: centre.lat + 0.001, lon: centre.lon });
  return Math.atan2(x1 - x0, y1 - y0);
}
