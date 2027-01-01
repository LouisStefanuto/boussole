// Course symbols in purple: start triangle, circles with the control number,
// double finish circle, legs linking them in order.
import { t } from '../i18n';
import { cn } from 'cn';
import { Flag, Triangle } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { metersPerPixel } from '../lib/geo';
import type { Control, MapInfo } from '../lib/types';

export const PURPLE = '#a4238f';

/** Size in image pixels of one millimetre on the printed map. */
export const mmToPx = (map: MapInfo) => map.scale / 1000 / metersPerPixel(map.georef);

export function CourseOverlay({ map, controls }: { map: MapInfo; controls: Control[] }) {
  const mm = mmToPx(map);
  const r = 3 * mm;
  const stroke = 0.5 * mm;
  return (
    <g fill="none" stroke={PURPLE} strokeWidth={stroke}>
      {controls.slice(1).map((c, i) => {
        const a = controls[i];
        const length = Math.hypot(c.x_px - a.x_px, c.y_px - a.y_px);
        const gap = r * 1.15;
        if (length <= 2 * gap) return null;
        const ux = (c.x_px - a.x_px) / length;
        const uy = (c.y_px - a.y_px) / length;
        return (
          <line key={c.id} x1={a.x_px + ux * gap} y1={a.y_px + uy * gap} x2={c.x_px - ux * gap} y2={c.y_px - uy * gap} />
        );
      })}
      {controls.map((c, i) => (
        <ControlSymbol key={c.id} control={c} mm={mm} towards={controls[i + 1]} label={c.kind === 'control' ? String(c.number) : ''} />
      ))}
    </g>
  );
}

export function ControlSymbol({ control: c, mm, towards, label }: {
  control: Control;
  mm: number;
  towards?: Control;
  label?: string;
}) {
  const r = 3 * mm;
  const angle = towards ? Math.atan2(towards.y_px - c.y_px, towards.x_px - c.x_px) : -Math.PI / 2;
  const corners = [0, 1, 2]
    .map((i) => angle + (i * 2 * Math.PI) / 3)
    .map((a) => `${c.x_px + 4 * mm * Math.cos(a)},${c.y_px + 4 * mm * Math.sin(a)}`)
    .join(' ');
  return (
    <g fill="none" stroke={PURPLE} strokeWidth={0.5 * mm}>
      {c.kind === 'start' && <polygon points={corners} />}
      {c.kind === 'control' && <circle cx={c.x_px} cy={c.y_px} r={r} />}
      {c.kind === 'finish' && (
        <>
          <circle cx={c.x_px} cy={c.y_px} r={r} />
          <circle cx={c.x_px} cy={c.y_px} r={r * 0.65} />
        </>
      )}
      {label && (
        <text x={c.x_px + r * 1.1} y={c.y_px - r * 0.7} fontSize={5 * mm} fontWeight="700" fill={PURPLE}
          stroke="#fff" strokeWidth={0.8 * mm} paintOrder="stroke">
          {label}
        </text>
      )}
    </g>
  );
}

export function Definitions({ controls, done }: { controls: Control[]; done?: Set<string> }) {
  return (
    <Table>
      <TableHeader>
        <TableRow><TableHead className="w-16">{t.definitions.control}</TableHead><TableHead>{t.definitions.description}</TableHead></TableRow>
      </TableHeader>
      <TableBody>
        {controls.map((c) => (
          <TableRow key={c.id} className={cn(done?.has(c.id) && 'opacity-40')}>
            <TableCell className="font-semibold tabular-nums">
              {c.kind === 'start' ? <Triangle aria-label={t.kinds.start} className="size-4" />
                : c.kind === 'finish' ? <Flag aria-label={t.kinds.finish} className="size-4" />
                : c.number}
            </TableCell>
            <TableCell className="whitespace-normal">{c.description}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
