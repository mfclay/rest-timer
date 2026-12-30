import { test, expect, session, PHONE } from './app.js';

const openHistory = (app) => app.page.getByRole('button', { name: 'History', exact: true }).click();
const range = (app, name) => app.page.locator('#history-range').getByRole('button', { name }).click();
// sets('Bench', '100x5 110x5') -> set objects
const sets = (exercise, text) => text.split(' ').map((t, i) => {
  const [weight, reps] = t.split('x').map(Number);
  return { setNum: i + 1, exercise, weight, reps, liftDuration: 20, restAfter: 60, timestamp: 1 };
});
const lift = (start, exercise, text, extra = {}) => session(start, { sets: sets(exercise, text), ...extra });

test('labels sessions by calendar day', async ({ app }) => {
  await app.open({
    now: '2026-12-28T08:00:00',
    store: { 'rt-history': [
      session('2026-12-28T00:10:00', { name: 'A' }), session('2026-12-27T23:00:00', { name: 'B' }),
      session('2026-12-22T23:00:00', { name: 'C' }), session('2026-12-21T09:00:00', { name: 'D' }),
    ] },
  });
  await app.page.getByRole('button', { name: 'History', exact: true }).click();
  await expect(app.page.locator('.session-card-date')).toHaveText(['Today', 'Yesterday', 'Tue, Dec 22', 'Mon, Dec 21']);
  await expect(app.page.locator('.session-card-name')).toHaveText(['A', 'B', 'C', 'D']);
});

test('counts calendar days across a clock change', async ({ app }) => {
  await app.open({ now: '2026-03-09T08:00:00' });
  const days = await app.page.evaluate(() => [new Date(2026, 2, 8, 1), new Date(2026, 2, 7, 23)].map(calendarDaysAgo));
  expect(days).toEqual([1, 2]);
});

test('a session opens in place to show every set, and closes again', async ({ app }) => {
  await app.open({ store: { 'rt-history': [session('2026-12-20T09:00:00', { name: 'Legs', notes: 'heavy' })] } });
  await openHistory(app);
  await expect(app.page.locator('.session-card')).toContainText('"heavy"');
  await app.page.locator('.session-card').click({ position: { x: 5, y: 45 } }); // anywhere on the card
  await expect(app.page.locator('.detail-notes')).toContainText('heavy');
  await expect(app.page.locator('.detail-group')).toContainText('1 set · 675 lb');
  await expect(app.page.locator('.detail-set')).toHaveText(/135 × 5\s*rest 01:00/);
  await app.page.locator('.detail-group').click(); // reading it doesn't close it
  await expect(app.page.locator('.detail-group')).toBeVisible();
  await app.page.locator('.session-card-head').click();
  await expect(app.page.locator('.detail-group')).toHaveCount(0);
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
  await app.page.locator('.session-card-head', { hasText: 'Test' }).click();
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
  await app.page.locator('.session-card.active .session-card-head').click();
  await expect(app.page.locator('.detail-date')).toBeVisible();
  await expect(app.page.getByRole('button', { name: 'Delete session' })).toHaveCount(0);
});

test('compares each best set with the time before', async ({ app }) => {
  await app.open({ store: { 'rt-history': [
    lift('2026-12-10T09:00:00', 'Bench', '80x10 100x5'), // about 117 either way: 100x5 is just ahead
    lift('2026-12-12T09:00:00', 'Bench', '100x5'),
    lift('2026-12-14T09:00:00', 'Bench', '90x12 60x12'),
    lift('2026-12-16T09:00:00', 'Bench', '90x10'),
    lift('2026-12-18T09:00:00', 'Bench', '90x11'), // better than last time, but not the best yet
  ] } });
  await openHistory(app);
  await expect(app.page.locator('.lift-sets')).toHaveText(['90 × 11', '90 × 10', '90 × 12', '100 × 5', '100 × 5']);
  await expect(app.page.locator('.lift-trend')).toHaveText(['▲', '▼', '▲', '=', '']);
  await expect(app.page.locator('.best-yet')).toHaveCount(1);
  await expect(app.page.locator('.session-card').nth(2)).toContainText('Best yet');
});

test('an exercise without weight is measured by reps', async ({ app }) => {
  await app.open({ store: { 'rt-history': [lift('2026-12-10T09:00:00', 'Pullup', '0x8 0x6'), lift('2026-12-12T09:00:00', 'Pullup', '0x9 0x9')] } });
  await openHistory(app);
  await expect(app.page.locator('.lift-sets')).toHaveText(['9 reps', '8 reps']);
  await expect(app.page.locator('.lift-trend').first()).toHaveText('▲');
  await app.page.locator('.week-row', { hasText: 'Pullup' }).click();
  await app.page.getByRole('button', { name: 'Total reps' }).click();
  await expect(app.page.locator('.chart-label').first()).toHaveText('18 reps');
});

