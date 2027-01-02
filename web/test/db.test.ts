// Permission tests against a local Supabase:
//   npm run test:db   (after `npx supabase start`)
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';
import { hashCode } from '../src/lib/race';

const url = process.env.SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY!;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const options = { auth: { persistSession: false } };

describe.skipIf(!url)('permissions', () => {
  let root: SupabaseClient;
  let admin: SupabaseClient;
  let alice: SupabaseClient;
  let bob: SupabaseClient;
  const ids: Record<string, string> = {};
  const invite = `T${Date.now().toString(36).toUpperCase()}`;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ok = (r: { data: any; error: unknown }): any => {
    if (r.error) throw new Error(JSON.stringify(r.error));
    return r.data;
  };
  const player = async () => {
    const c = createClient(url!, anon, options);
    ok(await c.auth.signInAnonymously());
    return c;
  };

  beforeAll(async () => {
    root = createClient(url!, service, options);
    const email = `admin-${invite}@test.local`;
    const user = ok(await root.auth.admin.createUser({ email, password: 'secret-123', email_confirm: true }));
    ok(await root.from('admins').insert({ user_id: user.user!.id }));
    admin = createClient(url!, anon, options);
    ok(await admin.auth.signInWithPassword({ email, password: 'secret-123' }));

    const event = ok(await admin.from('events').insert({ name: 'Test', invite_code: invite, status: 'open' }).select().single());
    ids.event = event.id;
    for (const [key, kind, number, code] of [
      ['start', 'start', 0, '1111'], ['a', 'control', 31, '2222'],
      ['b', 'control', 32, '4444'], ['finish', 'finish', 99, '3333'],
    ] as const) {
      const c = ok(await admin.from('controls').insert({ event_id: event.id, kind, number, x_px: 1, y_px: 1 }).select().single());
      ids[key] = c.id;
      ok(await admin.from('control_secrets').insert({ control_id: c.id, code }));
    }
    for (const [name, keys] of [['c1', ['start', 'a', 'finish']], ['c2', ['start', 'b', 'finish']]] as const) {
      const course = ok(await admin.from('courses').insert({ event_id: event.id, name }).select().single());
      ids[name] = course.id;
      ok(await admin.from('course_controls').insert(keys.map((k, i) => ({ course_id: course.id, position: i, control_id: ids[k] }))));
    }

    alice = await player();
    bob = await player();
    ids.alice = ok(await alice.rpc('create_team', { p_invite: invite.toLowerCase(), p_name: 'Alice', p_captain: 'Al', p_members: ['A'] })).id;
    ids.bob = ok(await bob.rpc('create_team', { p_invite: invite, p_name: 'Bob', p_members: [] })).id;
    ok(await admin.from('teams').update({ course_id: ids.c1 }).eq('id', ids.alice));
    ok(await admin.from('teams').update({ course_id: ids.c2 }).eq('id', ids.bob));
    ok(await root.storage.from('maps').upload(`${event.id}/map.png`, new Blob(['x'], { type: 'image/png' })));
  }, 60_000);

  it('computes the hash like the phone does', async () => {
    const c = ok(await admin.from('controls').select('code_hash').eq('id', ids.a).single());
    expect(c.code_hash).toBe(await hashCode(ids.a, '2222'));
  });

  it('only shows a team its own data and course', async () => {
    expect(ok(await alice.from('teams').select('id'))).toEqual([{ id: ids.alice }]);
    expect(ok(await alice.from('control_secrets').select('*'))).toEqual([]);
    expect(ok(await alice.from('admins').select('*'))).toEqual([]);
    const seen = ok(await alice.from('controls').select('id')).map((c: { id: string }) => c.id);
    expect(seen.sort()).toEqual([ids.start, ids.a, ids.finish].sort());
    expect(ok(await alice.storage.from('maps').download(`${ids.event}/map.png`))).toBeTruthy();
  });

  it('denies access without a session', async () => {
    const nobody = createClient(url!, anon, options);
    expect((await nobody.from('events').select('*')).error).toBeTruthy();
    expect((await nobody.rpc('join_team', { p_invite: invite, p_join_code: 'AAAA' })).error).toBeTruthy();
    expect((await nobody.storage.from('maps').download(`${ids.event}/map.png`)).error).toBeTruthy();
  });

  it('rejects writes from a team outside its scope', async () => {
    const punch = { control_id: ids.a, code_entered: '2222', punched_at: new Date().toISOString() };
    expect((await bob.from('punches').insert({ ...punch, team_id: ids.alice })).error).toBeTruthy();
    expect((await bob.from('punches').insert({ ...punch, team_id: ids.bob })).error).toBeTruthy(); // another course
    expect((await bob.from('events').insert({ name: 'x', invite_code: 'HACK' })).error).toBeTruthy();
    ok(await bob.from('teams').update({ course_id: ids.c1 }).eq('id', ids.bob));
    expect(ok(await admin.from('teams').select('course_id').eq('id', ids.bob).single()).course_id).toBe(ids.c2);
  });

  it('accepts a resend without duplicates', async () => {
    const punch = { id: crypto.randomUUID(), team_id: ids.alice, control_id: ids.a, code_entered: '2222', punched_at: new Date().toISOString() };
    const send = () => alice.from('punches').upsert([punch], { onConflict: 'team_id,control_id', ignoreDuplicates: true });
    ok(await send());
    ok(await send());
    expect(ok(await alice.from('punches').select('id'))).toHaveLength(1);
    const position = { team_id: ids.alice, recorded_at: new Date().toISOString(), lat: 45, lon: 4.6 };
    for (let i = 0; i < 2; i++) {
      ok(await alice.from('positions').upsert([position], { onConflict: 'team_id,recorded_at', ignoreDuplicates: true }));
    }
    expect(ok(await admin.from('positions').select('*').eq('team_id', ids.alice))).toHaveLength(1);
  });

  it('keeps the wrong codes of a team, once, and out of reach of the others', async () => {
    const error = { id: crypto.randomUUID(), team_id: ids.alice, control_id: ids.a, code_entered: '0000', entered_at: new Date().toISOString() };
    const send = () => alice.from('punch_errors').upsert([error], { onConflict: 'id', ignoreDuplicates: true });
    ok(await send());
    ok(await send());
    expect(ok(await alice.from('punch_errors').select('id'))).toHaveLength(1);
    expect(ok(await bob.from('punch_errors').select('id'))).toEqual([]);
    expect((await bob.from('punch_errors').insert({ ...error, id: crypto.randomUUID() })).error).toBeTruthy();
    // A team cannot take back its penalty.
    await alice.from('punch_errors').delete().eq('id', error.id);
    const rows = ok(await admin.rpc('leaderboard', { p_event: ids.event }));
    expect(rows.find((r: { team_id: string }) => r.team_id === ids.alice).errors).toBe(1);
  });

  it('gives a race name from its code, except for drafts', async () => {
    const visitor = await player();
    expect(ok(await visitor.rpc('race_name', { p_invite: invite.toLowerCase() }))).toBe('Test');
    expect(ok(await visitor.rpc('race_name', { p_invite: 'UNKNOWN' }))).toBeNull();
    ok(await admin.from('events').update({ status: 'draft' }).eq('id', ids.event));
    expect(ok(await visitor.rpc('race_name', { p_invite: invite }))).toBeNull();
    ok(await admin.from('events').update({ status: 'open' }).eq('id', ids.event));
  });

  it('gives the status of a race from its code, drafts included', async () => {
    const visitor = await player();
    ok(await admin.from('events').update({ status: 'draft' }).eq('id', ids.event));
    expect(ok(await visitor.rpc('race_info', { p_invite: invite.toLowerCase() }))).toEqual({ id: ids.event, name: 'Test', status: 'draft' });
    expect(ok(await visitor.rpc('race_info', { p_invite: 'UNKNOWN' }))).toBeNull();
    ok(await admin.from('events').update({ status: 'open' }).eq('id', ids.event));
  });

  it('freezes a running race and opens the leaderboard at the end', async () => {
    ok(await admin.from('events').update({ status: 'running' }).eq('id', ids.event));
    expect((await admin.from('controls').update({ x_px: 5 }).eq('id', ids.a)).error?.message).toMatch('race in progress');
    expect((await admin.from('course_controls').delete().eq('course_id', ids.c1)).error).toBeTruthy();
    expect(ok(await alice.rpc('leaderboard', { p_event: ids.event }))).toEqual([]);
    ok(await admin.from('events').update({ status: 'finished' }).eq('id', ids.event));
    expect(ok(await alice.rpc('leaderboard', { p_event: ids.event }))).toHaveLength(2);
  });

  it('lets a team give up, for itself only', async () => {
    const at = '2027-01-02T10:00:00+00:00';
    expect((await bob.rpc('abandon_team', { p_team: ids.alice, p_at: at })).error).toBeTruthy();
    ok(await bob.rpc('abandon_team', { p_team: ids.bob, p_at: at }));
    ok(await bob.rpc('abandon_team', { p_team: ids.bob, p_at: new Date().toISOString() })); // resend
    expect(ok(await admin.from('teams').select('abandoned_at').eq('id', ids.bob).single()).abandoned_at).toBe(at);
    const rows = ok(await alice.rpc('leaderboard', { p_event: ids.event }));
    expect(rows.map((r: { abandoned: boolean }) => r.abandoned)).toEqual([false, true]);
  });

  it('lets teammates see the map, and only the captain record the race', async () => {
    const captain = ok(await admin.from('teams').select('join_code').eq('id', ids.alice).single());
    const mate = await player();
    ok(await mate.rpc('join_team', { p_invite: invite, p_join_code: captain.join_code, p_captain: false }));
    expect(ok(await mate.rpc('my_team')).map((t: { id: string }) => t.id)).toEqual([ids.alice]);
    expect(ok(await mate.from('controls').select('id'))).toHaveLength(3);
    expect(ok(await mate.from('punches').select('id'))).toHaveLength(1);
    expect(ok(await mate.storage.from('maps').download(`${ids.event}/map.png`))).toBeTruthy();

    const now = new Date().toISOString();
    expect((await mate.from('punches').insert({ team_id: ids.alice, control_id: ids.start, code_entered: '1111', punched_at: now })).error).toBeTruthy();
    expect((await mate.from('punch_errors').insert({ team_id: ids.alice, control_id: ids.a, code_entered: '0000', entered_at: now })).error).toBeTruthy();
    expect((await mate.from('positions').insert({ team_id: ids.alice, recorded_at: now, lat: 45, lon: 4.6 })).error).toBeTruthy();
    expect((await mate.rpc('abandon_team', { p_team: ids.alice, p_at: now })).error).toBeTruthy();
    expect((await mate.from('team_followers').insert({ team_id: ids.bob, user_id: (await mate.auth.getUser()).data.user!.id })).error).toBeTruthy();
    // Joining as a follower from the captain's phone keeps the role.
    ok(await alice.rpc('join_team', { p_invite: invite, p_join_code: captain.join_code, p_captain: false }));
    expect(ok(await admin.from('team_followers').select('user_id').eq('team_id', ids.alice))).toHaveLength(1);
  });

  it('hands the captain role to another phone', async () => {
    const code = ok(await alice.from('teams').select('join_code').single()).join_code;
    const other = await player();
    expect((await other.rpc('join_team', { p_invite: 'OTHER', p_join_code: code })).error).toBeTruthy();
    ok(await other.rpc('join_team', { p_invite: invite.toLowerCase(), p_join_code: code.toLowerCase() }));
    expect(ok(await other.from('punches').select('id'))).toHaveLength(1);
    // The previous captain still has the map, but records nothing more.
    expect(ok(await alice.from('teams').select('id'))).toEqual([{ id: ids.alice }]);
    const punch = { team_id: ids.alice, control_id: ids.finish, code_entered: '3333', punched_at: new Date().toISOString() };
    expect((await alice.from('punches').insert(punch)).error).toBeTruthy();
    ok(await other.from('punches').insert(punch));
  });

  it('deletes a race even while running, with everything that depends on it', async () => {
    ok(await admin.from('events').update({ status: 'running' }).eq('id', ids.event));
    ok(await admin.from('events').delete().eq('id', ids.event));
    expect(ok(await root.from('teams').select('id').eq('event_id', ids.event))).toEqual([]);
    expect(ok(await root.from('controls').select('id').eq('event_id', ids.event))).toEqual([]);
  });
});
