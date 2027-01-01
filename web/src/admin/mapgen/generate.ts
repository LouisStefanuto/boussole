import { georef, sizePx, type Frame } from './frame';
import { render, type MapOptions } from './render';
import { fetchElevation, fetchShapes } from './sources';

export async function generateMap(frame: Frame, options: MapOptions, progress: (step: string) => void) {
  progress('Downloading terrain, vegetation and paths…');
  const [ground, height, shapes] = await Promise.all([
    fetchElevation(frame, 'MNT'),
    fetchElevation(frame, 'MNH'),
    fetchShapes(frame),
  ]);
  progress('Drawing the map…');
  // Let the message show before computing.
  await new Promise((resolve) => setTimeout(resolve, 50));
  const canvas = render(frame, ground, height, shapes, options);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('The browser could not create the image. Make the area smaller.');
  return { file: new File([blob], 'map.png', { type: 'image/png' }), ...sizePx(frame), scale: options.scale, georef: georef(frame) };
}

export type GeneratedMap = Awaited<ReturnType<typeof generateMap>>;
