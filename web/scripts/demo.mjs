// Crée en LOCAL un compte organisateur et une course de test sur la carte
// générée dans maps/crestet. Les bornes sont fictives, juste pour essayer.
//   npm run demo
import { createClient } from '@supabase/supabase-js';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const env = Object.fromEntries(
  execSync('npx supabase status -o env', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] })
    .toString()
    .split('\n')
    .map((l) => l.match(/^(\w+)="(.*)"$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2]]),
);
const db = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const ok = ({ data, error }) => {
  if (error) throw error;
  return data;
};

const email = 'orga@boussole.local';
const password = 'boussole-demo';
const { data: users } = await db.auth.admin.listUsers({ perPage: 1000 });
const user =
  users.users.find((u) => u.email === email) ??
  ok(await db.auth.admin.createUser({ email, password, email_confirm: true })).user;
ok(await db.from('admins').upsert({ user_id: user.id }));

const meta = JSON.parse(readFileSync(new URL('maps/crestet/map.json', root)));
const image = readFileSync(new URL('maps/crestet/map.png', root));

ok(await db.from('events').delete().eq('invite_code', 'TEST'));
const event = ok(await db.from('events').insert({ name: 'Course de test', invite_code: 'TEST' }).select().single());
const path = `${event.id}/map.png`;
ok(await db.storage.from('maps').upload(path, image, { contentType: 'image/png' }));
ok(await db.from('maps').insert({
  event_id: event.id, image_path: path, width_px: meta.width, height_px: meta.height,
  scale: meta.scale, georef: meta.georef,
}));

// [numéro, type, x, y, code, définition]
const controls = [
  [1, 'start', 1150, 1225, '1000', 'rue du village'],
  [31, 'control', 975, 1215, '3131', 'angle du cimetière'],
  [32, 'control', 1005, 905, '3232', 'ferme, côté sud'],
  [33, 'control', 1165, 690, '3333', 'bassin, rive ouest'],
  [34, 'control', 1340, 825, '3434', 'carrefour'],
  [35, 'control', 1665, 1150, '3535', 'croisement de routes'],
  [100, 'finish', 1250, 1200, '9999', 'rue du village'],
];
const ids = [];
for (const [number, kind, x_px, y_px, code, description] of controls) {
  const c = ok(await db.from('controls').insert({ event_id: event.id, number, kind, x_px, y_px, description }).select().single());
  ok(await db.from('control_secrets').insert({ control_id: c.id, code }));
  ids.push(c.id);
}
const middle = ids.slice(1, -1);
for (const [i, name] of ['Parcours A', 'Parcours B'].entries()) {
  const course = ok(await db.from('courses').insert({ event_id: event.id, name }).select().single());
  const order = i ? [...middle].reverse() : middle;
  ok(await db.from('course_controls').insert(
    [ids[0], ...order, ids.at(-1)].map((control_id, position) => ({ course_id: course.id, position, control_id })),
  ));
}
ok(await db.from('events').update({ status: 'open' }).eq('id', event.id));
console.log(`Admin : #/admin avec ${email} / ${password}
Joueurs : code de course TEST
Codes des bornes : ${controls.map((c) => `${c[0]}=${c[4]}`).join(' ')}`);
