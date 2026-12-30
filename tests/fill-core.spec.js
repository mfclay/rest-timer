import { test, expect, session } from './app.js';

const note = (start, notes, extra = {}) => session(start, { notes, ...extra });
const button = (app) => app.page.locator('#fill-core-btn');
const openSettings = (app) => app.page.evaluate(() => openSettings());

test('suggests core from the ways it gets written', async ({ app }) => {
  await app.open();
  const guesses = {
    '4x ab ball': 'ab ball ×4', 'abballz x3': 'ab ball ×3', 'crunchballs': 'ab ball', 'quick, 5x plankers': 'planks ×5',
    'plank 3x45s': 'planks 3×45s', '4-5x planks': 'planks ×4-5', 'floor ab stuff': 'floor abs', 'floor abs, leg lifts': 'floor abs, leg lifts',
    'some core': 'abs', 'dead bugs 3 x 12': 'dead bugs 3×12', 'crunches': 'crunches', 'ab work': 'abs',
    'no abs': null, 'No core today': null, 'felt strong': null, 'after basketball': null, 'gym floor was wet': null, '': null,
  };
  const got = await app.page.evaluate(notes => Object.fromEntries(notes.map(n => [n, guessCore(n)])), Object.keys(guesses));
  expect(got).toEqual(guesses);
});

test('fills in what is checked, once, and never changes notes', async ({ app }) => {
  const history = [
    note('2026-12-10T09:00:00', '4x planks'), note('2026-12-12T09:00:00', 'ab ball, sore'), note('2026-12-14T09:00:00', 'no abs'),
    note('2026-12-16T09:00:00', 'planks', { core: { note: 'already' } }), note('2026-12-18T09:00:00', 'floor abs'),
  ];
  await app.open({ store: { 'rt-history': history } });
  await openSettings(app);
  await expect(button(app)).toHaveText('Fill in core from past notes (3 sessions)');
  await button(app).click();
  const rows = app.page.locator('.fill-row');
  await expect(rows).toHaveCount(3); // newest first
  await rows.nth(0).getByRole('checkbox').uncheck();
  await rows.nth(1).locator('.modal-input').fill('ab ball ×6');
  await app.press('Escape'); // closing keeps the changes
  expect(await app.stored('rt-history')).toEqual(history);
  await openSettings(app);
  await button(app).click();
  await expect(rows.nth(1).locator('.modal-input')).toHaveValue('ab ball ×6');
  await app.page.getByRole('button', { name: 'Fill in 2 sessions' }).click();
  expect(await app.stored('rt-history')).toEqual([
    { ...history[0], core: { note: 'planks ×4' }, updatedAt: expect.any(Number) },
    { ...history[1], core: { note: 'ab ball ×6' }, updatedAt: expect.any(Number) },
    ...history.slice(2),
  ]);
  await app.reload();
  await openSettings(app);
  await expect(button(app)).toBeHidden();
});

test('is not offered when no notes mention core', async ({ app }) => {
  await app.open({ store: { 'rt-history': [note('2026-12-10T09:00:00', 'felt strong')] } });
  await openSettings(app);
  await expect(button(app)).toBeHidden();
});
