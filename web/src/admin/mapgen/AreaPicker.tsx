// Area selection: search for a place, then two corners on the IGN map.
import { t } from '../../i18n';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Search } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { corners, frameFromCorners, type LatLon } from './frame';

const TILES =
  'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&FORMAT=image/png&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}';
const SEARCH = 'https://data.geopf.fr/geocodage/search';

interface Place {
  label: string;
  lat: number;
  lon: number;
}

export function AreaPicker({ initial, points, onChange }: {
  initial?: LatLon;
  points: LatLon[];
  onChange: (points: LatLon[]) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map>(null);
  const layer = useRef<L.LayerGroup>(null);
  const latest = useRef({ points, onChange });
  latest.current = { points, onChange };
  const [places, setPlaces] = useState<Place[]>([]);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const m = L.map(box.current!).setView(initial ? [initial.lat, initial.lon] : [46.6, 2.5], initial ? 15 : 6);
    L.tileLayer(TILES, { maxZoom: 19, attribution: 'Plan IGN © IGN' }).addTo(m);
    L.control.scale({ imperial: false }).addTo(m);
    m.on('click', (e) => {
      const { points, onChange } = latest.current;
      if (points.length < 2) onChange([...points, { lat: e.latlng.lat, lon: e.latlng.lng }]);
    });
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    return () => {
      m.remove();
    };
    // The initial view only matters when opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const group = layer.current!;
    group.clearLayers();
    points.forEach((p, i) => {
      L.marker([p.lat, p.lon], {
        draggable: true,
        title: t.generator.corner(i + 1),
        icon: L.divIcon({ className: 'corner', iconSize: [20, 20] }),
      })
        .on('dragend', (e) => {
          const { lat, lng } = (e.target as L.Marker).getLatLng();
          latest.current.onChange(latest.current.points.map((q, j) => (j === i ? { lat, lon: lng } : q)));
        })
        .addTo(group);
    });
    // The rectangle actually generated: grid north, slightly tilted here.
    if (points.length === 2) {
      L.polygon(corners(frameFromCorners(points[0], points[1])).map((c) => [c.lat, c.lon]), {
        color: '#c2410c',
        interactive: false,
      }).addTo(group);
    }
  }, [points]);

  const search = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const query = String(new FormData(e.currentTarget).get('place')).trim();
    if (query.length < 3) return setMessage(t.generator.minCharacters);
    setMessage('');
    try {
      const response = await fetch(`${SEARCH}?${new URLSearchParams({ q: query, limit: '5' })}`);
      const { features } = (await response.json()) as {
        features: { properties: { label: string; context?: string }; geometry: { coordinates: [number, number] } }[];
      };
      setPlaces(features.map((f) => ({
        label: [f.properties.label, f.properties.context].filter(Boolean).join(' · '),
        lon: f.geometry.coordinates[0],
        lat: f.geometry.coordinates[1],
      })));
      if (!features.length) setMessage(t.generator.noPlace);
    } catch {
      setMessage(t.generator.searchDown);
    }
  };

  const go = (place: Place) => {
    setPlaces([]);
    map.current!.setView([place.lat, place.lon], 16);
  };

  return (
    <div className="grid gap-2">
      <form onSubmit={search} className="flex gap-2">
        <Input name="place" aria-label={t.generator.place} placeholder={t.generator.placeholder} autoComplete="off" />
        <Button type="submit" variant="secondary"><Search aria-hidden /> {t.generator.search}</Button>
      </form>
      {message && <p className="text-sm text-muted-foreground">{message}</p>}
      {places.length > 0 && (
        <ul className="grid gap-1">
          {places.map((p) => (
            <li key={`${p.lat},${p.lon}`}>
              <Button type="button" variant="outline" size="sm" className="h-auto w-full justify-start py-2 text-left whitespace-normal" onClick={() => go(p)}>
                {p.label}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div ref={box} className="area-picker" data-testid="area-picker" />
    </div>
  );
}
