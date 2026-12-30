import { existsSync, readFileSync } from 'node:fs';
import { test, expect, session, PHONE } from './app.js';

const openSettings = (app) => app.page.locator('.gear').click();
const status = (app) => app.page.locator('#backup-status');
const toast = (app) => app.page.locator('#toast.show');
const load = (app, data) => app.page.setInputFiles('#import-file', {
  name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(typeof data === 'string' ? data : JSON.stringify(data)),
});
const importIt = (app) => app.page.getByRole('button', { name: 'Import', exact: true }).click();
async function backUp(app) {
  const [download] = await Promise.all([app.page.waitForEvent('download'), app.page.getByRole('button', { name: 'Back up' }).click()]);
  return { name: download.suggestedFilename(), text: readFileSync(await download.path(), 'utf8') };
}
const settings = { globalRest: 90, targets: { 'Dips "wide"': 75 }, quickWeights: { 'Dips "wide"': [0, 10] }, quickReps: [6, 9], sound: false, wake: false, unit: 'kg', coreFilled: true };
const here = [session('2026-12-20T09:00:00', { name: 'Here' }), session('2026-12-22T09:00:00', { name: 'Both, edited here' })];

test('a backup restores everything on another device', async ({ app }) => {
  await app.open({ store: { 'rt-history': here, 'rt-settings': settings } });
  await openSettings(app);
  const { name, text } = await backUp(app);
  expect(name).toBe('rest-timer-backup-2026-12-28.json');
  await expect(toast(app)).toContainText('Backed up');
  await expect(status(app)).toHaveText('Last backup: today');

  await app.page.evaluate(() => localStorage.clear());
  await app.reload();
  await load(app, text);
  await expect(app.shown('import-modal')).toContainText('Made December 28, 2026');
  await expect(app.shown('import-modal')).toContainText('2 sessions');
  await importIt(app);
  await expect(toast(app)).toHaveText('Added 2 sessions and your exercises and settings');
  expect(await app.stored('rt-history')).toEqual(here);
  expect(await app.stored('rt-settings')).toEqual({ ...settings, updatedAt: expect.any(Number) });
  await expect(app.page.locator('#exercise-grid .chunk').first()).toHaveText('Dips "wide"');
  await expect(status(app)).toHaveText('Last backup: today'); // the file it came from
});

test('the file is dated by the local day, not by UTC', async ({ app }) => {
  await app.open({ now: '2026-12-28T20:00:00' });
  await openSettings(app);
  expect((await backUp(app)).name).toBe('rest-timer-backup-2026-12-28.json');
});

test('says when the last backup was, and stands out when one is due', async ({ app }) => {
  const daysAgo = (n) => Date.parse('2026-12-28T10:00:00-07:00') - n * 86_400_000;
  const store = { 'rt-history': [session('2026-11-01T09:00:00'), session('2026-12-27T09:00:00')] };
  await app.open();
  await openSettings(app);
  await expect(status(app)).toHaveText('Not backed up yet');
  await expect(status(app)).not.toHaveClass(/due/); // nothing to lose yet
  for (const [last, text, due] of [
    [null, 'Not backed up yet', true],
    [daysAgo(0), 'Last backup: today', false],
    [daysAgo(1.5), 'Last backup: 2 days ago, 1 session since', false],
    [daysAgo(35), 'Last backup: 5 weeks ago, 1 session since', true],
  ]) {
    await app.page.evaluate(([h, t]) => {
      localStorage.setItem('rt-history', JSON.stringify(h));
      if (t) localStorage.setItem('rt-last-backup', t);
    }, [store['rt-history'], last]);
    await app.reload();
    await openSettings(app);
    await expect(status(app)).toHaveText(text);
    await expect(status(app)).toHaveClass(due ? /due/ : /^backup-status$/);
  }
});

test('importing adds what is missing and leaves the rest alone', async ({ app }) => {
  await app.open({ store: { 'rt-history': here } });
  // The format before 1.6.0: only a list of sessions
  const file = [session('2026-12-22T09:00:00', { name: 'Both' }), session('2026-12-21T09:00:00', { name: 'New' }), { startTime: 'x', sets: [] }, null];
  await load(app, file);
  const dialog = app.shown('import-modal');
  await expect(dialog).toContainText("Adds the 1 this device doesn't have. The other 1 stays as it is here. 2 more couldn't be read and will be skipped.");
  await expect(app.page.locator('#import-settings-row')).toBeHidden();
  await importIt(app);
  await expect(toast(app)).toHaveText('Added 1 session');
  expect((await app.stored('rt-history')).map(s => s.name)).toEqual(['Here', 'New', 'Both, edited here']);
  await load(app, file); // the same file again
  await expect(dialog).toContainText('Every one is already on this device.');
  await expect(app.page.getByRole('button', { name: 'Import', exact: true })).toBeDisabled();
});

