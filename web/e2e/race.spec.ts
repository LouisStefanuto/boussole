import { devices, expect, test, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { execSync } from 'node:child_process';

const env = Object.fromEntries(
  execSync('npx supabase status -o env', { cwd: '..', stdio: ['ignore', 'pipe', 'ignore'] })
    .toString()
    .split('\n')
    .map((line) => line.match(/^(\w+)="(.*)"$/))
    .filter((m) => m !== null)
    .map((m) => [m[1], m[2]]),
);
const root = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const shots = process.env.SHOTS_DIR ?? 'test-results';

const run = Date.now().toString(36);
const email = `organiser-${run}@test.local`;
const password = 'secret-123';
const eventName = `Race ${run}`;
const invite = `E${run.toUpperCase()}`;

test.beforeAll(async () => {
  const { data, error } = await root.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const inserted = await root.from('admins').insert({ user_id: data.user.id });
  if (inserted.error) throw inserted.error;
});

/** A fake 1000 × 1000 px map, 1 px = 1 m, and its georeferencing. */
async function fakeMap(page: Page) {
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 1000;
    const g = c.getContext('2d')!;
    g.fillStyle = '#ffe9a8';
    g.fillRect(0, 0, 1000, 1000);
    g.strokeStyle = '#a86b32';
    for (let r = 60; r < 700; r += 40) {
      g.beginPath();
      g.arc(300, 700, r, 0, 7);
      g.stroke();
    }
    return c.toDataURL('image/png').split(',')[1];
  });
  const dLat = 1000 / 111_320;
  const dLon = dLat / Math.cos((45 * Math.PI) / 180);
  const meta = {
    width: 1000,
    height: 1000,
    scale: 4000,
    georef: { origin: [45, 4.6], x: [1000 / dLon, 0, 0], y: [0, -1000 / dLat, 1000] },
  };
  return {
    image: { name: 'map.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') },
    meta: { name: 'map.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(meta)) },
  };
}

/** Generates a map from two clicks, without calling IGN. */
async function generateMap(page: Page) {
  const tile = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mO8c+f/fwAIsAPdUrcCIgAAAABJRU5ErkJggg==', 'base64');
  const cors = { 'access-control-allow-origin': '*' };
  await page.route('https://data.geopf.fr/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/geocodage')) {
      const features = [{ properties: { label: 'Le Crestet' }, geometry: { coordinates: [4.652, 45.0143] } }];
      return route.fulfill({ headers: cors, json: { features } });
    }
    if (url.pathname.startsWith('/wfs')) return route.fulfill({ headers: cors, json: { features: [] } });
    if (url.pathname !== '/wms-r') return route.fulfill({ headers: cors, contentType: 'image/png', body: tile });
    // A steady slope from west to east.
    const cols = Number(url.searchParams.get('WIDTH'));
    const grid = new Float32Array(cols * Number(url.searchParams.get('HEIGHT'))).map((_, i) => 300 + (i % cols) / 10);
    return route.fulfill({ headers: cors, contentType: 'image/x-bil;bits=32', body: Buffer.from(grid.buffer) });
  });

  await page.getByLabel('Place', { exact: true }).fill('Le Crestet');
  await page.getByRole('button', { name: 'Search' }).click();
  await page.getByRole('button', { name: 'Le Crestet', exact: true }).click();
  const area = page.getByTestId('area-picker');
  await area.scrollIntoViewIfNeeded();
  // Wait for the zoom animation to end before aiming.
  await page.waitForTimeout(600);
  const box = (await area.boundingBox())!;
  const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.click(centre.x - 100, centre.y - 90);
  await expect(page.getByText('Click the opposite corner.')).toBeVisible();
  await page.mouse.click(centre.x + 100, centre.y + 90);
  await expect(page.getByText(/^Area: \d+ × \d+ m/)).toBeVisible();
  await page.screenshot({ path: `${shots}/admin-zone.png`, fullPage: true });
  await page.getByRole('button', { name: 'Generate map' }).click();
  await page.getByRole('button', { name: 'Save map' }).click();
  await expect(page.getByText(/^1:4000, about/)).toBeVisible();
}

async function clickMap(page: Page, fx: number, fy: number) {
  const box = (await page.getByRole('img', { name: /Orienteering map/ }).boundingBox())!;
  await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
}

