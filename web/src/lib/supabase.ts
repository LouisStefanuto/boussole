import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const configured = Boolean(url && key);

// Deux clients : la session anonyme du téléphone d'équipe et celle de l'admin
// ne s'écrasent pas quand le même navigateur sert aux deux.
export const supabase = createClient(url || 'http://localhost', key || 'missing', {
  auth: { storageKey: 'boussole-team' },
});
export const adminClient = createClient(url || 'http://localhost', key || 'missing', {
  auth: { storageKey: 'boussole-admin' },
});

export function check<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}
