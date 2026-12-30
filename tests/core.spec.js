import { test, expect, session, PHONE } from './app.js';

const withCore = (start, note, extra = {}) => session(start, { core: { note }, ...extra });
const openHistory = (app) => app.page.getByRole('button', { name: 'History', exact: true }).click();
const endDialog = (app) => app.page.locator('#end-modal');
const pill = (app, name) => app.page.locator('.modal-backdrop.show').getByRole('button', { name, exact: true });
const done = (app) => app.page.locator('.modal-backdrop.show .core-pill[aria-pressed="true"]');

test('core entered when ending a session is saved and shown everywhere in History', async ({ app }) => {
  await app.open();
  await app.press('Space');
  await app.openEnd();
  await app.page.fill('#end-core', '  dead bugs 3×12 ');
  await endDialog(app).getByRole('button', { name: 'End session' }).click();
  expect((await app.stored('rt-history'))[0].core).toEqual({ note: 'dead bugs 3×12' });
  await openHistory(app);
  await expect(app.page.locator('.session-card .core-line')).toHaveText('Coredead bugs 3×12');
  await expect(app.page.locator('#history-side .history-totals')).toContainText('1 of 1with core');
  await app.page.locator('.session-card-head').click();
  await expect(app.page.locator('.core-line')).toContainText('dead bugs 3×12');
});

test('a session without core has no core field, tag or mark', async ({ app }) => {
  await app.open();
  await app.press('Space');
  await app.openEnd();
  await app.page.fill('#end-core', '   ');
  await endDialog(app).getByRole('button', { name: 'End session' }).click();
  expect((await app.stored('rt-history'))[0]).not.toHaveProperty('core');
  await openHistory(app);
  await expect(app.page.locator('.session-card')).toHaveCount(1);
  await expect(app.page.locator('.core-line')).toHaveCount(0);
  await expect(app.page.locator('#history-side .history-totals')).toContainText('0 of 1with core');
  await expect(app.page.locator('.week-row', { hasText: 'Core' })).toHaveCount(0);
});

test('past exercises are offered one by one, newest first, without repeats', async ({ app }) => {
  await app.open({ store: { 'rt-history': [
    withCore('2026-12-10T09:00:00', 'g, h, too old'), withCore('2026-12-20T09:00:00', 'dead bugs 3×12, Plank 2×45s'),
    withCore('2026-12-18T09:00:00', 'plank 2×45s, hollow "hold" 3×20'), withCore('2026-12-14T09:00:00', 'd, e, f'),
    session('2026-12-22T09:00:00'),
  ] } });
  await app.press('Space');
  await app.openEnd();
  await expect(endDialog(app).locator('.core-pill')).toHaveText(['dead bugs 3×12', 'Plank 2×45s', 'hollow "hold" 3×20', 'd', 'e', 'f', 'g', 'h']);
  await expect(done(app)).toHaveCount(0);
});

test('tapping pills highlights them in place and leaves the box empty', async ({ app }) => {
  await app.open({ store: { 'rt-history': [withCore('2026-12-20T09:00:00', 'dead bugs 3×12, plank 2×45s, leg raises')] } });
  await app.press('Space');
  await app.openEnd();
  for (const name of ['leg raises', 'dead bugs 3×12', 'plank 2×45s', 'plank 2×45s']) await pill(app, name).click();
  await expect(endDialog(app).locator('.core-pill')).toHaveText(['dead bugs 3×12', 'plank 2×45s', 'leg raises']);
  await expect(done(app)).toHaveText(['dead bugs 3×12', 'leg raises']);
  await expect(app.page.locator('#end-core')).toHaveValue('');
  await endDialog(app).getByRole('button', { name: 'End session' }).click();
  expect((await app.stored('rt-history'))[1].core).toEqual({ note: 'dead bugs 3×12, leg raises' });
});

test('a new exercise becomes a highlighted pill ahead of the others', async ({ app }) => {
  await app.open({ store: { 'rt-history': [withCore('2026-12-20T09:00:00', 'dead bugs, plank')] } });
  await app.press('Space');
  await app.openEnd();
  const box = app.page.locator('#end-core');
  await box.fill('side plank 2×30s');
  await box.press('Enter');
  await expect(box).toHaveValue('');
  await expect(box).toBeFocused();
  await box.fill(' PLANK , crunches,'); // one it already has, and two at once
  await pill(app, 'Add').click();
  await expect(endDialog(app).locator('.core-pill')).toHaveText(['PLANK', 'crunches', 'side plank 2×30s', 'dead bugs']);
  await expect(done(app)).toHaveText(['PLANK', 'crunches', 'side plank 2×30s']);
  await expect(pill(app, 'Add')).toBeHidden();
  await box.fill('typed, not added'); // still counts
  await endDialog(app).getByRole('button', { name: 'End session' }).click();
  expect((await app.stored('rt-history'))[1].core.note).toBe('PLANK, crunches, side plank 2×30s, typed, not added');
});

test('core entered in Notes mid-session survives a reload and appears when ending', async ({ app }) => {
  await app.open();
  await app.press('Space');
  await app.openNotes();
  await app.page.fill('#notes-core', 'plank');
  await app.press('Escape');
  await app.reload();
  await openHistory(app);
  await expect(app.page.locator('.session-card.active .core-line')).toContainText('plank');
  await app.press('Escape');
  await app.openEnd();
  await expect(done(app)).toHaveText(['plank']);
  await app.page.fill('#end-core', 'crunches');
  await endDialog(app).getByRole('button', { name: 'Cancel' }).click();
  await app.openNotes();
  await expect(done(app)).toHaveText(['plank', 'crunches']);
  await app.press('Escape');
  await app.end();
  await app.press('Space');
  await app.openNotes();
  await expect(pill(app, 'plank')).toBeVisible(); // offered, but not carried into the next session
  await expect(done(app)).toHaveCount(0);
});

