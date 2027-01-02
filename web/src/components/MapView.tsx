// Fixed map, north up: pan and zoom by hand; it never rotates nor follows the
// phone.
import { t } from '../i18n';
import { Maximize, Minus, Plus } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';

interface Props {
  src: string;
  width: number;
  height: number;
  children?: ReactNode; // SVG, in image pixels
  onPick?: (x: number, y: number) => void;
  /** Area shown on opening (⤢ button: the whole map). */
  focus?: { x_px: number; y_px: number }[];
}

interface View {
  k: number;
  x: number;
  y: number;
}

export function MapView({ src, width, height, children, onPick, focus }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ k: 1, x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);

  /** Centres a rectangle of the image in the view. */
  const show = useCallback((left: number, top: number, w: number, h: number) => {
    const el = box.current;
    if (!el) return;
    const k = Math.min(el.clientWidth / w, el.clientHeight / h) || 1;
    setView({ k, x: el.clientWidth / 2 - (left + w / 2) * k, y: el.clientHeight / 2 - (top + h / 2) * k });
  }, []);

  const fit = useCallback(() => show(0, 0, width, height), [show, width, height]);

  // A string, so the view is not reframed on every timer render.
  const bounds = focus?.length
    ? [
        Math.min(...focus.map((p) => p.x_px)),
        Math.min(...focus.map((p) => p.y_px)),
        Math.max(...focus.map((p) => p.x_px)),
        Math.max(...focus.map((p) => p.y_px)),
      ].join()
    : '';

  useLayoutEffect(() => {
    if (!bounds) return fit();
    const [x0, y0, x1, y1] = bounds.split(',').map(Number);
    const margin = width * 0.05;
    show(x0 - margin, y0 - margin, x1 - x0 + 2 * margin, y1 - y0 + 2 * margin);
  }, [bounds, fit, show, width, src]);

  const local = (clientX: number, clientY: number) => {
    const r = box.current!.getBoundingClientRect();
    return { x: clientX - r.left, y: clientY - r.top };
  };

  const zoom = (factor: number, cx: number, cy: number) =>
    setView((v) => {
      const k = Math.min(8, Math.max(0.05, v.k * factor));
      const f = k / v.k;
      return { k, x: cx - (cx - v.x) * f, y: cy - (cy - v.y) * f };
    });

  const zoomCentre = (factor: number) =>
    zoom(factor, box.current!.clientWidth / 2, box.current!.clientHeight / 2);

  useEffect(() => {
    const el = box.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = local(e.clientX, e.clientY);
      zoom(Math.exp(-e.deltaY / 400), p.x, p.y);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);

  return (
    <div
      ref={box}
      className={`map${onPick ? ' pick' : ''}`}
      data-testid="map"
      onPointerDown={(e) => {
        if ((e.target as Element).closest('button')) return;
        box.current!.setPointerCapture(e.pointerId);
        if (pointers.current.size === 0) moved.current = 0;
        else moved.current = Infinity;
        pointers.current.set(e.pointerId, local(e.clientX, e.clientY));
      }}
      onPointerMove={(e) => {
        const before = pointers.current.get(e.pointerId);
        if (!before) return;
        const now = local(e.clientX, e.clientY);
        const others = [...pointers.current].filter(([id]) => id !== e.pointerId);
        pointers.current.set(e.pointerId, now);
        moved.current += Math.hypot(now.x - before.x, now.y - before.y);
        if (!others.length) {
          setView((v) => ({ ...v, x: v.x + now.x - before.x, y: v.y + now.y - before.y }));
          return;
        }
        const other = others[0][1];
        const d0 = Math.hypot(before.x - other.x, before.y - other.y);
        const d1 = Math.hypot(now.x - other.x, now.y - other.y);
        if (d0 > 0) zoom(d1 / d0, (now.x + other.x) / 2, (now.y + other.y) / 2);
      }}
      onPointerUp={(e) => {
        if (!pointers.current.delete(e.pointerId)) return;
        if (!onPick || moved.current > 8 || pointers.current.size) return;
        const p = local(e.clientX, e.clientY);
        const x = (p.x - view.x) / view.k;
        const y = (p.y - view.y) / view.k;
        if (x >= 0 && y >= 0 && x <= width && y <= height) onPick(x, y);
      }}
      onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
    >
      <div className="map-layer" style={{ width, height, transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
        <img src={src} width={width} height={height} alt={t.map.alt} draggable={false} />
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
          {children}
        </svg>
      </div>
      <div className="absolute top-2 right-2 grid gap-1.5">
        <Button type="button" variant="outline" size="icon" className="bg-card/95 shadow-sm" aria-label={t.map.zoomIn} onClick={() => zoomCentre(1.5)}><Plus aria-hidden /></Button>
        <Button type="button" variant="outline" size="icon" className="bg-card/95 shadow-sm" aria-label={t.map.zoomOut} onClick={() => zoomCentre(1 / 1.5)}><Minus aria-hidden /></Button>
        <Button type="button" variant="outline" size="icon" className="bg-card/95 shadow-sm" aria-label={t.map.whole} onClick={fit}><Maximize aria-hidden /></Button>
      </div>
    </div>
  );
}

/**
 * Address of an image held as a Blob. `id` says which image it is: a race read
 * again from the phone's storage brings a new Blob for the same map, which must
 * not get a new address, as the view would be reloaded and reframed. The URL
 * points to a copy in memory: on iPhone, a Blob backed by the storage can become
 * unreadable once the race is saved again, which leaves the map blank.
 */
export function useObjectUrl(blob: Blob | undefined, id: unknown = blob): string {
  const [url, setUrl] = useState('');
  const latest = useRef(blob);
  latest.current = blob;
  useEffect(() => {
    const source = latest.current;
    if (!source) return;
    let next = '';
    let cancelled = false;
    void source.arrayBuffer().then(
      (bytes) => new Blob([bytes], { type: source.type }),
      () => source,
    ).then((copy) => {
      if (cancelled) return;
      next = URL.createObjectURL(copy);
      setUrl(next);
    });
    return () => {
      cancelled = true;
      if (next) URL.revokeObjectURL(next);
    };
  }, [id]);
  return url;
}