/** Opens a tab of the race from the organiser's sidebar. */
async function openTab(page: Page, name: string) {
  await page.getByRole('navigation').getByRole('link', { name }).click();
}

/** Picks a step of the race in the overview. */
async function setStatus(page: Page, name: string) {
  await openTab(page, 'Overview');
  const step = page.getByRole('list', { name: 'Status' }).getByRole('button', { name });
  await step.click();
  await expect(step).toHaveAttribute('aria-current', 'step');
}

async function enter(page: Page, code: string, button: 'Start' | 'Validate' | 'Show the map') {
  await page.getByPlaceholder('0000').fill(code);
  await page.getByRole('button', { name: button, exact: true }).click();
}

test('the home page at the root leads to the registration', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Rejoindre une course' }).click();
  await expect(page).toHaveURL(/#\/play$/);
  await expect(page.getByLabel('Code de la course')).toBeVisible();
});

test('French by default, and the chosen language is remembered', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'English' }).click();
  await page.getByRole('link', { name: 'Join a race' }).click();
  await expect(page.getByLabel('Race code')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Race code')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('from creating the race to the results, going offline on the way', async ({ browser }) => {
  const errors: string[] = [];
  const admin = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  await admin.addInitScript(() => localStorage.setItem('boussole-language', 'en'));
  admin.on('pageerror', (e) => errors.push(e.message));
  admin.on('dialog', (d) => d.accept());

  // The organiser creates the race from the interface.
  await admin.goto('/#/admin');
  await admin.getByLabel('Email').fill(email);
  await admin.getByLabel('Password').fill(password);
  await admin.getByRole('button', { name: 'Sign in' }).click();
  await admin.getByLabel('Name').fill(eventName);
  await admin.getByLabel('Invite code').fill(invite);
  await admin.getByRole('button', { name: 'Create the race' }).click();
  await expect(admin.getByRole('heading', { name: eventName })).toBeVisible();

  await openTab(admin, 'Map');
  await generateMap(admin);

  // Importing an image is still possible: it replaces the generated map.
  const map = await fakeMap(admin);
  await admin.getByText('Import an image instead').click();
  await admin.locator('input[name=image]').setInputFiles(map.image);
  await admin.locator('input[name=meta]').setInputFiles(map.meta);
  await admin.getByRole('button', { name: 'Save imported image' }).click();
  await expect(admin.getByText('1:4000, about 1000 × 1000 m.')).toBeVisible();

  await openTab(admin, 'Overview');
  await admin.getByLabel("Organiser's phone").fill('0600000000');
  await openTab(admin, 'Controls');
  const places = [[0.2, 0.8], [0.8, 0.2], [0.25, 0.25], [0.55, 0.45], [0.75, 0.75]];
  const items = admin.locator('aside .list li');
  await expect(admin.getByText('A click on the map adds')).toBeVisible();
  for (const [i, [x, y]] of places.entries()) {
    await clickMap(admin, x, y);
    await expect(items).toHaveCount(i + 1);
    await expect(admin.getByLabel('4-digit code')).toHaveValue(/^\d{4}$/);
  }
  // Edit a control: description and challenge.
  await admin.getByRole('button', { name: /^31 · Control/ }).click();
  await admin.getByLabel('Description').fill('wall corner');
  await admin.getByLabel('Challenge (optional)').fill('Sing a song');
  await admin.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(admin.getByRole('button', { name: /wall corner/ })).toBeVisible();

  await openTab(admin, 'Courses');
  await admin.getByRole('button', { name: 'New course' }).click();
  await expect(admin.getByRole('heading', { name: /Course A/ })).toBeVisible();

  // Drag the first control of the course to the end: the order is saved.
  const rows = admin.locator('aside ol li');
  await expect(rows).toHaveCount(3);
  const initial = await rows.allInnerTexts();
  const expected = [...initial.slice(1), initial[0]];
  await rows.last().scrollIntoViewIfNeeded();
  const from = (await rows.first().boundingBox())!;
  const to = (await rows.last().boundingBox())!;
  await admin.mouse.move(from.x + 60, from.y + from.height / 2);
  await admin.mouse.down();
  await admin.mouse.move(from.x + 60, to.y + to.height * 0.8, { steps: 10 });
  const inserted = admin.waitForResponse((r) => r.url().includes('/course_controls') && r.request().method() === 'POST');
  await admin.mouse.up();
  await expect.poll(() => rows.allInnerTexts()).toEqual(expected);
  await inserted;
  await admin.reload();
  await expect.poll(() => rows.allInnerTexts()).toEqual(expected);
  await admin.getByLabel('Variants').fill('3');
  await admin.getByRole('button', { name: 'Generate equivalent courses' }).click();
  await expect(admin.getByRole('button', { name: /^Course C/ })).toBeVisible();
  await admin.screenshot({ path: `${shots}/admin-courses.png` });

  await openTab(admin, 'Posters');
  await expect(admin.locator('.poster')).toHaveCount(5);
  await setStatus(admin, 'Registration open');

  // The team's phone carrier registers on their phone.
  const context = await browser.newContext({
    ...devices['Pixel 7'],
    geolocation: { latitude: 45.002, longitude: 4.603, accuracy: 5 },
    permissions: ['geolocation'],
  });
  await context.addInitScript(() => localStorage.setItem('boussole-language', 'en'));
  const phone = await context.newPage();
  phone.on('pageerror', (e) => errors.push(e.message));
  await phone.goto(`/#/?invite=${invite}`);
  await expect(phone.getByRole('heading', { name: eventName })).toBeVisible();
  await phone.getByLabel('Team name').fill('The Foxes');
  await phone.getByLabel('Captain').fill('Cleo');
  await phone.getByLabel(/Teammates/).fill('Ana, Bo');
  await phone.getByRole('button', { name: 'Create the team' }).click();
  await expect(phone.getByText('not assigned a course yet')).toBeVisible();

  await openTab(admin, 'Teams');
  await admin.getByRole('button', { name: 'Assign courses' }).click();
  await expect(admin.getByLabel('Course of The Foxes')).not.toHaveValue('');
  await setStatus(admin, 'Race in progress');

  await phone.getByRole('button', { name: 'Download' }).click();
  await expect(phone.getByTestId('ready')).toHaveText('Ready');
  await phone.screenshot({ path: `${shots}/phone-ready.png`, fullPage: true });

  // A teammate joins on a second phone, to have the map too.
  const joinCode = (await phone.getByTestId('join-code').innerText()).trim();
  const mateContext = await browser.newContext({ ...devices['Pixel 7'] });
  await mateContext.addInitScript(() => localStorage.setItem('boussole-language', 'en'));
  const mate = await mateContext.newPage();
  mate.on('pageerror', (e) => errors.push(e.message));
  await mate.goto(`/#/?invite=${invite}`);
  await mate.getByRole('button', { name: 'Join a team' }).click();
  await mate.getByLabel('Team code').fill(joinCode);
  await mate.getByRole('button', { name: 'Join the team' }).click();
  await expect(mate.getByTestId('ready')).toHaveText('Ready');
  await expect(mate.getByText('Captain: Cleo')).toBeVisible();

  // The right answers, read on the server side.
  const team = (await root.from('teams').select('id, course_id, events!inner(invite_code)').eq('events.invite_code', invite).single()).data!;
  const route = (await root.from('course_controls').select('controls(id, number, control_secrets(code))').eq('course_id', team.course_id).order('position')).data as unknown as
    { controls: { number: number; control_secrets: { code: string } } }[];
  const codes = route.map((r) => r.controls.control_secrets.code);
  expect(codes).toHaveLength(5);
  const numbers = route.map((r) => r.controls.number);

  // The whole race runs without network, with an app reload on the way.
  await expect.poll(() => phone.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await enter(phone, codes[1], 'Start');
  await expect(phone.getByText('not the next one')).toBeVisible();
  await enter(phone, codes[0], 'Start');
  await expect(phone.getByTestId('chrono')).toBeVisible();
  await expect(phone.getByTestId('order').getByRole('listitem')).toHaveText([...numbers.slice(1, -1).map(String), 'Finish']);
  await expect(phone.getByTestId('next')).toHaveText(`Control ${numbers[1]}`);
  const wrong = ['0000', '0001', '0002', '0003', '0004', '0005'].find((c) => !codes.includes(c))!;
  await enter(phone, wrong, 'Validate');
  await expect(phone.getByText('Wrong code. +30 s penalty.')).toBeVisible();
  await expect(phone.getByPlaceholder('0000')).toHaveValue('');
  await expect(phone.getByTestId('penalty')).toHaveText('+00:30 penalty');
  await enter(phone, codes[1], 'Validate');
  await expect(phone.getByTestId('next')).toHaveText(`Control ${numbers[2]}`);

  await phone.reload();
  await expect(phone.getByTestId('next')).toHaveText(`Control ${numbers[2]}`);
  await expect(phone.getByRole('img', { name: /Orienteering map/ })).toBeVisible();
  await expect(phone.getByTestId('order').locator('li.bg-success')).toHaveCount(1);
  await phone.screenshot({ path: `${shots}/phone-race.png` });

  // A short tap does not quit the race.
  await phone.getByRole('button', { name: 'Quit', exact: true }).click();
  await expect(phone.getByText('Hold to quit the race')).toBeVisible();
  await expect(phone.getByRole('alertdialog')).toBeHidden();

  // GPS keeps running offline: the position is sent when the network returns.
  await context.setGeolocation({ latitude: 45.004, longitude: 4.605, accuracy: 5 });
  for (const [i, code] of codes.slice(2).entries()) {
    await enter(phone, code, 'Validate');
    if (i < 2) await expect(phone.getByTestId('next')).not.toHaveText(`Control ${numbers[i + 2]}`);
  }
  await expect(phone.getByRole('heading', { name: 'Finished!' })).toBeVisible();
  await expect(phone.getByTestId('pending')).toContainText('6 entries to send');

  await context.setOffline(false);
  await expect(phone.getByTestId('pending')).toHaveText('Results sent to the organiser.', { timeout: 30_000 });
  await phone.screenshot({ path: `${shots}/phone-results.png`, fullPage: true });

  // Live tracking, corrections, export.
  await openTab(admin, 'Live');
  const row = admin.getByTestId('live-The Foxes');
  await expect(row).toContainText('5/5');
  await expect(row.getByTestId('errors')).toHaveText('1');
  await expect(row).toContainText('incl. +00:30');
  await expect(admin.getByTestId('error-list').getByRole('row')).toHaveCount(2);
  await expect(row.getByRole('img', { name: 'Finish' })).toBeVisible();
  await expect(admin.getByTestId('trace')).toHaveCount(1);
  await admin.screenshot({ path: `${shots}/admin-live.png`, fullPage: true });
  const csv = admin.waitForEvent('download');
  await admin.getByRole('button', { name: 'Export results (CSV)' }).click();
  expect((await csv).suggestedFilename()).toBe(`${eventName}.csv`);
  await row.getByRole('button', { name: 'Undo last' }).click();
  await expect(row).toContainText('4/5');
  await row.getByRole('button', { name: 'Validate next' }).click();
  await expect(row).toContainText('5/5');

  // The teammate's phone follows, and has nothing to send.
  await expect(mate.getByRole('heading', { name: 'Finished!' })).toBeVisible({ timeout: 30_000 });
  await expect(mate.getByTestId('pending')).toBeHidden();

  await setStatus(admin, 'Finished');
  await phone.reload();
  await expect(phone.getByRole('heading', { name: 'Leaderboard' })).toBeVisible({ timeout: 30_000 });

  // Deleting the race.
  await admin.getByRole('button', { name: /Switch race/ }).click();
  await admin.getByRole('link', { name: 'All races' }).click();
  await admin.locator('li', { hasText: eventName }).getByRole('button', { name: 'Delete' }).click();
  await expect(admin.getByRole('link', { name: eventName })).toHaveCount(0);

  expect(errors).toEqual([]);
});

