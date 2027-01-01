import type { Status } from '../lib/types';

/** In the order of a race's life. */
export const STATUS_COLORS: Record<Status, string> = {
  draft: '#7c3aed',
  open: '#1d4ed8',
  running: '#c2410c',
  finished: '#166534',
};
