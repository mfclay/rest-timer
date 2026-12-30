import { test, expect } from './app.js';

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