test('sessions and settings can be imported separately, or not at all', async ({ app }) => {
  const file = { app: 'rest-timer', version: 2, exportedAt: '2026-12-01T00:00:00Z', settings, history: [session('2026-12-21T09:00:00')] };
  await app.open({ store: { 'rt-history': here } });
  const before = await app.settings();
  await load(app, file);
  await app.press('Escape');
  await expect(app.shown('import-modal')).toHaveCount(0);
  expect(await app.stored('rt-history')).toHaveLength(2);
  await load(app, file);
  await app.page.locator('#import-settings').uncheck();
  await importIt(app);
  expect(await app.stored('rt-history')).toHaveLength(3);
  expect(await app.settings()).toEqual(before);
  await load(app, file);
  await app.press('Enter');
  await expect(toast(app)).toHaveText('Replaced your exercises and settings');
  expect((await app.settings()).targets).toEqual(settings.targets);
});

test('changes nothing if the file is not a backup, or is from a newer version', async ({ app }) => {
  await app.open({ store: { 'rt-history': here } });
  const newer = { app: 'rest-timer', version: 3, history: [session('2026-12-21T09:00:00')] };
  for (const [i, [bad, message]] of [['{oops', 'Could not read'], ['{"a":1}', 'Could not read'], ['null', 'Could not read'], [newer, 'newer version']].entries()) {
    await load(app, bad);
    await expect.poll(() => app.dialogs.length).toBe(i + 1);
    expect(app.dialogs[i]).toContain(message);
  }
  await expect(app.shown('import-modal')).toHaveCount(0);
  expect(await app.stored('rt-history')).toEqual(here);
});

test('damaged settings in a file are repaired or left out', async ({ app }) => {
  await app.open();
  const usable = (raw) => app.page.evaluate((r) => usableSettings(r), raw);
  expect(await usable(undefined)).toBeNull();
  expect(await usable({ targets: { Row: 'x' } })).toBeNull();
  expect(await usable({ targets: { Row: 60, Bad: '1);alert(1' }, quickWeights: { Row: ['1);alert(1'] }, quickReps: 'x', unit: 5, globalRest: 'x' })).toEqual({
    globalRest: null, targets: { Row: 60 }, quickWeights: { Row: [25, 30, 35, 40, 45, 50] }, quickReps: [3, 5, 8, 10, 12], sound: true, wake: true, unit: 'lb',
  });
});

test('the Home Screen files exist and are the size they claim', async () => {
  const file = (path) => new URL(`../${path}`, import.meta.url);
  const { icons } = JSON.parse(readFileSync(file('manifest.webmanifest'), 'utf8'));
  for (const { src, sizes } of [...icons, { src: 'icons/icon-180.png', sizes: '180x180' }]) {
    const png = readFileSync(file(src));
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, src).toBe(sizes);
  }
  const html = readFileSync(file('index.html'), 'utf8');
  for (const [, href] of html.matchAll(/<link rel="(?:icon|manifest|apple-touch-icon)"[^>]*href="([^"]+)"/g)) expect(existsSync(file(href)), href).toBe(true);
});

test.describe('on a phone', () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true });
  test('backing up uses the share sheet, and canceling it is not a backup', async ({ app }) => {
    await app.open({ store: { 'rt-history': here } });
    await app.page.evaluate(() => {
      window.shared = [];
      window.cancel = true;
      Object.defineProperty(navigator, 'canShare', { value: () => true });
      Object.defineProperty(navigator, 'share', { value: async ({ files }) => {
        shared.push(files[0].name);
        if (cancel) throw new DOMException('', 'AbortError');
      } });
    });
    await openSettings(app);
    await app.page.getByRole('button', { name: 'Back up' }).click();
    await expect.poll(() => app.page.evaluate(() => shared)).toEqual(['rest-timer-backup-2026-12-28.json']);
    await expect(status(app)).toHaveText('Not backed up yet');
    await app.page.evaluate(() => { cancel = false; });
    await app.page.getByRole('button', { name: 'Back up' }).click();
    await expect(status(app)).toHaveText('Last backup: today');
  });

  test('the import dialog fits', async ({ app }) => {
    await app.open({ store: { 'rt-history': here } });
    await load(app, { app: 'rest-timer', version: 2, exportedAt: '2026-12-01T00:00:00Z', settings, history: here });
    await expect(app.page.getByRole('button', { name: 'Import', exact: true })).toBeInViewport({ ratio: 1 });
    expect(await app.page.evaluate(() => { const m = document.querySelector('#import-modal .modal'); return m.scrollWidth - m.clientWidth; })).toBeLessThanOrEqual(0);
  });
});
