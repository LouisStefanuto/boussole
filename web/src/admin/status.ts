import type { Status } from '../lib/types';

export const STATUS: Record<Status, string> = {
  draft: 'Brouillon',
  open: 'Inscriptions ouvertes',
  running: 'Course en cours',
  finished: 'Terminée',
};
