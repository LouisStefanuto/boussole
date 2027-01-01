import { serverMessage } from '../i18n';
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const configured = Boolean(url && key);

// Two clients: the team phone's anonymous session and the admin's do not
// overwrite each other when the same browser serves both.
export const supabase = createClient(url || 'http://localhost', key || 'missing', {
  auth: { storageKey: 'boussole-team' },
});
export const adminClient = createClient(url || 'http://localhost', key || 'missing', {
  auth: { storageKey: 'boussole-admin' },
});

export function check<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(serverMessage(result.error.message));
  return result.data;
}
