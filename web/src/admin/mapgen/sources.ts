// Data download: IGN LiDAR HD and OpenStreetMap.
import { corners, type Frame } from './frame';
import type { Grid } from './terrain';

const IGN_WMS = 'https://data.geopf.fr/wms-r';
/** Public Overpass servers, tried in order: each one is regularly down or overloaded. */
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const TIMEOUT_MS = 120_000;

export interface Element {
  tags?: Record<string, string>;
  geometry?: { lat: number; lon: number }[];
}

/** Elevation (`MNT`) or height of vegetation and buildings (`MNH`), at 1 m. */
export async function fetchElevation(frame: Frame, model: 'MNT' | 'MNH'): Promise<Grid> {
  const cols = Math.round(frame.widthM);
  const rows = Math.round(frame.heightM);
  const params = new URLSearchParams({
    SERVICE: 'WMS',
    VERSION: '1.3.0',
    REQUEST: 'GetMap',
    LAYERS: `IGNF_LIDAR-HD_${model}_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93`,
    STYLES: '',
    // Raw 32-bit numbers: nothing to decode.
    FORMAT: 'image/x-bil;bits=32',
    CRS: 'EPSG:2154',
    BBOX: [frame.xmin, frame.ymin, frame.xmin + frame.widthM, frame.ymin + frame.heightM].join(),
    WIDTH: String(cols),
    HEIGHT: String(rows),
  });
  const response = await fetch(`${IGN_WMS}?${params}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  const buffer = await response.arrayBuffer();
  if (!response.ok || buffer.byteLength !== cols * rows * 4) throw new Error('Unexpected response from IGN.');
  const data = new Float32Array(buffer).map((v) => (v < -1000 ? NaN : v));
  if (data.every(Number.isNaN)) throw new Error('No LiDAR HD for this area.');
  return { data, cols, rows };
}

/** Buildings, paths, water and barriers within the extent. */
export async function fetchOsm(frame: Frame): Promise<Element[]> {
  const points = corners(frame);
  const lats = points.map((p) => p.lat);
  const lons = points.map((p) => p.lon);
  const bbox = [Math.min(...lats), Math.min(...lons), Math.max(...lats), Math.max(...lons)].map((v) => v.toFixed(6)).join();
  const query = `[out:json][timeout:90];
(way[building](${bbox}); way[highway](${bbox}); way[barrier](${bbox});
 way[waterway](${bbox}); way[natural=water](${bbox}); way[landuse=cemetery](${bbox}););
out geom;`;
  for (const server of OVERPASS) {
    try {
      const response = await fetch(server, {
        method: 'POST',
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.ok) return ((await response.json()) as { elements: Element[] }).elements;
    } catch {
      // Unreachable, too slow or unreadable answer: try the next one.
    }
  }
  throw new Error('OpenStreetMap is not responding (servers busy). Try again in a minute.');
}