test('picking an exercise narrows the chart, calendar and list to it', async ({ app }) => {
  await app.open({ store: { 'rt-history': [
    lift('2026-08-05T09:00:00', 'Bench', '95x10'), lift('2026-12-01T09:00:00', 'Bench', '100x10'), lift('2026-12-02T09:00:00', 'Row', '50x10'),
    lift('2026-12-08T09:00:00', 'Bench', '90x10 90x12'), lift('2026-12-09T09:00:00', 'Row', '55x10'),
  ] } });
  await openHistory(app);
  await expect(app.page.locator('#history-side .cal-day.worked')).toHaveText(['1', '2', '8', '9']);
  await app.page.locator('.week-row', { hasText: 'Bench' }).click();
  await expect(app.page.locator('.focus-head h2')).toHaveText('Bench');
  await expect(app.page.locator('.stat-tiles .stat')).toHaveText([/90 × 12\s*last time, Dec 8/, /100 × 10\s*all-time best, Dec 1/, /2\s*sessions in this range/]);
  await expect(app.page.locator('.chart-dot')).toHaveCount(2);
  await expect(app.page.locator('#history-side .cal-day.worked')).toHaveText(['1', '8']);
  await expect(app.page.locator('.lift-sets')).toHaveText([/90 × 10\s*90 × 12/, '100 × 10']);
  await range(app, 'All');
  await expect(app.page.locator('.chart-dot')).toHaveCount(3);
  await expect(app.page.locator('.chart-line')).toHaveCount(1); // no line across the long break
  await app.page.locator('.progress-chart').hover();
  await expect(app.page.locator('#history-tip')).toBeVisible();
  await app.page.getByRole('button', { name: 'Everything' }).click();
  await expect(app.page.locator('.session-card')).toHaveCount(5);
  // The name on a card does the same
  await app.page.locator('.lift-name', { hasText: 'Row' }).first().click();
  await expect(app.page.locator('.focus-head h2')).toHaveText('Row');
});

test('the weekly grid counts sets, and leaves out one-offs until asked', async ({ app }) => {
  await app.open({ store: { 'rt-history': [ // today is Monday, December 28
    lift('2026-12-19T09:00:00', 'Bench', '90x10'), lift('2026-12-20T09:00:00', 'Bench', '90x10 90x10 90x10 90x10 90x10'),
    lift('2026-12-26T23:30:00', 'Bench', '90x10'), lift('2026-12-22T09:00:00', 'Typo', '1x1'),
  ] } });
  await openHistory(app);
  await range(app, '4 weeks');
  const bench = app.page.locator('.week-row', { hasText: 'Bench' }).locator('i');
  await expect(bench).toHaveCount(4);
  expect(await bench.evaluateAll(cells => cells.map(c => c.dataset.tip))).toEqual(['0 sets', '1 set', '6 sets', '0 sets']);
  await expect(bench.nth(2)).toHaveClass('level-2');
  await expect(app.page.locator('.week-row', { hasText: 'Typo' })).toHaveCount(0);
  await app.page.getByRole('button', { name: 'Show 1 more' }).click();
  await expect(app.page.locator('.week-row', { hasText: 'Typo' })).toBeVisible();
});

test('Core has its own view, by kind', async ({ app }) => {
  const core = (start, note) => session(start, { core: { note } });
  await app.open({ store: { 'rt-history': [core('2026-12-20T09:00:00', 'Plank 2×45s, dead bugs 3 x 12'), core('2026-12-21T09:00:00', 'plank ×4'), session('2026-12-22T09:00:00')] } });
  await openHistory(app);
  await app.page.locator('.week-row', { hasText: 'Core' }).click();
  await expect(app.page.locator('.stat-tiles .stat')).toHaveText([/2×\s*plank/, /1×\s*dead bugs/]);
  await expect(app.page.locator('.session-card')).toHaveCount(2);
});

test('clicking a day marks it even when the list has nowhere to scroll', async ({ app }) => {
  await app.open({ store: { 'rt-history': [lift('2026-12-20T09:00:00', 'Bench', '90x10'), lift('2026-12-22T09:00:00', 'Bench', '90x10')] } });
  await openHistory(app);
  const marked = app.page.locator('#history-side .cal-day.current');
  await expect(marked).toHaveCount(0);
  for (const day of ['20', '22', '20']) {
    await app.page.locator('#history-side .cal-day', { hasText: day }).click();
    await expect(marked).toHaveText(day);
  }
});

test('the calendar follows the list, and a day goes to its session', async ({ app }) => {
  const days = ['12-22', '12-18', '12-14', '12-10', '12-06', '12-02', '10-28', '10-24', '10-20', '10-16', '10-12', '10-08'];
  await app.open({ store: { 'rt-history': days.map(d => lift(`2026-${d}T09:00:00`, 'Bench', '90x10', { name: d })) } });
  await openHistory(app);
  const month = app.page.locator('.month-name');
  await expect(month).toHaveText('December 2026');
  await app.page.getByRole('button', { name: 'Earlier' }).click(); // skips November, which has none
  await expect(month).toHaveText('October 2026');
  await expect(app.page.locator('.gap-note')).toHaveText('5 weeks off');
  await app.page.locator('#history-side .cal-day', { hasText: '20' }).click();
  await expect(app.page.locator('.session-card', { hasText: '10-20' })).toBeInViewport();
  await expect(app.page.locator('#history-side .cal-day.current')).toHaveText('20');
  await expect(app.page.getByRole('button', { name: 'Earlier' })).toBeDisabled();
  // The jump ends at the bottom of the list. From there, scrolling by hand moves nothing, but
  // the calendar still goes back to following the list.
  await expect.poll(() => app.page.evaluate(() => {
    const main = document.getElementById('history-main');
    return main.scrollHeight - main.clientHeight - main.scrollTop;
  })).toBeLessThanOrEqual(1);
  await app.page.locator('#history-main').hover();
  await app.page.mouse.wheel(0, 2000);
  await expect(app.page.locator('#history-side .cal-day.current')).toHaveText('8');
});

