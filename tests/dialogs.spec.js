import { test, expect, session } from './app.js';

test('shortcuts do nothing behind an open dialog', async ({ app }) => {
  await app.open();
  await app.press('Space');
  await app.page.getByRole('button', { name: 'History', exact: true }).click();
  for (const key of ['Space', 'p', 'Enter']) await app.press(key);
  expect(await app.state()).toMatchObject({ mode: 'lifting', paused: false });
  await expect(app.shown('history-modal')).toBeVisible();
});

test('notes are kept however the dialog closes, even before a session starts', async ({ app }) => {
  await app.open();
  await app.openNotes();
  await app.page.fill('#notes-textarea', 'before');
  await app.press('Escape');
  await app.press('Space');
  expect(await app.state()).toMatchObject({ mode: 'lifting', sessionNotes: 'before' });
  await app.openNotes();
  await app.page.fill('#notes-textarea', 'during');
  await app.page.locator('#notes-modal').click({ position: { x: 5, y: 5 } });
  await expect(app.shown('notes-modal')).toHaveCount(0);
  expect((await app.state()).sessionNotes).toBe('during');
});

test('Enter on Cancel cancels ending, and keeps what was typed', async ({ app }) => {
  await app.open();
  await app.press('Space');
  await app.openEnd();
  await app.page.fill('#end-name', 'Push');
  await app.page.fill('#end-notes', 'draft');
  await app.press('Tab');
  await app.press('Enter');
  await expect(app.shown('end-modal')).toHaveCount(0);
  expect(await app.state()).toMatchObject({ mode: 'lifting', sessionName: 'Push', sessionNotes: 'draft' });
  await expect(app.page.locator('#session-name-input')).toHaveValue('Push');
  await app.openEnd();
  await expect(app.page.locator('#end-notes')).toHaveValue('draft');
});

test('Enter submits the dialogs that have a main action', async ({ app }) => {
  await app.open();
  await app.press('Space');
  await app.press('Space');
  await app.press('e');
  await expect(app.shown('edit-set-modal')).toBeVisible();
  await app.press('Enter');
  await expect(app.shown('edit-set-modal')).toHaveCount(0);
  await app.page.locator('#weight-grid .custom').click();
  await app.page.fill('#custom-value-input', '27.5');
  await app.press('Enter');
  expect((await app.state()).currentWeight).toBe(27.5);
  await app.openEnd();
  await app.page.locator('#end-name').press('Enter');
  expect((await app.state()).mode).toBe('ready');
});

test('a closed dialog does not react to Enter', async ({ app }) => {
  await app.open();
  await app.press('Space');
  await app.end();
  await app.press('Space');
  await app.press('Enter');
  expect(await app.state()).toMatchObject({ mode: 'lifting', sessionNotes: '' });
});

test('the ✕ closes a dialog and keeps what was typed', async ({ app }) => {
  await app.open();
  await app.press('Space');
  await app.openNotes();
  await app.page.fill('#notes-textarea', 'kept');
  await app.page.locator('#notes-modal').getByRole('button', { name: 'Close' }).click();
  await expect(app.shown('notes-modal')).toHaveCount(0);
  expect((await app.state()).sessionNotes).toBe('kept');
  for (const [fn, id] of [['openSettings', 'settings-modal'], ['openHistory', 'history-modal'], ['openEditLastSet', 'edit-set-modal']]) {
    if (fn === 'openEditLastSet') await app.press('Space');
    await app.page.evaluate((name) => window[name](), fn);
    await app.page.locator(`#${id}`).getByRole('button', { name: 'Close' }).click();
    await expect(app.shown(id)).toHaveCount(0);
  }
});

test('a new custom exercise starts with its own weight, not the last one\'s', async ({ app }) => {
  await app.open();
  await app.page.evaluate(() => { selectExercise('Bench'); selectWeight(155); });
  await app.page.locator('#exercise-grid .custom').click();
  await app.page.fill('#custom-exercise-input', 'Dips');
  await app.press('Enter');
  expect(await app.state()).toMatchObject({ currentExercise: 'Dips', currentWeight: 25 });
});

test('names with quotes, backslashes and markup work in every button', async ({ app }) => {
  const name = `Farmer's "carry" \\ <img src=x>`;
  await app.open({ store: {
    'rt-settings': { targets: { Row: 60, [name]: 60 }, quickWeights: { Row: [50], [name]: [40] } },
    'rt-history': [session('2026-12-20T09:00:00', { name })],
  } });
  await app.page.locator('#exercise-grid .chunk', { hasText: 'Farmer' }).click();
  expect(await app.state()).toMatchObject({ currentExercise: name, currentWeight: 40 });

  await app.page.locator('#session-name-input').pressSequentially('farm');
  await app.page.locator('.autocomplete-item').click();
  await expect(app.page.locator('#session-name-input')).toHaveValue(name);
  await app.page.locator('#session-name-input').blur();

  await app.press('Space');
  await app.press('Space');
  await app.press('e');
  await expect(app.page.locator('#edit-exercise-select')).toHaveValue(name);
  await app.press('Escape');

  await app.page.locator('.gear').click();
  const row = app.page.locator('.settings-row', { hasText: 'Farmer' });
  await row.locator('.target-input').fill('2:00');
  await row.locator('.target-input').blur();
  expect((await app.settings()).targets[name]).toBe(120);
  await row.getByRole('button', { name: 'Remove' }).click();
  expect(Object.keys((await app.settings()).targets)).toEqual(['Row']);
  await expect(app.page.locator('img')).toHaveCount(0);
});

test('changing a set\'s exercise keeps the weight that was lifted', async ({ app }) => {
  await app.open();
  await app.page.evaluate(() => { selectExercise('Squat'); selectWeight(225); });
  await app.press('Space');
  await app.press('Space');
  await app.press('e');
  const exercise = app.page.locator('#edit-exercise-select');
  const weight = app.page.locator('#edit-weight');

  // Bench has no 225 among its quick weights
  await exercise.selectOption('Bench');
  await expect(weight).toHaveValue('225');
  await expect(weight.locator('option')).toHaveText(['135', '155', '175', '185', '205', '225']);
  await exercise.selectOption('__custom__');
  await expect(weight).toHaveValue('225');
  await app.page.fill('#edit-exercise-custom', 'Leg press');
  await app.page.locator('#edit-set-modal').getByRole('button', { name: 'Save' }).click();
  expect((await app.state()).setsThisSession[0]).toMatchObject({ exercise: 'Leg press', weight: 225 });
});

test('a weight picked in Edit set stays picked when the exercise changes', async ({ app }) => {
  await app.open();
  await app.press('Space');
  await app.press('Space');
  await app.press('e');
  await app.page.locator('#edit-weight').selectOption('30');
  await app.page.locator('#edit-exercise-select').selectOption('Incline Curl');
  await app.page.locator('#edit-set-modal').getByRole('button', { name: 'Save' }).click();
  expect((await app.state()).setsThisSession[0]).toMatchObject({ exercise: 'Incline Curl', weight: 30 });
});