test('a team quits the race, without network', async ({ page, context }) => {
  await page.addInitScript(() => localStorage.setItem('boussole-language', 'en'));
  const insert = async (table: string, row: object) => {
    const { data, error } = await root.from(table).insert(row).select().single();
    if (error) throw error;
    return data;
  };
  const code = `QUIT${run}`.toUpperCase();
  const event = await insert('events', { name: `Quit ${run}`, invite_code: code, status: 'open' });
  const path = `${event.id}/map.png`;
  await page.goto('/');
  const map = await fakeMap(page);
  await root.storage.from('maps').upload(path, map.image.buffer, { contentType: 'image/png' });
  const georef = JSON.parse(map.meta.buffer.toString()).georef;
  await insert('maps', { event_id: event.id, image_path: path, width_px: 1000, height_px: 1000, scale: 4000, georef });
  const course = await insert('courses', { event_id: event.id, name: 'A' });
  for (const [position, kind] of ['start', 'control', 'finish'].entries()) {
    const control = await insert('controls', { event_id: event.id, number: position, kind, x_px: 200 + position * 200, y_px: 500 });
    await insert('control_secrets', { control_id: control.id, code: `${position + 1}111` });
    await insert('course_controls', { course_id: course.id, position, control_id: control.id });
  }

  await page.goto(`/#/?invite=${code}`);
  await page.getByLabel('Team name').fill('Snails');
  await page.getByLabel('Captain').fill('Sam');
  await page.getByRole('button', { name: 'Create the team' }).click();
  await expect(page.getByText('not assigned a course yet')).toBeVisible();
  await root.from('teams').update({ course_id: course.id }).eq('event_id', event.id);
  await page.reload();
  await expect(page.getByTestId('join-code')).toBeVisible();
  await expect(page.getByPlaceholder('0000')).toBeVisible();

  await context.setOffline(true);
  await enter(page, '1111', 'Start');

  // The periodic synchronisation neither reloads the map nor reframes it.
  const image = page.getByRole('img', { name: /Orienteering map/ });
  await page.getByRole('button', { name: 'Zoom in' }).click();
  const view = () => image.evaluate((img) => `${(img as HTMLImageElement).src} ${img.parentElement!.style.transform}`);
  const before = await view();
  await page.waitForTimeout(17_000);
  expect(await view()).toBe(before);

  const quit = page.getByRole('button', { name: 'Quit', exact: true });
  await quit.click({ delay: 1500 });
  await page.getByRole('button', { name: 'Keep racing' }).click();
  await expect(page.getByTestId('chrono')).toBeVisible();
  await quit.click({ delay: 1500 });
  await page.screenshot({ path: `${shots}/phone-quit.png` });
  await page.getByRole('button', { name: 'Quit the race' }).click();
  await expect(page.getByRole('heading', { name: 'Race abandoned' })).toBeVisible();
  await expect(page.getByTestId('pending')).toContainText('to send');

  await context.setOffline(false);
  await expect(page.getByTestId('pending')).toHaveText('Results sent to the organiser.', { timeout: 30_000 });
  const team = await root.from('teams').select('abandoned_at').eq('event_id', event.id).single();
  expect(team.data?.abandoned_at).toBeTruthy();

  // Leaving the results for another registration, and coming back.
  await page.getByRole('button', { name: 'Join another race' }).click();
  await expect(page.getByLabel('Race code')).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('heading', { name: 'Race abandoned' })).toBeVisible();

  await root.from('events').delete().eq('id', event.id);
});

