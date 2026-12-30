import { readFileSync } from 'node:fs';
import { test, expect, session, PHONE } from './app.js';

const openSettings = (app) => app.page.locator('.gear').click();
const add = async (app, name, target = '') => {
  await app.page.fill('#new-exercise', name);
  await app.page.fill('#new-target', target);
  await app.page.locator('.add-btn').click();
};

test('shows the version from package.json', async ({ app }) => {
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  await app.open();
  await openSettings(app);
  await expect(app.page.locator('#app-version')).toHaveText(new RegExp(`^Version ${version.replaceAll('.', '\\.')} · [0-9a-f]{7}$`));
});

test('new exercises rest for 1:00, and reset removes them', async ({ app }) => {
  await app.open();
  await openSettings(app);
  await add(app, 'Dip');
  expect((await app.settings()).targets.Dip).toBe(60);
  await app.page.getByRole('button', { name: 'Reset to defaults' }).click();
  expect((await app.settings()).targets).not.toHaveProperty('Dip');
});

test('adding an exercise again keeps its weights', async ({ app }) => {
  await app.open();
  await openSettings(app);
  await add(app, 'Squat', '2:30');
  await add(app, 'Squat');
  const { targets, quickWeights } = await app.settings();
  expect(targets.Squat).toBe(150);
  expect(quickWeights.Squat).toEqual([135, 185, 225, 275]);
});

test('older saved settings still load', async ({ app }) => {
  await app.open({ store: { 'rt-settings': { targets: { Foo: 90 }, quickWeights: { Foo: [5] }, quickReps: [4], sound: false, wake: true, unit: 'kg' } } });
  expect(await app.settings()).toMatchObject({ globalRest: null, targets: { Foo: 90 }, sound: false, unit: 'kg' });
});

test('damaged data is set aside and reported once', async ({ app }) => {
  await app.open({ store: { 'rt-history': '{bad json', 'rt-settings': 'null' } });
  const saved = await app.page.evaluate(() => ({ ...localStorage }));
  const kept = Object.fromEntries(Object.entries(saved).map(([k, v]) => [k.replace(/\d+$/, ''), v]));
  expect(kept).toEqual({ 'rt-history-corrupt-': '{bad json', 'rt-settings-corrupt-': 'null' });
  expect(app.dialogs).toEqual([expect.stringContaining('settings and workout history')]);
  await app.reload();
  expect(app.dialogs).toHaveLength(1);
});

test.describe('on a phone', () => {
  test.use({ viewport: PHONE });

  test('no dialog is wider than the screen', async ({ app }) => {
    await app.open({ store: { 'rt-history': [session('2026-12-20T09:00:00')] } });
    await app.press('Space');
    for (const fn of ['openSettings', 'openHistory', 'openNotes', 'confirmEndSession']) {
      await app.page.evaluate((name) => window[name](), fn);
      const overflow = await app.page.evaluate(() => {
        const modal = document.querySelector('.modal-backdrop.show .modal');
        return modal.scrollWidth - modal.clientWidth;
      });
      expect(overflow, fn).toBeLessThanOrEqual(0);
      await app.press('Escape');
    }
  });

  test('sound, export and the version come before the exercise list', async ({ app }) => {
    await app.open();
    await app.page.evaluate(() => openSettings());
    await expect(app.page.locator('#sound-toggle')).toBeInViewport({ ratio: 1 });
    await expect(app.page.getByRole('button', { name: 'Export JSON' })).toBeInViewport({ ratio: 1 });
    await expect(app.page.locator('#app-version')).toBeInViewport({ ratio: 1 });
  });

  test('picking an exercise, then a weight, moves to the next tab', async ({ app }) => {
    await app.open();
    await app.page.locator('#exercise-grid .chunk').nth(1).click();
    await expect(app.page.locator('#weight-grid')).toBeVisible();
    await app.page.locator('#weight-grid .chunk').nth(1).click();
    await expect(app.page.locator('#reps-grid')).toBeVisible();
    expect(await app.state()).toMatchObject({ currentExercise: 'Incline Curl', currentWeight: 22.5 });
  });
});
