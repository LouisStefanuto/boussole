// Liaison entre le stockage local du téléphone et Supabase.
import { mergePunches } from './race';
import * as store from './store';
import { check, supabase } from './supabase';
import { flush } from './sync';
import type { Bundle, Control, LeaderboardRow, MapInfo, RaceEvent, Team } from './types';

export async function ensureSession(): Promise<void> {
  const { data, error } = await supabase.auth.getSession();
  // Une erreur passagère ne doit pas créer une nouvelle identité : le téléphone
  // perdrait son équipe.
  if (error) throw new Error(error.message);
  if (!data.session) check(await supabase.auth.signInAnonymously());
}

/** Nom de la course correspondant au code. */
export async function findRace(invite: string): Promise<string> {
  await ensureSession();
  const name = check(await supabase.rpc('race_name', { p_invite: invite })) as string | null;
  if (!name) throw new Error('Code de course inconnu.');
  return name;
}

export async function createTeam(invite: string, name: string, members: string[]): Promise<Team> {
  await ensureSession();
  return check(
    await supabase.rpc('create_team', { p_invite: invite, p_name: name, p_members: members }),
  ) as Team;
}

export async function joinTeam(invite: string, joinCode: string): Promise<Team> {
  await ensureSession();
  return check(await supabase.rpc('join_team', { p_invite: invite, p_join_code: joinCode })) as Team;
}

export async function myTeams(): Promise<Team[]> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) return [];
  // Filtre explicite : un admin connecté ici verrait sinon toutes les équipes.
  return check(
    await supabase.from('teams').select('*').eq('device_user_id', data.session.user.id),
  ) as Team[];
}

export type Download =
  | { ready: true }
  | { ready: false; reason: string; gone?: boolean };

/** Télécharge carte et parcours, en gardant les validations déjà faites. */
export async function downloadRace(teamId: string): Promise<Download> {
  const team = check(await supabase.from('teams').select('*').eq('id', teamId).maybeSingle()) as Team | null;
  if (!team) return { ready: false, gone: true, reason: "Cette équipe n'est plus sur ce téléphone." };
  if (!team.course_id) return { ready: false, reason: "L'organisateur n'a pas encore attribué de parcours." };
  const event = check(
    await supabase.from('events').select('*').eq('id', team.event_id).single(),
  ) as RaceEvent;
  const map = check(
    await supabase.from('maps').select('*').eq('event_id', team.event_id).maybeSingle(),
  ) as MapInfo | null;
  if (!map) return { ready: false, reason: "La carte n'est pas encore prête." };
  const course = check(
    await supabase.from('courses').select('name').eq('id', team.course_id).single(),
  ) as { name: string };
  const links = check(
    await supabase
      .from('course_controls')
      .select('position, controls(*)')
      .eq('course_id', team.course_id)
      .order('position'),
  ) as unknown as { controls: Control }[];
  const controls = links.map((l) => l.controls);
  if (controls[0]?.kind !== 'start' || controls.at(-1)?.kind !== 'finish') {
    return { ready: false, reason: 'Le parcours est incomplet (départ ou arrivée manquants).' };
  }
  if (controls.some((c) => !c.code_hash)) {
    return { ready: false, reason: "Des bornes n'ont pas encore de code." };
  }
  // L'image est lourde : on ne la reprend que si elle a changé.
  const cached = await store.loadRace(teamId);
  const mapImage =
    cached?.bundle.map.image_path === map.image_path
      ? cached.mapImage
      : (check(await supabase.storage.from('maps').download(map.image_path)) as Blob);
  const remote = check(await supabase.from('punches').select('*').eq('team_id', teamId)) as never[];

  const bundle: Bundle = { team, event, map, courseName: course.name, controls };
  await exclusive(async () => {
    const previous = await store.loadRace(teamId);
    // Départ pris pendant le téléchargement : le parcours ne change plus.
    if (previous?.punches.some((p) => !p.synced)) return;
    await store.saveRace({ bundle, mapImage, punches: mergePunches(previous?.punches ?? [], remote) });
  });
  return { ready: true };
}

/** Récupère les corrections de l'admin et l'état de la course. */
export function refresh(teamId: string): Promise<void> {
  // Aucun envoi ne doit marquer une validation « envoyée » entre la lecture du
  // serveur et la fusion, sinon elle disparaîtrait de l'écran.
  return exclusive(() => pull(teamId));
}

async function pull(teamId: string): Promise<void> {
  const race = await store.loadRace(teamId);
  if (!race) return;
  const team = check(await supabase.from('teams').select('id').eq('id', teamId).maybeSingle());
  if (!team) return; // équipe reprise ailleurs : on ne touche à rien
  const remote = check(await supabase.from('punches').select('*').eq('team_id', teamId)) as never[];
  const event = check(
    await supabase.from('events').select('*').eq('id', race.bundle.event.id).single(),
  ) as RaceEvent;
  await store.updateRace(teamId, (r) => ({
    ...r,
    bundle: { ...r.bundle, event },
    punches: mergePunches(r.punches, remote),
  }));
}

export async function leaderboard(eventId: string): Promise<LeaderboardRow[]> {
  return check(await supabase.rpc('leaderboard', { p_event: eventId })) as LeaderboardRow[];
}

let queue: Promise<unknown> = Promise.resolve();

/** Exécute les échanges avec le serveur l'un après l'autre. */
function exclusive<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task, task);
  queue = result.catch(() => {});
  return result;
}

/** Envoie les validations et positions en attente ; un seul envoi à la fois. */
export function sync(): Promise<number> {
  return exclusive(() => flush(
    {
      punches: async () => (await store.allRaces()).flatMap((r) => r.punches),
      markSynced: async (ids) => {
        for (const race of await store.allRaces()) {
          await store.updateRace(race.bundle.team.id, (r) => ({
            ...r,
            punches: r.punches.map((p) => (ids.includes(p.id) ? { ...p, synced: true } : p)),
          }));
        }
      },
      positions: store.pendingPositions,
      dropPositions: store.dropPositions,
    },
    {
      sendPunches: async (punches) => {
        check(
          await supabase
            .from('punches')
            .upsert(punches, { onConflict: 'team_id,control_id', ignoreDuplicates: true }),
        );
      },
      sendPositions: async (positions) => {
        check(
          await supabase
            .from('positions')
            .upsert(positions, { onConflict: 'team_id,recorded_at', ignoreDuplicates: true }),
        );
      },
    },
  ));
}