test('a teammate sees the map without network, and can take over as captain', async ({ browser }) => {
  const insert = async (table: string, row: object) => {
    const { data, error } = await root.from(table).insert(row).select().single();
    if (error) throw error;
    return data;
  };
  const code = `MATE${run}`.toUpperCase();
  const event = await insert('events', { name: `Mate ${run}`, invite_code: code, status: 'open' });
  const phone = async () => {
    const context = await browser.newContext({ ...devices['Pixel 7'] });
    await context.addInitScript(() => localStorage.setItem('boussole-language', 'en'));
    const page = await context.newPage();
    page.on('dialog', (d) => d.accept());
    return { context, page };
  };
  const captain = await phone();
  const mate = await phone();

  await captain.page.goto('/');
  const map = await fakeMap(captain.page);
  const path = `${event.id}/map.png`;
  await root.storage.from('maps').upload(path, map.image.buffer, { contentType: 'image/png' });
  const georef = JSON.parse(map.meta.buffer.toString()).georef;
  await insert('maps', { event_id: event.id, image_path: path, width_px: 1000, height_px: 1000, scale: 4000, georef });
  const course = await insert('courses', { event_id: event.id, name: 'A' });
  for (const [position, kind] of ['start', 'control', 'finish'].entries()) {
    const control = await insert('controls', { event_id: event.id, number: position, kind, x_px: 200 + position * 200, y_px: 500 });
    await insert('control_secrets', { control_id: control.id, code: `${position + 1}111` });
    await insert('course_controls', { course_id: course.id, position, control_id: control.id });
  }

  await captain.page.goto(`/#/?invite=${code}`);
  await captain.page.getByLabel('Team name').fill('Moles');
  await captain.page.getByLabel('Captain').fill('Mo');
  await captain.page.getByRole('button', { name: 'Create the team' }).click();
  await expect(captain.page.getByText('not assigned a course yet')).toBeVisible();
  const team = await root.from('teams').update({ course_id: course.id }).eq('event_id', event.id).select('join_code').single();

  await mate.page.goto(`/#/?invite=${code}`);
  await mate.page.getByRole('button', { name: 'Join a team' }).click();
  await mate.page.getByLabel('Team code').fill(team.data!.join_code);
  await mate.page.getByRole('button', { name: 'Join the team' }).click();
  await expect(mate.page.getByTestId('ready')).toHaveText('Ready');

  // Without network, the start code opens the map but records nothing.
  await mate.context.setOffline(true);
  await enter(mate.page, '1111', 'Show the map');
  await expect(mate.page.getByRole('img', { name: /Orienteering map/ })).toBeVisible();
  await expect(mate.page.getByPlaceholder('0000')).toBeHidden();
  await expect(mate.page.getByRole('button', { name: 'Quit', exact: true })).toBeHidden();
  await mate.page.screenshot({ path: `${shots}/phone-follower.png` });
  expect((await root.from('punches').select('id, teams!inner(event_id)').eq('teams.event_id', event.id)).data).toEqual([]);

  // The captain starts; the teammate then takes the role over.
  await captain.page.reload();
  await enter(captain.page, '1111', 'Start');
  await expect(captain.page.getByTestId('chrono')).toBeVisible();
  await mate.context.setOffline(false);
  await expect(mate.page.getByTestId('next')).toHaveText('Control 1', { timeout: 30_000 });
  await mate.page.getByRole('button', { name: 'Become the captain' }).click();
  await enter(mate.page, '2111', 'Validate');
  await expect(mate.page.getByTestId('next')).toHaveText('To the finish');
  // The previous captain's phone keeps the map only.
  await expect(captain.page.getByText('Map only')).toBeVisible({ timeout: 30_000 });
  await expect(captain.page.getByPlaceholder('0000')).toBeHidden();

  await root.from('events').delete().eq('id', event.id);
});

