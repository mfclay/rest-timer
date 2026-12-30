// Sync through a real server, with each device as its own browser. tests/sync.spec.js covers the
// rules in more detail.
import { test as base, expect, session } from '../tests/app.js';
import { pageFor } from './server.js';

const test = base.extend({
  // Opens a device: `await device('owner', history)`. No user means signed out.
  device: async ({ browser }, use) => {
    const contexts = [];
    const errors = [];
    await use(async (user, history) => {
      const context = await browser.newContext({ timezoneId: 'America/Denver', locale: 'en-US' });
      contexts.push(context);
      if (history) await context.addInitScript((h) => { if (!localStorage.getItem('rt-history')) localStorage.setItem('rt-history', JSON.stringify(h)); }, history);
      const page = await context.newPage();
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('dialog', (d) => d.accept());
      await page.goto(pageFor(user));
      await expect.poll(() => status(page)).not.toBe('Connecting…');
      return page;
    });
    for (const context of contexts) await context.close();
    expect(errors, 'uncaught errors in a page').toEqual([]);
  },
});
const status = (page) => page.locator('#sync-status').textContent();
const names = (page) => page.evaluate(() => history.map((s) => s.name));
const finishSession = async (page, name) => {
  await page.keyboard.press('Space');
  await page.locator('#end-btn').click();
  await page.fill('#end-name', name);
  await page.locator('#end-modal').getByRole('button', { name: 'End session' }).click();
};

test('sessions, edits and deletions reach the other device by themselves', async ({ device }) => {
  const laptop = await device('owner', [session('2026-12-01T09:00:00', { name: 'From before' })]);
  await expect.poll(() => status(laptop)).toBe('Up to date');
  const phone = await device('owner');
  await expect.poll(() => names(phone)).toContain('From before');

  await finishSession(phone, 'On the phone');
  await expect.poll(() => names(laptop)).toContain('On the phone');

  await laptop.getByRole('button', { name: 'History', exact: true }).click();
  await laptop.locator('.session-card-head', { hasText: 'On the phone' }).click();
  await laptop.getByRole('button', { name: 'Add core or notes' }).click();
  await laptop.fill('#edit-notes', 'edited on the laptop');
  await laptop.locator('.detail-form').getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => phone.evaluate(() => history.find((s) => s.name === 'On the phone').notes)).toBe('edited on the laptop');

  await laptop.getByRole('button', { name: 'Delete session' }).click();
  await expect.poll(() => names(phone)).not.toContain('On the phone');
  await phone.reload();
  await expect.poll(() => status(phone)).toBe('Up to date');
  expect(await names(phone)).not.toContain('On the phone');
});

test('a new exercise reaches the other device', async ({ device }) => {
  const laptop = await device('owner');
  const phone = await device('owner');
  await expect.poll(() => status(phone)).toBe('Up to date');
  await laptop.locator('#exercise-grid .custom').click();
  await laptop.fill('#custom-exercise-input', 'Dips');
  await laptop.keyboard.press('Enter');
  await expect.poll(() => phone.evaluate(() => Object.keys(SETTINGS.targets))).toContain('Dips');
});

test('a workout with no connection is kept, and sent when it returns', async ({ device }) => {
  const phone = await device('owner');
  const laptop = await device('owner');
  await expect.poll(() => status(phone)).toBe('Up to date');
  await phone.context().setOffline(true);
  await finishSession(phone, 'No signal');
  expect(await names(phone)).toContain('No signal');
  expect(await names(laptop)).not.toContain('No signal');
  await phone.context().setOffline(false);
  await expect.poll(() => names(laptop), { timeout: 20_000 }).toContain('No signal');
  await expect.poll(() => status(phone)).toBe('Up to date');
});

test('nobody else can see or save anything', async ({ device }) => {
  const mine = session('2026-12-02T09:00:00', { name: "Stranger's" });
  const stranger = await device('stranger', [mine]);
  const visitor = await device(null, [mine]);
  await expect.poll(() => status(stranger)).toBe("This account can't sync here.");
  await expect.poll(() => status(visitor)).toContain('Sign in with Google');
  for (const page of [stranger, visitor]) {
    expect(await names(page)).toEqual(["Stranger's"]); // the timer still works, on this device only
    // Straight to the server, past the app's own checks
    const refused = await page.evaluate((s) => account.backend.save({ sessions: [{ startTime: s.startTime, updatedAt: 1, deleted: false, json: '{}' }], settings: null }).then(() => 'saved', (e) => e.message), mine);
    expect(refused).toContain("can't save here");
  }
  const owner = await device('owner');
  await expect.poll(() => status(owner)).toBe('Up to date');
  expect(await names(owner)).not.toContain("Stranger's");
});

test('signing out keeps the sessions on the device, and signing in catches up', async ({ device }) => {
  const phone = await device('owner');
  const laptop = await device('owner');
  await expect.poll(() => status(phone)).toBe('Up to date');
  const before = await names(phone);
  await phone.locator('.gear').click();
  await phone.getByRole('button', { name: 'Sign out' }).click();
  await expect.poll(() => status(phone)).toContain('Sign in with Google');
  expect(await names(phone)).toEqual(before);
  await phone.keyboard.press('Escape');
  await finishSession(phone, 'While signed out');
  await phone.locator('.gear').click();
  await phone.getByRole('button', { name: 'Sign in' }).click();
  await expect.poll(() => names(laptop)).toContain('While signed out');
});

test('has what a Home Screen icon needs, and the app\'s fonts', async ({ device }) => {
  const page = await device(null);
  const found = await page.evaluate(async () => {
    const get = async (url) => { const r = await fetch(url); return { url, ok: r.ok, type: r.headers.get('content-type'), body: await r.clone().json().catch(() => null) }; };
    const manifest = await get(document.querySelector('link[rel=manifest]').href);
    const icons = [...manifest.body.icons.map((i) => i.src), document.querySelector('link[rel=apple-touch-icon]').href];
    return { manifest, icons: await Promise.all(icons.map(get)), font: !!document.querySelector('link[href*="fonts.googleapis.com/css2"]') };
  });
  expect(found.manifest.body.display).toBe('standalone');
  expect(found.icons.map((i) => `${i.ok} ${i.type}`)).toEqual(Array(4).fill('true image/png'));
  expect(found.font).toBe(true);
});