test('a session left open for hours keeps its core when saved', async ({ app }) => {
  await app.open();
  await app.press('Space');
  await app.openNotes();
  await app.page.fill('#notes-core', 'plank');
  await app.press('Escape');
  await app.wait(4 * 3600);
  await app.reload();
  await app.page.getByRole('button', { name: 'Save to history' }).click();
  expect(await app.stored('rt-history')).toMatchObject([{ core: { note: 'plank' } }]);
});

test('Enter in an empty core field moves to notes instead of ending the session', async ({ app }) => {
  await app.open();
  await app.press('Space');
  await app.openEnd();
  await app.page.locator('#end-core').press('Enter');
  await expect(app.page.locator('#end-notes')).toBeFocused();
  expect((await app.state()).mode).toBe('lifting');
});

test.describe('editing a finished session', () => {
  const history = [
    session('2026-12-20T09:00:00', { name: 'Legs', notes: 'heavy' }),
    withCore('2026-12-22T09:00:00', 'plank', { name: 'Push' }),
  ];
  const open = async (app, name) => {
    await app.open({ store: { 'rt-history': history } });
    await openHistory(app);
    await app.page.locator('.session-card-head', { hasText: name }).click();
    await app.page.locator('.detail-edit').click();
  };

  test('adds core to one session and leaves everything else alone', async ({ app }) => {
    await open(app, 'Legs');
    await expect(app.page.locator('#edit-notes')).toHaveValue('heavy');
    await pill(app, 'plank').click();
    await app.page.locator('#history-modal').getByRole('button', { name: 'Save' }).click();
    await expect(app.page.locator('.session-card-detail .core-line')).toContainText('plank');
    expect(await app.stored('rt-history')).toEqual([{ ...history[0], core: { note: 'plank' }, updatedAt: expect.any(Number) }, history[1]]);
  });

  test('turning off the last pill removes core', async ({ app }) => {
    await open(app, 'Push');
    await pill(app, 'plank').click();
    await app.page.locator('#history-modal').getByRole('button', { name: 'Save' }).click();
    expect((await app.stored('rt-history'))[1]).not.toHaveProperty('core');
  });

  test('Cancel discards; closing or moving on keeps', async ({ app }) => {
    await open(app, 'Push');
    await app.page.fill('#edit-core', 'wrong');
    await app.page.locator('#history-modal').getByRole('button', { name: 'Cancel' }).click();
    expect(await app.stored('rt-history')).toEqual(history);
    await app.page.locator('.detail-edit').click();
    await app.page.fill('#edit-core', 'kept by moving on');
    await app.page.locator('.session-card-head', { hasText: 'Legs' }).click(); // opening another keeps it too
    await expect(app.page.locator('.session-card').first()).toContainText('kept by moving on');
    await app.page.locator('.session-card-head', { hasText: 'Push' }).click();
    await app.page.locator('.detail-edit').click();
    await app.page.fill('#edit-notes', 'kept by Esc');
    await app.press('Escape');
    expect((await app.stored('rt-history'))[1]).toMatchObject({ notes: 'kept by Esc', core: { note: 'plank, kept by moving on' } });
  });
});

test('CSV has a core column, and a row for a session with no sets', async ({ app }) => {
  await app.open({ store: { 'rt-history': [withCore('2026-12-20T09:00:00', 'plank "x"', { sets: [] })] } });
  const csv = await app.page.evaluate(async () => {
    let blob;
    const create = URL.createObjectURL;
    URL.createObjectURL = (b) => { blob = b; return create.call(URL, b); };
    exportCSV();
    return blob.text();
  });
  const [header, row] = csv.split('\n');
  expect(header).toContain('"session_notes","session_core","set_num"');
  expect(row).toContain('"Session","","plank ""x""",""');
});

test('markup in a core note is shown as text', async ({ app }) => {
  const note = '<img src=x onerror="document.title=\'bad\'">';
  await app.open({ store: { 'rt-history': [withCore('2026-12-20T09:00:00', note)] } });
  await openHistory(app);
  await expect(app.page.locator('.session-card .core-line')).toContainText(note);
  await app.page.locator('.session-card-head').click();
  await app.page.locator('.detail-edit').click();
  await expect(done(app)).toHaveText([note]);
  await expect(app.page.locator('#history-modal img')).toHaveCount(0);
});

test.describe('on a phone', () => {
  test.use({ viewport: PHONE });
  test('a long core note fits every dialog', async ({ app }) => {
    await app.open({ store: { 'rt-history': [withCore('2026-12-20T09:00:00', 'dead bugs 3×12, plank 2×45s, hollow hold 3×20, leg raises 3×15')] } });
    await app.press('Space');
    const fits = async (what) => {
      const extra = await app.page.evaluate(() => {
        const modal = document.querySelector('.modal-backdrop.show .modal');
        return modal.scrollWidth - modal.clientWidth;
      });
      expect(extra, what).toBeLessThanOrEqual(0);
    };
    for (const fn of ['confirmEndSession', 'openNotes', 'openHistory']) {
      await app.page.evaluate((name) => window[name](), fn);
      await fits(fn);
      if (fn !== 'openHistory') await app.press('Escape');
    }
    await app.page.locator('.session-card-head').last().click();
    await fits('detail');
    await app.page.locator('.detail-edit').click();
    await fits('edit form');
    await expect(app.page.locator('#edit-core')).toBeInViewport();
    await expect(app.page.locator('#history-modal').getByRole('button', { name: 'Save' })).toBeInViewport();
  });
});
