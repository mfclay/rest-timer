// The app's side of sync, against a pretend account shared by two browsers.
// lakebed-tests/ covers the real server.
import { test as base, expect, session, App, html, URL_ } from './app.js';

const at = (text) => Date.parse(`${text}-07:00`);
// The same rule as lakebed/server: a save only replaces an older version
class Account {
  sessions = new Map();
  settings = null;
  saves = 0;
  down = false;
  devices = [];
  save({ sessions, settings }) {
    if (this.down) throw new Error('down');
    this.saves += 1;
    for (const s of sessions) if (s.updatedAt > (this.sessions.get(s.startTime)?.updatedAt ?? -1)) this.sessions.set(s.startTime, s);
    if (settings && settings.updatedAt > (this.settings?.updatedAt ?? -1)) this.settings = settings;
  }
  data() { return { sessions: [...this.sessions.values()], settings: this.settings }; }
  async signIn(app) {
    await app.page.exposeFunction('saveToAccount', (changes) => this.save(changes));
    await app.page.evaluate(() => connectAccount({ save: saveToAccount, signIn: () => { window.asked = 'in'; }, signOut: () => { window.asked = 'out'; } }));
    this.devices.push(app);
    await this.push(app);
  }
  // Tells a device what the account has now, as a live query would
  async push(app) {
    await app.page.evaluate((data) => accountChanged({ status: 'in', userId: 'me', data }), this.data());
    await expect.poll(() => app.page.evaluate(() => account.sending)).toBe(false);
  }
}
// `phone` is a second device: its own storage, not only another tab
const test = base.extend({
  account: async ({}, use) => use(new Account()),
  phone: async ({ browser }, use) => {
    const context = await browser.newContext({ timezoneId: 'America/Denver', locale: 'en-US' });
    await context.route('**/*', (route) => (route.request().url() === URL_ ? route.fulfill({ contentType: 'text/html', body: html }) : route.abort()));
    const phone = new App(await context.newPage());
    await use(phone);
    expect(phone.errors, 'uncaught errors on the phone').toEqual([]);
    await context.close();
  },
});
const names = async (app) => ((await app.stored('rt-history')) ?? []).map(s => s.name);
const status = (app) => app.page.locator('#sync-status');

test('without an account, there is no sign of sync', async ({ app }) => {
  await app.open();
  await app.page.locator('.gear').click();
  await expect(app.page.locator('#sync-section')).toBeHidden();
  await expect(app.page.locator('.gear')).not.toHaveClass(/attention/);
});

test('two devices end up with each other\'s sessions', async ({ app, phone, account }) => {
  await app.open({ store: { 'rt-history': [session('2026-12-20T09:00:00', { name: 'Laptop' })] } });
  await phone.open({ store: { 'rt-history': [session('2026-12-21T09:00:00', { name: 'Phone' })] } });
  await account.signIn(app);
  await account.signIn(phone);
  await account.push(app);
  expect(await names(app)).toEqual(['Laptop', 'Phone']);
  expect(await names(phone)).toEqual(['Laptop', 'Phone']);
  const { saves } = account;
  await account.push(phone); // nothing new, so nothing is sent
  expect(account.saves).toBe(saves);

  // A session finished on one shows up on the other
  await phone.press('Space');
  await phone.end();
  await expect.poll(() => account.sessions.size).toBe(3);
  await account.push(app);
  expect(await names(app)).toEqual(['Laptop', 'Phone', 'Untitled']);
});

test('the newest edit wins, whichever device syncs first', async ({ app, phone, account }) => {
  const shared = session('2026-12-20T09:00:00', { name: 'Shared' });
  await app.open({ now: '2026-12-28T10:00:00', store: { 'rt-history': [{ ...shared, notes: 'older edit', updatedAt: at('2026-12-26T09:00:00') }] } });
  await phone.open({ store: { 'rt-history': [{ ...shared, notes: 'newer edit', updatedAt: at('2026-12-27T09:00:00') }] } });
  await account.signIn(phone);
  await account.signIn(app);
  expect((await app.stored('rt-history'))[0].notes).toBe('newer edit');
  // Editing on this device now beats both
  await app.page.getByRole('button', { name: 'History', exact: true }).click();
  await app.page.locator('.session-card-head').click();
  await app.page.getByRole('button', { name: 'Edit core and notes' }).click();
  await app.page.fill('#edit-notes', 'newest edit');
  await app.page.locator('.detail-form').getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => account.sessions.get(shared.startTime).json).toContain('newest edit');
  await account.push(phone);
  expect((await phone.stored('rt-history'))[0].notes).toBe('newest edit');
});

test('looking at an edit form without changing it is not an edit', async ({ app }) => {
  await app.open({ store: { 'rt-history': [session('2026-12-20T09:00:00', { notes: 'x' })] } });
  await app.page.getByRole('button', { name: 'History', exact: true }).click();
  await app.page.locator('.session-card-head').click();
  await app.page.getByRole('button', { name: 'Edit core and notes' }).click();
  await app.page.locator('.detail-form').getByRole('button', { name: 'Save' }).click();
  expect((await app.stored('rt-history'))[0]).not.toHaveProperty('updatedAt');
});