test('an exercise name with quotes and markup works everywhere in History', async ({ app }) => {
  const name = `Farmer's "carry" \\ <img src=x>`;
  await app.open({ store: { 'rt-history': [lift('2026-12-20T09:00:00', name, '50x10'), lift('2026-12-22T09:00:00', name, '55x10')] } });
  await openHistory(app);
  await app.page.locator('.week-row', { hasText: 'Farmer' }).click();
  await expect(app.page.locator('.focus-head h2')).toHaveText(name);
  await expect(app.page.locator('.chart-dot')).toHaveCount(2);
  await app.page.locator('.session-card-head').first().click();
  await expect(app.page.locator('.detail-group-name')).toHaveText(name);
  await expect(app.page.locator('#history-modal img')).toHaveCount(0);
});

test('deleting the last session with an exercise leaves its view', async ({ app }) => {
  await app.open({ store: { 'rt-history': [lift('2026-12-20T09:00:00', 'Typo', '1x1'), lift('2026-12-22T09:00:00', 'Bench', '90x10')] } });
  await openHistory(app);
  await app.page.locator('.week-row', { hasText: 'Typo' }).click();
  await app.page.locator('.session-card-head').click();
  await app.page.getByRole('button', { name: 'Delete session' }).click();
  await expect(app.page.locator('.focus-head')).toHaveCount(0);
  await expect(app.page.locator('.session-card')).toHaveCount(1);
});

test.describe('importing', () => {
  const load = (app, data) => app.page.setInputFiles('#import-file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(typeof data === 'string' ? data : JSON.stringify(data)) });
  const here = [session('2026-12-20T09:00:00', { name: 'Here' }), session('2026-12-22T09:00:00', { name: 'Both, edited here' })];

  test('adds what is missing and leaves the rest alone', async ({ app }) => {
    await app.open({ store: { 'rt-history': here } });
    const file = [session('2026-12-22T09:00:00', { name: 'Both' }), session('2026-12-21T09:00:00', { name: 'New' }), { startTime: 'x', sets: [] }, null];
    await load(app, file);
    await expect.poll(() => app.dialogs).toEqual(["Added 1 session. 1 already here was left as it is. 2 couldn't be read and were skipped."]);
    expect((await app.stored('rt-history')).map(s => s.name)).toEqual(['Here', 'New', 'Both, edited here']);
    await load(app, file); // the same file again
    await expect.poll(() => app.dialogs.length).toBe(2);
    expect(app.dialogs[1]).toContain('Added 0 sessions.');
    expect(await app.stored('rt-history')).toHaveLength(3);
  });

  test('changes nothing if the file is not an export', async ({ app }) => {
    await app.open({ store: { 'rt-history': here } });
    for (const [i, bad] of ['{oops', '{"a":1}'].entries()) {
      await load(app, bad);
      await expect.poll(() => app.dialogs.length).toBe(i + 1);
      expect(app.dialogs[i]).toContain('nothing was imported');
    }
    expect(await app.stored('rt-history')).toEqual(here);
  });
});

test.describe('on a phone', () => {
  test.use({ viewport: PHONE });
  test('each month has its calendar in the list, and nothing is too wide', async ({ app }) => {
    const history = ['2026-10-05', '2026-10-06', '2026-12-05', '2026-12-06'].map(d => lift(`${d}T09:00:00`, 'Single Arm Dumbbell Shoulder Raise', '22.5x12 22.5x12 22.5x12 22.5x12 22.5x12 22.5x12', { name: 'A very long session name that goes on' }));
    await app.open({ store: { 'rt-history': history } });
    await openHistory(app);
    await expect(app.page.locator('.month-calendar')).toHaveCount(2);
    await expect(app.page.locator('.month-calendar').first()).toBeVisible();
    await expect(app.page.locator('#history-side')).toBeHidden();
    const fits = async (what) => expect(await app.page.evaluate(() => {
      const main = document.getElementById('history-main');
      const modal = main.closest('.modal');
      return Math.max(main.scrollWidth - main.clientWidth, modal.scrollWidth - modal.clientWidth);
    }), what).toBeLessThanOrEqual(0);
    await fits('overview');
    await app.page.locator('.session-card-head').first().click();
    await fits('open session');
    await app.page.locator('.week-row', { hasText: 'Single' }).click();
    await fits('exercise');
  });
});
