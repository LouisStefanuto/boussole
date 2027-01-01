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
const email = `orga-${run}@test.local`;
const password = 'secret-123';
const eventName = `Course ${run}`;
const invite = `E${run.toUpperCase()}`;

test.beforeAll(async () => {
  const { data, error } = await root.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const inserted = await root.from('admins').insert({ user_id: data.user.id });
  if (inserted.error) throw inserted.error;
});

/** Une fausse carte 1000 × 1000 px, 1 px = 1 m, et son géoréférencement. */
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

/** Génère une carte à partir de deux clics, sans appeler l'IGN ni OpenStreetMap. */
async function generateMap(page: Page) {
  const tile = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mO8c+f/fwAIsAPdUrcCIgAAAABJRU5ErkJggg==', 'base64');
  const cors = { 'access-control-allow-origin': '*' };
  await page.route('https://data.geopf.fr/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/geocodage')) {
      const features = [{ properties: { label: 'Le Crestet' }, geometry: { coordinates: [4.652, 45.0143] } }];
      return route.fulfill({ headers: cors, json: { features } });
    }
    if (url.pathname !== '/wms-r') return route.fulfill({ headers: cors, contentType: 'image/png', body: tile });
    // Une pente régulière d'ouest en est.
    const cols = Number(url.searchParams.get('WIDTH'));
    const grid = new Float32Array(cols * Number(url.searchParams.get('HEIGHT'))).map((_, i) => 300 + (i % cols) / 10);
    return route.fulfill({ headers: cors, contentType: 'image/x-bil;bits=32', body: Buffer.from(grid.buffer) });
  });
  await page.route('https://overpass-api.de/**', (route) => route.fulfill({ headers: cors, json: { elements: [] } }));

  await page.getByLabel('Lieu').fill('Le Crestet');
  await page.getByRole('button', { name: 'Chercher' }).click();
  await page.getByRole('button', { name: 'Le Crestet', exact: true }).click();
  const area = page.getByTestId('area-picker');
  await area.scrollIntoViewIfNeeded();
  // Attend la fin de l'animation de zoom avant de viser.
  await page.waitForTimeout(600);
  const box = (await area.boundingBox())!;
  const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.click(centre.x - 100, centre.y - 90);
  await expect(page.getByText('Clique le coin opposé.')).toBeVisible();
  await page.mouse.click(centre.x + 100, centre.y + 90);
  await expect(page.getByText(/^Zone : \d+ × \d+ m/)).toBeVisible();
  await page.screenshot({ path: `${shots}/admin-zone.png`, fullPage: true });
  await page.getByRole('button', { name: 'Générer la carte' }).click();
  await page.getByRole('button', { name: 'Enregistrer la carte' }).click();
  await expect(page.getByText(/^1:4000, environ/)).toBeVisible();
}

async function clickMap(page: Page, fx: number, fy: number) {
  const box = (await page.getByRole('img', { name: /Carte de course/ }).boundingBox())!;
  await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
}

async function enter(page: Page, code: string, button: 'Partir' | 'Valider') {
  await page.getByPlaceholder('0000').fill(code);
  await page.getByRole('button', { name: button, exact: true }).click();
}

