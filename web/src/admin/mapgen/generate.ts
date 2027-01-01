import { georef, sizePx, type Frame } from './frame';
import { render, type MapOptions } from './render';
import { fetchElevation, fetchOsm } from './sources';

export async function generateMap(frame: Frame, options: MapOptions, progress: (step: string) => void) {
  progress('Téléchargement du relief, de la végétation et des chemins…');
  const [ground, height, elements] = await Promise.all([
    fetchElevation(frame, 'MNT'),
    fetchElevation(frame, 'MNH'),
    fetchOsm(frame),
  ]);
  progress('Dessin de la carte…');
  // Laisse le message s'afficher avant le calcul.
  await new Promise((resolve) => setTimeout(resolve, 50));
  const canvas = render(frame, ground, height, elements, options);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Le navigateur n’a pas pu créer l’image. Réduis la zone.');
  return { file: new File([blob], 'map.png', { type: 'image/png' }), ...sizePx(frame), scale: options.scale, georef: georef(frame) };
}

export type GeneratedMap = Awaited<ReturnType<typeof generateMap>>;
