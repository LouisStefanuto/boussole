// Bridge between the phone's local storage and Supabase.
import type { Messages } from '../i18n/en';
import { serverMessage, t } from '../i18n';
import { mergeErrors, mergePunches } from './race';
import * as store from './store';
import { check, supabase } from './supabase';
import { flush } from './sync';
import type { Bundle, Control, LeaderboardRow, MapInfo, PunchError, RaceEvent, Team } from './types';

export async function ensureSession(): Promise<void> {
  const { data, error } = await supabase.auth.getSession();
  // A transient error must not create a new identity: the phone would lose its
  // team.
  if (error) throw new Error(serverMessage(error.message));
  if (!data.session) check(await supabase.auth.signInAnonymously());
}

export type RaceInfo = Pick<RaceEvent, 'id' | 'name' | 'status'>;

/** The race matching the code, whether or not it takes registrations. */
export async function findRace(invite: string): Promise<RaceInfo> {
  await ensureSession();
  const race = check(await supabase.rpc('race_info', { p_invite: invite })) as RaceInfo | null;
  if (!race) throw new Error(t.register.unknownRace);
  return race;
}

export async function createTeam(invite: string, name: string, captain: string, members: string[]): Promise<Team> {
  await ensureSession();
  return check(
    await supabase.rpc('create_team', { p_invite: invite, p_name: name, p_captain: captain, p_members: members }),
  ) as Team;
}

/** Joins as a follower, or as the captain, taking the role from the previous phone. */
export async function joinTeam(invite: string, joinCode: string, captain: boolean): Promise<Team> {
  await ensureSession();
  return check(
    await supabase.rpc('join_team', { p_invite: invite, p_join_code: joinCode, p_captain: captain }),
  ) as Team;
}

export async function myTeams(): Promise<Team[]> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) return [];
  // Not a plain select: an admin signed in here would otherwise see every team.
  return check(await supabase.rpc('my_team')) as Team[];
}

async function isFollower(team: Team): Promise<boolean> {
  const { data } = await supabase.auth.getSession();
  return Boolean(data.session) && team.device_user_id !== data.session!.user.id;
}

export type Download =
  | { ready: true }
  | { ready: false; reason: keyof Messages['team']['download']; gone?: boolean };

/** Downloads the map and course, keeping the punches already made. */
export async function downloadRace(teamId: string): Promise<Download> {
  const team = check(await supabase.from('teams').select('*').eq('id', teamId).maybeSingle()) as Team | null;
  if (!team) return { ready: false, gone: true, reason: 'gone' };
  if (!team.course_id) return { ready: false, reason: 'noCourse' };
  const event = check(
    await supabase.from('events').select('*').eq('id', team.event_id).single(),
  ) as RaceEvent;
  const map = check(
    await supabase.from('maps').select('*').eq('event_id', team.event_id).maybeSingle(),
  ) as MapInfo | null;
  if (!map) return { ready: false, reason: 'noMap' };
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
    return { ready: false, reason: 'incomplete' };
  }
  if (controls.some((c) => !c.code_hash)) {
    return { ready: false, reason: 'noCodes' };
  }
  // The image is heavy: only download it again if it changed.
  const cached = await store.loadRace(teamId);
  const mapImage =
    cached?.bundle.map.image_path === map.image_path
      ? cached.mapImage
      : (check(await supabase.storage.from('maps').download(map.image_path)) as Blob);
  const remote = check(await supabase.from('punches').select('*').eq('team_id', teamId)) as never[];

  const errors = check(await supabase.from('punch_errors').select('*').eq('team_id', teamId)) as PunchError[];

  const bundle: Bundle = { team, event, map, courseName: course.name, controls };
  const follower = await isFollower(team);
  await exclusive(async () => {
    const previous = await store.loadRace(teamId);
    // Started during the download: the course no longer changes.
    if (previous?.abandonPending || previous?.punches.some((p) => !p.synced)) return;
    await store.saveRace({
      bundle,
      mapImage,
      follower,
      unlockedAt: previous?.unlockedAt,
      punches: mergePunches(previous?.punches ?? [], remote),
      errors: mergeErrors(previous?.errors ?? [], errors),
    });
  });
  return { ready: true };
}

/** Fetches the admin's corrections and the race status. */
export function refresh(teamId: string): Promise<void> {
  // No upload may mark a punch as "sent" between reading the server and
  // merging, otherwise it would vanish from the screen.
  return exclusive(() => pull(teamId));
}

async function pull(teamId: string): Promise<void> {
  const race = await store.loadRace(teamId);
  if (!race) return;
  const team = check(await supabase.from('teams').select('*').eq('id', teamId).maybeSingle()) as Team | null;
  if (!team) return; // removed from this phone's teams: leave everything as is
  const follower = await isFollower(team);
  const remote = check(await supabase.from('punches').select('*').eq('team_id', teamId)) as never[];
  const errors = check(await supabase.from('punch_errors').select('*').eq('team_id', teamId)) as PunchError[];
  const event = check(
    await supabase.from('events').select('*').eq('id', race.bundle.event.id).single(),
  ) as RaceEvent;
  await store.updateRace(teamId, (r) => ({
    ...r,
    follower,
    // The organiser's data wins, except over what is still to be sent.
    bundle: { ...r.bundle, event, team: r.abandonPending ? r.bundle.team : team },
    punches: mergePunches(r.punches, remote),
    errors: mergeErrors(r.errors ?? [], errors),
  }));
}

export async function leaderboard(eventId: string): Promise<LeaderboardRow[]> {
  return check(await supabase.rpc('leaderboard', { p_event: eventId })) as LeaderboardRow[];
}

let queue: Promise<unknown> = Promise.resolve();

/** Runs the exchanges with the server one after the other. */
function exclusive<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task, task);
  queue = result.catch(() => {});
  return result;
}

/** Sends pending punches and positions; one upload at a time. */
export function sync(): Promise<number> {
  return exclusive(() => flush(
    {
      punches: async () => (await store.allRaces()).flatMap((r) => r.punches),
      errors: async () => (await store.allRaces()).flatMap((r) => r.errors ?? []),
      markSynced: async (ids) => {
        for (const race of await store.allRaces()) {
          await store.updateRace(race.bundle.team.id, (r) => ({
            ...r,
            punches: r.punches.map((p) => (ids.includes(p.id) ? { ...p, synced: true } : p)),
            errors: r.errors?.map((e) => (ids.includes(e.id) ? { ...e, synced: true } : e)),
          }));
        }
      },
      abandons: async () => (await store.allRaces())
        .filter((r) => r.abandonPending)
        .map((r) => ({ team_id: r.bundle.team.id, abandoned_at: r.bundle.team.abandoned_at! })),
      markAbandonSent: async (teamId) => {
        await store.updateRace(teamId, (r) => ({ ...r, abandonPending: false }));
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
      sendAbandon: async ({ team_id, abandoned_at }) => {
        check(await supabase.rpc('abandon_team', { p_team: team_id, p_at: abandoned_at }));
      },
      sendErrors: async (errors) => {
        check(await supabase.from('punch_errors').upsert(errors, { onConflict: 'id', ignoreDuplicates: true }));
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
