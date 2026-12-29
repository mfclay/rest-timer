import { test, expect, PHONE } from './app.js';

const HOUR = 3600 * 1000;

test('a reload during rest picks up where it left off', async ({ app }) => {
  await app.open();
  await app.page.fill('#session-name-input', 'Push');
  await app.page.locator('#session-name-input').blur();
  await app.press('Space');
  await app.wait(9);
  await app.press('Space');
  await app.wait(20.3);
  await app.reload();
  await app.wait(1);
  await expect(app.timer()).toHaveText('00:21');
  await expect(app.page.locator('#set-counter')).toHaveText('Set 1');
  await expect(app.page.locator('.session-rail-item')).toHaveCount(1);
  await expect(app.page.locator('#session-name-input')).toHaveValue('Push');
});

test('a reload keeps a pause, and changes to weight, reps, notes and sets', async ({ app }) => {
  await app.open();
  for (let i = 0; i < 3; i++) await app.press('Space');
  await app.page.locator('#weight-grid .chunk').nth(1).click();
  await app.page.locator('#reps-grid .chunk').nth(0).click();
  await app.page.locator('.session-rail-item').click();
  await app.page.locator('#edit-reps').selectOption('12');
  await app.page.locator('#edit-set-modal').getByRole('button', { name: 'Save' }).click();
  await app.openNotes();
  await app.page.fill('#notes-textarea', 'felt good');
  await app.page.locator('#notes-modal').getByRole('button', { name: 'Save' }).click();
  await app.wait(7.3);
  await app.press('p');
  const before = await app.timer().textContent();
  await app.wait(30);
  await app.reload();
  await app.wait(5);
  await expect(app.timer()).toHaveText(before);
  await expect(app.page.locator('.paused-badge')).toBeVisible();
  expect(await app.state()).toMatchObject({
    paused: true, currentWeight: 22.5, currentReps: 3, sessionNotes: 'felt good', setsThisSession: [{ reps: 12 }],
  });
});

test('a reload never replays a chime that already played', async ({ app }) => {
  await app.open();
  await app.press('Space');
  await app.press('Space');
  await app.wait(50);
  await app.reload();
  await app.wait(12);
  expect(await app.chimes()).toEqual(['target']);
  await app.reload();
  await app.wait(5);
  expect(await app.chimes()).toEqual([]);
  await app.wait(10);
  expect(await app.chimes()).toEqual(['over']);
  await app.reload();
  await app.wait(5);
  expect(await app.chimes()).toEqual([]);
  await expect(app.page.locator('#state-label')).toHaveText('OVER REST');
});

test('ending a session clears the saved copy', async ({ app }) => {
  await app.open();
  await app.press('Space');
  await app.end();
  await app.reload();
  expect((await app.state()).mode).toBe('ready');
  expect(await app.stored('rt-live')).toBeNull();
  expect(await app.stored('rt-history')).toHaveLength(1);
});

// Written out in full on purpose: this is what older versions saved, so it must keep loading
test('resumes a session saved by an earlier version', async ({ app }) => {
  const t = Date.parse('2026-12-28T09:59:30-07:00');
  await app.open({ store: { 'rt-live': {
    savedAt: t, mode: 'resting', sessionStart: t - 60_000, modeStart: t, currentSetNumber: 1,
    currentExercise: 'Squat', currentWeight: 135, currentReps: 5, sessionName: 'Legs', sessionNotes: '',
    paused: false, pausedAt: null,
    setsThisSession: [{ setNum: 1, exercise: 'Squat', weight: 135, reps: 5, liftDuration: 60, restAfter: null, timestamp: t }],
  } } });
  await expect(app.page.locator('#state-label')).toHaveText('RESTING');
  await expect(app.timer()).toHaveText('00:30');
});

test('an unreadable saved session is ignored', async ({ app }) => {
  await app.open({ store: { 'rt-live': '{bad' } });
  expect((await app.state()).mode).toBe('ready');
});

test.describe('a session left open for hours', () => {
  async function openStale(app) {
    await app.open();
    await app.press('Space');
    await app.wait(30.3);
    await app.press('Space');
    await app.page.evaluate((ms) => {
      const live = JSON.parse(localStorage.getItem('rt-live'));
      for (const k of ['savedAt', 'sessionStart', 'modeStart']) live[k] -= ms;
      localStorage.setItem('rt-live', JSON.stringify(live));
    }, 13 * HOUR);
    await app.reload();
    await expect(app.shown('stale-modal')).toBeVisible();
    expect((await app.state()).mode).toBe('ready');
  }

  test('waits for an answer, then saves', async ({ app }) => {
    await app.page.setViewportSize(PHONE);
    await openStale(app);
    await app.press('Escape');
    await expect(app.shown('stale-modal')).toBeVisible();
    await app.page.getByRole('button', { name: 'Save to history' }).click();
    const history = await app.stored('rt-history');
    expect(history).toMatchObject([{ duration: 30, sets: [{ restAfter: null }] }]);
    expect(await app.stored('rt-live')).toBeNull();
    await app.press('Space');
    expect((await app.state()).mode).toBe('lifting');
  });

  test('can be discarded', async ({ app }) => {
    await openStale(app);
    await app.page.locator('#stale-modal').getByRole('button', { name: 'Discard' }).click();
    expect(await app.stored('rt-history')).toBeNull();
    expect(await app.stored('rt-live')).toBeNull();
  });
});

test('two open tabs stay in step', async ({ app, secondTab }) => {
  await app.page.goto('https://rest-timer.test/');
  const mode = (tab) => async () => (await tab.state()).mode;
  await app.press('Space');
  await expect.poll(mode(secondTab)).toBe('lifting');
  await secondTab.press('Space');
  await expect.poll(mode(app)).toBe('resting');
  await app.page.evaluate(() => { confirmEndSession(); endSession(); });
  await expect.poll(mode(secondTab)).toBe('ready');
  expect(await app.stored('rt-history')).toHaveLength(1);
  expect(await secondTab.page.evaluate(() => history.length)).toBe(1);
});

test('sound works again after a reload once the page is used', async ({ app }) => {
  await app.page.goto('https://rest-timer.test/'); // real clock: audio needs it
  await app.press('Space');
  await app.page.reload();
  await app.page.evaluate(() => {
    window.tones = 0;
    const play = playTone;
    window.playTone = (...args) => { tones++; play(...args); };
  });
  await app.press('Shift');
  await expect.poll(() => app.page.evaluate(() => audioCtx?.state)).toBe('running');
  await app.page.evaluate(() => beep());
  expect(await app.page.evaluate(() => tones)).toBe(1);
});