test('the registration link says when it cannot be used yet, or any more', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('boussole-language', 'en'));
  const race = async (name: string, status: string) => {
    const code = `${name}${run}`.toUpperCase();
    const { error } = await root.from('events').insert({ name: `${name} ${run}`, invite_code: code, status });
    if (error) throw error;
    return { code, name: `${name} ${run}` };
  };
  const first = await race('First', 'draft');
  const second = await race('Second', 'finished');

  await page.goto(`/#/?invite=${first.code}`);
  await expect(page.getByRole('heading', { name: first.name })).toBeVisible();
  await expect(page.getByText('Registration is not open yet.')).toBeVisible();
  await expect(page.getByLabel('Team name')).toBeHidden();
  await root.from('events').update({ status: 'open' }).eq('invite_code', first.code);
  await page.getByRole('button', { name: 'Check again' }).click();
  await page.getByLabel('Team name').fill('Owls');
  await page.getByLabel('Captain').fill('Olive');
  await page.getByRole('button', { name: 'Create the team' }).click();
  await expect(page.getByText('not assigned a course yet')).toBeVisible();

  // A link to another race is not ignored because the phone already has a team.
  await page.goto(`/#/?invite=${second.code}`);
  await expect(page.getByRole('heading', { name: second.name })).toBeVisible();
  await expect(page.getByText('Registration is closed.')).toBeVisible();
  await expect(page.getByLabel('Team code')).toBeVisible();
  await expect(page.getByLabel('Team name')).toBeHidden();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByText('not assigned a course yet')).toBeVisible();

  // The link of the team's own race leads back to it.
  await page.goto(`/#/?invite=${first.code}`);
  await expect(page).toHaveURL(/#\/play$/);
  await expect(page.getByText('not assigned a course yet')).toBeVisible();

  await root.from('events').delete().in('invite_code', [first.code, second.code]);
});