test('a deleted session stays deleted on every device, unless it is imported again', async ({ app, phone, account }) => {
  const history = [session('2026-12-20T09:00:00', { name: 'Gone' }), session('2026-12-21T09:00:00', { name: 'Kept' })];
  await app.open({ store: { 'rt-history': history } });
  await phone.open({ store: { 'rt-history': history } });
  await account.signIn(app);
  await account.signIn(phone);
  await app.page.getByRole('button', { name: 'History', exact: true }).click();
  await app.page.locator('.session-card-head', { hasText: 'Gone' }).click();
  await app.page.getByRole('button', { name: 'Delete session' }).click();
  await expect.poll(() => account.sessions.get(history[0].startTime).deleted).toBe(true);
  await account.push(phone);
  expect(await names(phone)).toEqual(['Kept']);
  await account.push(app);
  expect(await names(app)).toEqual(['Kept']);

  await phone.page.setInputFiles('#import-file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(history)) });
  await phone.page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect.poll(() => account.sessions.get(history[0].startTime).deleted).toBe(false);
  await account.push(app);
  expect(await names(app)).toEqual(['Gone', 'Kept']);
});

test('signing in on a new device takes the account\'s settings, and keeps exercises added there', async ({ app, phone, account }) => {
  await app.open({ store: { 'rt-settings': { targets: { Row: 90 }, quickWeights: { Row: [50] }, quickReps: [7], unit: 'kg', sound: false, wake: true } } });
  await account.signIn(app);
  await phone.open();
  await phone.page.evaluate(() => { toggleWake(); SETTINGS.targets.Dips = 75; SETTINGS.quickWeights.Dips = [10]; saveSettings(); });
  await account.signIn(phone);
  expect(await phone.settings()).toMatchObject({ targets: { Row: 90, Dips: 75 }, quickWeights: { Row: [50], Dips: [10] }, quickReps: [7], unit: 'kg', sound: false, wake: true });
  expect(Object.keys((await phone.settings()).targets)).toEqual(['Row', 'Dips']);
  await account.push(app);
  expect((await app.settings()).targets).toEqual({ Row: 90, Dips: 75 });
  // From then on the newest wins
  await app.page.evaluate(() => deleteExercise('Dips'));
  await expect.poll(() => account.settings.json).not.toContain('Dips');
  await account.push(phone);
  expect((await phone.settings()).targets).toEqual({ Row: 90 });
});

test('a new device with nothing changed does not send its defaults', async ({ app, account }) => {
  await app.open();
  await account.signIn(app);
  expect(account.settings).toBeNull();
});

test('keeps trying when the server is down', async ({ app, account }) => {
  await app.open({ store: { 'rt-history': [session('2026-12-20T09:00:00')] } });
  account.down = true;
  await account.signIn(app);
  await app.page.locator('.gear').click();
  await expect(status(app)).toHaveText("Couldn't sync. Trying again soon.");
  await expect(app.page.locator('.gear')).toHaveClass(/attention/);
  account.down = false;
  await app.wait(31);
  await expect(status(app)).toHaveText('Up to date');
  await expect(app.page.locator('.gear')).not.toHaveClass(/attention/);
  expect(account.sessions.size).toBe(1);
});

test('an edit wins over the version it replaces, even from a clock that runs behind', async ({ app, account }) => {
  const ahead = session('2026-12-20T09:00:00', { notes: 'from a fast clock', updatedAt: at('2026-12-28T10:05:00') });
  await app.open({ now: '2026-12-28T10:00:00', store: { 'rt-history': [ahead] } });
  await account.signIn(app);
  await app.page.getByRole('button', { name: 'History', exact: true }).click();
  await app.page.locator('.session-card-head').click();
  await app.page.getByRole('button', { name: 'Edit core and notes' }).click();
  await app.page.fill('#edit-notes', 'edited after');
  await app.page.locator('.detail-form').getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => account.sessions.get(ahead.startTime).json).toContain('edited after');
});

test('a large history goes in several calls, none too big', async ({ app, account }) => {
  const sets = Array.from({ length: 30 }, (_, i) => ({ setNum: i + 1, exercise: 'Shoulder Raise', weight: 22.5, reps: 12, liftDuration: 30, restAfter: 60, timestamp: 1700000000000 + i }));
  const history = Array.from({ length: 60 }, (_, i) => session('2026-12-20T09:00:00', { startTime: 1700000000000 + i, sets }));
  await app.open({ store: { 'rt-history': history } });
  const sizes = [];
  const save = account.save.bind(account);
  account.save = (changes) => { sizes.push(JSON.stringify(changes).length); save(changes); };
  await account.signIn(app);
  expect(account.sessions.size).toBe(60);
  expect(sizes.length).toBeGreaterThan(2);
  expect(Math.max(...sizes)).toBeLessThan(60_000);
});

test('says when sign-in has run out, but not after signing out on purpose', async ({ app, account }) => {
  await app.open();
  await account.signIn(app);
  const gear = app.page.locator('.gear');
  const signedOut = () => app.page.evaluate(() => accountChanged({ status: 'out' }));
  await signedOut();
  await expect(gear).toHaveClass(/attention/);
  const dot = () => gear.evaluate(el => getComputedStyle(el, '::after').display);
  expect(await dot()).toBe('block');
  await app.press('Space'); // not during a workout
  expect(await dot()).toBe('none');
  await gear.click();
  await expect(status(app)).toContainText('Signed out. New sessions stay on this device');
  await app.page.locator('#sync-button').click();
  expect(await app.page.evaluate(() => asked)).toBe('in');

  await account.push(app);
  await app.page.locator('#sync-button').click();
  expect(await app.page.evaluate(() => asked)).toBe('out');
  await signedOut();
  await expect(gear).not.toHaveClass(/attention/);
  await expect(status(app)).toContainText('Sign in with Google');
});
