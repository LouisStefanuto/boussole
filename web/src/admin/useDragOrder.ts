// Reordering a list by drag and drop. Pointer events rather than HTML drag and
// drop, which does not work on touch screens.
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

/** Distance from the top or bottom of the window where the page scrolls. */
const EDGE = 60;

/**
 * `list` identifies the list shown. Its items are the direct children of one
 * element, each with a `data-id` and calling `start` on pointer down.
 */
export function useDragOrder(list: string, ids: string[], save: (ids: string[]) => Promise<unknown>) {
  // Order shown while dragging, then until the saved one is reloaded.
  const [state, setState] = useState<{ list: string; ids: string[]; dragged?: string } | null>(null);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  const shown = state?.list === list ? state : null;

  const start = (id: string, e: ReactPointerEvent<HTMLElement>) => {
    // One drag at a time, and not before the previous one is saved.
    if (state || e.button !== 0) return;
    e.preventDefault(); // no text selection
    const parent = e.currentTarget.closest('[data-id]')!.parentElement!;
    const pointer = e.pointerId;
    let y = e.clientY;
    let order = ids;
    let frame = 0;

    const place = () => {
      const index = [...parent.children].filter((row) => {
        const { top, height } = row.getBoundingClientRect();
        return (row as HTMLElement).dataset.id !== id && top + height / 2 < y;
      }).length;
      const next = order.filter((x) => x !== id).toSpliced(index, 0, id);
      if (next.join() === order.join()) return;
      order = next;
      setState({ list, ids: order, dragged: id });
    };

    const scroll = () => {
      const beyond = Math.min(0, y - EDGE) + Math.max(0, y - (window.innerHeight - EDGE));
      if (beyond) window.scrollBy(0, beyond / 4);
      place();
      frame = requestAnimationFrame(scroll);
    };

    const move = (event: PointerEvent) => {
      if (event.pointerId === pointer) y = event.clientY;
    };
    const end = (drop: boolean) => {
      stop.current?.();
      stop.current = null;
      if (!drop || order.join() === ids.join()) return setState(null);
      setState({ list, ids: order });
      void save(order).finally(() => setState(null));
    };
    const up = (event: PointerEvent) => {
      if (event.pointerId !== pointer) return;
      y = event.clientY;
      place();
      end(true);
    };
    const cancel = (event: PointerEvent) => {
      if (event.pointerId === pointer) end(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') end(false);
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', escape);
    stop.current = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', escape);
    };
    setState({ list, ids: order, dragged: id });
    frame = requestAnimationFrame(scroll);
  };

  return { ids: shown?.ids ?? ids, dragged: shown?.dragged, start };
}