test('de la création de la course aux résultats, en passant par le hors ligne', async ({ browser }) => {
  const errors: string[] = [];
  const admin = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  admin.on('pageerror', (e) => errors.push(e.message));
  admin.on('dialog', (d) => d.accept());

  // L'organisateur crée la course depuis l'interface.
  await admin.goto('/#/admin');
  await admin.getByLabel('E-mail').fill(email);
  await admin.getByLabel('Mot de passe').fill(password);
  await admin.getByRole('button', { name: 'Se connecter' }).click();
  await admin.getByLabel('Nom').fill(eventName);
  await admin.getByLabel("Code d'invitation").fill(invite);
  await admin.getByRole('button', { name: 'Créer la course' }).click();
  await expect(admin.getByRole('heading', { name: eventName })).toBeVisible();

  await generateMap(admin);

  // L'import d'une image reste possible : il remplace la carte générée.
  const map = await fakeMap(admin);
  await admin.getByText('Importer une image à la place').click();
  await admin.locator('input[name=image]').setInputFiles(map.image);
  await admin.locator('input[name=meta]').setInputFiles(map.meta);
  await admin.getByRole('button', { name: "Enregistrer l'image importée" }).click();
  await expect(admin.getByText('1:4000, environ 1000 × 1000 m.')).toBeVisible();

  await admin.getByLabel("Téléphone de l'organisateur").fill('0600000000');
  await admin.getByRole('link', { name: 'Bornes' }).click();
  const places = [[0.2, 0.8], [0.8, 0.2], [0.25, 0.25], [0.55, 0.45], [0.75, 0.75]];
  const items = admin.locator('aside .list li');
  await expect(admin.getByText('Un clic sur la carte ajoute')).toBeVisible();
  for (const [i, [x, y]] of places.entries()) {
    await clickMap(admin, x, y);
    await expect(items).toHaveCount(i + 1);
    await expect(admin.getByLabel('Code à 4 chiffres')).toHaveValue(/^\d{4}$/);
  }
  // Modifier une borne : définition et défi.
  await admin.getByRole('button', { name: /^31 · Borne/ }).click();
  await admin.getByLabel('Définition').fill('angle du mur');
  await admin.getByLabel('Défi (facultatif)').fill('Chantez une chanson');
  await admin.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(admin.getByRole('button', { name: /angle du mur/ })).toBeVisible();

  await admin.getByRole('link', { name: 'Parcours' }).click();
  await admin.getByRole('button', { name: 'Nouveau parcours' }).click();
  await expect(admin.getByRole('heading', { name: /Parcours A/ })).toBeVisible();
  await admin.getByLabel('Variantes').fill('3');
  await admin.getByRole('button', { name: 'Générer des parcours équivalents' }).click();
  await expect(admin.getByRole('button', { name: /^Parcours C/ })).toBeVisible();
  await admin.screenshot({ path: `${shots}/admin-parcours.png` });

  await admin.getByRole('link', { name: 'Affiches' }).click();
  await expect(admin.locator('.poster')).toHaveCount(5);
  await admin.getByLabel('État').selectOption('open');
  await expect(admin.getByLabel('État')).toHaveValue('open');

  // Le porteur de l'équipe s'inscrit sur son téléphone.
  const context = await browser.newContext({
    ...devices['Pixel 7'],
    geolocation: { latitude: 45.002, longitude: 4.603, accuracy: 5 },
    permissions: ['geolocation'],
  });
  const phone = await context.newPage();
  phone.on('pageerror', (e) => errors.push(e.message));
  await phone.goto(`/#/?invite=${invite}`);
  await phone.getByRole('button', { name: 'Continuer' }).click();
  await expect(phone.getByRole('heading', { name: eventName })).toBeVisible();
  await phone.getByLabel("Nom de l'équipe").fill('Les Renards');
  await phone.getByLabel(/Coéquipiers/).fill('Ana, Bo');
  await phone.getByRole('button', { name: "Créer l'équipe" }).click();
  await expect(phone.getByText("pas encore attribué de parcours")).toBeVisible();

  await admin.getByRole('link', { name: 'Équipes' }).click();
  await admin.getByRole('button', { name: 'Répartir les parcours' }).click();
  await expect(admin.getByLabel('Parcours de Les Renards')).not.toHaveValue('');
  await admin.getByLabel('État').selectOption('running');
  await expect(admin.getByLabel('État')).toHaveValue('running');

  await phone.getByRole('button', { name: /la carte et le parcours/ }).click();
  await phone.getByRole('button', { name: 'Autoriser' }).click();
  await expect(phone.getByTestId('ready')).toHaveText('Prêt');
  await phone.screenshot({ path: `${shots}/phone-ready.png`, fullPage: true });

  // Les bonnes réponses, lues côté serveur.
  const team = (await root.from('teams').select('id, course_id, events!inner(invite_code)').eq('events.invite_code', invite).single()).data!;
  const route = (await root.from('course_controls').select('controls(id, number, control_secrets(code))').eq('course_id', team.course_id).order('position')).data as unknown as
    { controls: { number: number; control_secrets: { code: string } } }[];
  const codes = route.map((r) => r.controls.control_secrets.code);
  expect(codes).toHaveLength(5);
  const numbers = route.map((r) => r.controls.number);

  // Toute la course se fait sans réseau, application rechargée en route.
  await expect.poll(() => phone.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await enter(phone, codes[1], 'Partir');
  await expect(phone.getByText('pas la prochaine')).toBeVisible();
  await enter(phone, codes[0], 'Partir');
  await expect(phone.getByTestId('chrono')).toBeVisible();
  await expect(phone.getByTestId('order').getByRole('listitem')).toHaveText([...numbers.slice(1, -1).map(String), 'Arrivée']);
  await expect(phone.getByTestId('next')).toHaveText(`Borne ${numbers[1]}`);
  const wrong = ['0000', '0001', '0002', '0003', '0004', '0005'].find((c) => !codes.includes(c))!;
  await enter(phone, wrong, 'Valider');
  await expect(phone.getByText('Code incorrect.')).toBeVisible();
  await enter(phone, codes[1], 'Valider');
  await expect(phone.getByTestId('next')).toHaveText(`Borne ${numbers[2]}`);

  await phone.reload();
  await expect(phone.getByTestId('next')).toHaveText(`Borne ${numbers[2]}`);
  await expect(phone.getByRole('img', { name: /Carte de course/ })).toBeVisible();
  await expect(phone.getByTestId('pending')).toHaveText('2 à envoyer');
  await phone.screenshot({ path: `${shots}/phone-race.png` });

  await phone.getByRole('button', { name: 'Poche' }).click();
  const unlock = phone.getByRole('button', { name: 'Maintenir pour déverrouiller' });
  await unlock.click({ delay: 1500 });
  await expect(unlock).toBeHidden();

  // Le GPS continue hors ligne : la position part au retour du réseau.
  await context.setGeolocation({ latitude: 45.004, longitude: 4.605, accuracy: 5 });
  for (const [i, code] of codes.slice(2).entries()) {
    await enter(phone, code, 'Valider');
    if (i < 2) await expect(phone.getByTestId('next')).not.toHaveText(`Borne ${numbers[i + 2]}`);
  }
  await expect(phone.getByRole('heading', { name: 'Arrivée !' })).toBeVisible();
  await expect(phone.getByTestId('pending')).toContainText('5 validations à envoyer');

  await context.setOffline(false);
  await expect(phone.getByTestId('pending')).toHaveText('Résultats envoyés à l’organisateur.', { timeout: 30_000 });
  await phone.screenshot({ path: `${shots}/phone-results.png`, fullPage: true });

  // Suivi en direct, corrections, export.
  await admin.getByRole('link', { name: 'Direct' }).click();
  const row = admin.getByTestId('live-Les Renards');
  await expect(row).toContainText('5/5');
  await expect(row.getByRole('img', { name: 'Arrivée' })).toBeVisible();
  await expect(admin.getByTestId('trace')).toHaveCount(1);
  await admin.screenshot({ path: `${shots}/admin-live.png`, fullPage: true });
  const csv = admin.waitForEvent('download');
  await admin.getByRole('button', { name: 'Exporter les résultats (CSV)' }).click();
  expect((await csv).suggestedFilename()).toBe(`${eventName}.csv`);
  await row.getByRole('button', { name: 'Annuler la dernière' }).click();
  await expect(row).toContainText('4/5');
  await row.getByRole('button', { name: 'Valider la suivante' }).click();
  await expect(row).toContainText('5/5');

  await admin.getByLabel('État').selectOption('finished');
  await expect(admin.getByLabel('État')).toHaveValue('finished');
  await phone.reload();
  await expect(phone.getByRole('heading', { name: 'Classement' })).toBeVisible({ timeout: 30_000 });

  // Suppression de la course.
  await admin.getByRole('link', { name: 'Toutes les courses' }).click();
  await admin.locator('li', { hasText: eventName }).getByRole('button', { name: 'Supprimer' }).click();
  await expect(admin.getByRole('link', { name: eventName })).toHaveCount(0);

  expect(errors).toEqual([]);
});
