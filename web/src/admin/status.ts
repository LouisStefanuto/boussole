import type { Status } from '../lib/types';

export const STATUS: Record<Status, string> = {
  draft: 'Draft',
  open: 'Registration open',
  running: 'Race in progress',
  finished: 'Finished',
};
