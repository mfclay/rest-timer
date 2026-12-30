import { test, expect, session } from './app.js';

test('labels sessions by calendar day', async ({ app }) => {
  await app.open({
    now: '2026-12-28T08:00:00',
    store: { 'rt-history': [
      session('2026-12-28T00:10:00', { name: 'A' }), session('2026-12-27T23:00:00', { name: 'B' }),
      session('2026-12-22T23:00:00', { name: 'C' }), session('2026-12-21T09:00:00', { name: 'D' }),
    ] },
  });
  await app.page.getByRole('button', { name: 'History', exact: true }).click();
  await expect(app.page.locator('.session-card-name')).toHaveText(['Today · A', 'Yesterday · B', 'Tuesday · C', 'Dec 21 · D']);
});

test('counts calendar days across a clock change', async ({ app }) => {
  await app.open({ now: '2026-03-09T08:00:00' });
  const days = await app.page.evaluate(() => [new Date(2026, 2, 8, 1), new Date(2026, 2, 7, 23)].map(calendarDaysAgo));
  expect(days).toEqual([1, 2]);
});

test('opens a session from the list and from the calendar', async ({ app }) => {
  await app.open({ store: { 'rt-history': [session('2026-12-20T09:00:00', { name: 'Legs', notes: 'heavy' })] } });
  await app.page.getByRole('button', { name: 'History', exact: true }).click();
  await app.page.locator('.session-card').click();
  await expect(app.page.locator('.detail-title')).toHaveText('Legs');
  await expect(app.page.locator('.detail-notes')).toContainText('heavy');
  await expect(app.page.locator('.detail-totals')).toContainText('675 lb');
  await app.page.locator('.detail-back').click();
  await app.page.locator('.cal-day.worked').click();
  await expect(app.page.locator('.detail-title')).toHaveText('Legs');
});

// Runs an export and returns the file's text
function exported(app, fn) {
  return app.page.evaluate(async (name) => {
    let blob;
    const create = URL.createObjectURL;
    URL.createObjectURL = (b) => { blob = b; return create.call(URL, b); };
    window[name]();
    URL.createObjectURL = create;
    return blob.text();
  }, fn);
}

test('CSV keeps zeros and escapes quotes', async ({ app }) => {
  const set = { setNum: 1, exercise: 'Farmer "carry"', weight: 0, reps: 10, liftDuration: 0, restAfter: null, timestamp: 1 };
  await app.open({ store: { 'rt-history': [session('2026-12-20T09:00:00', { name: 'Leg "day", heavy', notes: 'line 1\nline 2', sets: [set] })] } });
  expect(await exported(app, 'exportCSV')).toContain('"Leg ""day"", heavy","line 1\nline 2","","1","Farmer ""carry""","0","10","0",""');
});

test('a JSON export imports back unchanged', async ({ app }) => {
  const history = [session('2026-12-20T09:00:00'), session('2026-12-22T09:00:00', { name: 'Two' })];
  await app.open({ store: { 'rt-history': history } });
  const file = await exported(app, 'exportJSON');
  await app.page.evaluate(() => localStorage.clear());
  await app.reload();
  await app.page.setInputFiles('#import-file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(file) });
  await expect.poll(() => app.stored('rt-history')).toEqual(history);
});

test('deletes one session, after asking', async ({ app }) => {
  const history = [session('2026-12-20T09:00:00', { name: 'Legs' }), session('2026-12-22T09:00:00', { name: 'Test' })];
  await app.open({ store: { 'rt-history': history } });
  await app.page.getByRole('button', { name: 'History', exact: true }).click();
  await app.page.locator('.session-card', { hasText: 'Test' }).click();
  await app.page.evaluate(() => { window.realConfirm = window.confirm; window.confirm = () => false; });
  await app.page.getByRole('button', { name: 'Delete session' }).click();
  expect(await app.stored('rt-history')).toEqual(history);
  await app.page.evaluate(() => { window.confirm = window.realConfirm; });
  await app.page.getByRole('button', { name: 'Delete session' }).click();
  expect(app.dialogs).toEqual(['Delete "Test" from December 22, with its 1 set? This can\'t be undone.']);
  await expect(app.page.locator('.session-card')).toHaveCount(1);
  expect(await app.stored('rt-history')).toEqual([history[0]]);
});

test('the session in progress has no Delete button', async ({ app }) => {
  await app.open();
  await app.press('Space');
  await app.page.getByRole('button', { name: 'History', exact: true }).click();
  await app.page.locator('.session-card.active').click();
  await expect(app.page.locator('.detail-head')).toBeVisible();
  await expect(app.page.getByRole('button', { name: 'Delete session' })).toHaveCount(0);
});
