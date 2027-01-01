// Data download from IGN: LiDAR HD and the BD TOPO vector database.
import { corners, type Frame, type LatLon } from './frame';
import type { Grid } from './terrain';

const IGN_WMS = 'https://data.geopf.fr/wms-r';
const IGN_WFS = 'https://data.geopf.fr/wfs/ows';
/** Most objects the IGN WFS returns at once. */
const PAGE_SIZE = 5000;
const TIMEOUT_MS = 120_000;

export type Kind = 'building' | 'road' | 'track' | 'path' | 'water' | 'stream' | 'barrier' | 'cemetery';

/** One object to draw. */
export interface Shape {
  kind: Kind;
  /** A single line, or the rings of a polygon: its outline then its holes. */
  rings: LatLon[][];
  /** Width of a road, in metres, when IGN knows it. */
  widthM?: number;
}

/** The parts of a BD TOPO GeoJSON feature used here. */
export interface Feature {
  geometry: { type: string; coordinates: unknown } | null;
  properties: {
    nature?: string | null;
    largeur_de_chaussee?: number | null;
    position_par_rapport_au_sol?: string | null;
    etat_de_l_objet?: string | null;
    fictif?: boolean | null;
  };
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

/** What to draw for a feature of each BD TOPO layer, or `null` to leave it out. */
const LAYERS: Record<string, (nature: string) => Kind | null> = {
  batiment: () => 'building',
  troncon_de_route: (nature) => {
    if (nature === 'Sentier' || nature === 'Escalier') return 'path';
    if (nature === 'Chemin' || nature === 'Route empierrée') return 'track';
    return nature === 'Bac ou liaison maritime' ? null : 'road';
  },
  troncon_hydrographique: () => 'stream',
  surface_hydrographique: () => 'water',
  construction_lineaire: (nature) => (nature.startsWith('Mur') ? 'barrier' : null),
  haie: () => 'barrier',
  cimetiere: () => 'cemetery',
};

export function toShapes(layer: string, features: Feature[]): Shape[] {
  return features.flatMap(({ geometry, properties }) => {
    const kind = LAYERS[layer](properties.nature ?? '');
    // Nothing to see in the field: planned, underground, or only there to connect a network.
    const hidden = properties.etat_de_l_objet === 'En projet' || properties.fictif || Number(properties.position_par_rapport_au_sol) < 0;
    if (!kind || !geometry || hidden) return [];
    // Bring lines, polygons and their "Multi" versions down to lists of rings.
    const { type, coordinates } = geometry;
    const single = type.startsWith('Multi') ? (coordinates as unknown[]) : [coordinates];
    return single.map((part) => {
      const rings = (type.endsWith('Polygon') ? part : [part]) as number[][][];
      return {
        kind,
        rings: rings.map((ring) => ring.map(([lon, lat]) => ({ lat, lon }))),
        widthM: properties.largeur_de_chaussee ?? undefined,
      };
    });
  });
}

async function fetchLayer(layer: string, bbox: string): Promise<Shape[]> {
  const features: Feature[] = [];
  let page: Feature[];
  do {
    const params = new URLSearchParams({
      SERVICE: 'WFS',
      VERSION: '2.0.0',
      REQUEST: 'GetFeature',
      TYPENAMES: `BDTOPO_V3:${layer}`,
      BBOX: bbox,
      OUTPUTFORMAT: 'application/json',
      COUNT: String(PAGE_SIZE),
      STARTINDEX: String(features.length),
      // A stable order, so that pages neither overlap nor leave gaps.
      SORTBY: 'cleabs',
    });
    const response = await fetch(`${IGN_WFS}?${params}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error('IGN is not responding. Try again in a minute.');
    page = ((await response.json()) as { features: Feature[] }).features;
    features.push(...page);
  } while (page.length === PAGE_SIZE);
  return toShapes(layer, features);
}

/** Buildings, roads, water and barriers within the extent. */
export async function fetchShapes(frame: Frame): Promise<Shape[]> {
  const points = corners(frame);
  const lats = points.map((p) => p.lat);
  const lons = points.map((p) => p.lon);
  const box = [Math.min(...lats), Math.min(...lons), Math.max(...lats), Math.max(...lons)].map((v) => v.toFixed(6)).join();
  const bbox = `${box},urn:ogc:def:crs:EPSG::4326`;
  const layers = await Promise.all(Object.keys(LAYERS).map((layer) => fetchLayer(layer, bbox)));
  return layers.flat();
}
