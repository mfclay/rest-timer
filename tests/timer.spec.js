import { test, expect } from './app.js';

test('runs through a set, a rest and the next set', async ({ app }) => {
  await app.open();
  await expect(app.page.locator('#state-label')).toHaveText('READY');
  await app.press('Space');
  await app.wait(20.5);
  await app.press('Space');
  await expect(app.page.locator('#state-label')).toHaveText('RESTING');
  await app.wait(30.5);
  await app.press('Space');
  const { mode, currentSetNumber, setsThisSession } = await app.state();
  expect({ mode, currentSetNumber }).toEqual({ mode: 'lifting', currentSetNumber: 2 });
  expect(setsThisSession).toMatchObject([{ setNum: 1, exercise: 'Standing Curl', weight: 20, reps: 10, liftDuration: 20, restAfter: 30 }]);
});

test('chimes at the target, then again 15 seconds over', async ({ app }) => {
  await app.open();
  await app.recordChimes();
  await app.press('Space');
  await app.press('Space');
  await app.wait(59);
  expect(await app.chimes()).toEqual([]);
  await app.wait(2);
  expect(await app.chimes()).toEqual(['target']);
  await app.wait(20);
  expect(await app.chimes()).toEqual(['target', 'over']);
  await expect(app.page.locator('#state-label')).toHaveText('OVER REST');
});

test('pause stops the clock and resume continues it', async ({ app }) => {
  await app.open();
  await app.press('Space');
  await app.wait(5.3);
  await app.press('p');
  await app.wait(100);
  await expect(app.timer()).toHaveText('00:05');
  await app.press('p');
  await app.wait(3);
  await expect(app.timer()).toHaveText('00:08');
});

test('a pause does not carry into the next set, or count in lift and rest', async ({ app }) => {
  await app.open();
  await app.press('Space');
  await app.wait(20.3);
  await app.press('p');
  await app.wait(100);
  await app.press('Space');
  await app.wait(1.3);
  await expect(app.timer()).toHaveText('00:01');
  await app.wait(28.5);
  await app.press('p');
  await app.wait(500);
  await app.press('Space');
  await app.wait(2.3);
  await expect(app.timer()).toHaveText('00:02');
  const { paused, setsThisSession } = await app.state();
  expect(paused).toBe(false);
  expect(setsThisSession[0]).toMatchObject({ liftDuration: 20, restAfter: 29 });
});

test('ending while paused leaves the next session clean', async ({ app }) => {
  await app.open();
  await app.press('Space');
  await app.wait(5.3);
  await app.press('p');
  await app.wait(50);
  await app.end();
  const [saved] = await app.stored('rt-history');
  expect(saved.sets[0].liftDuration).toBe(5);
  expect(saved.duration).toBe(55); // session length includes pauses
  await app.press('Space');
  await app.wait(3.3);
  await expect(app.timer()).toHaveText('00:03');
});

test('discarding during rest drops the last set', async ({ app }) => {
  await app.open();
  for (let i = 0; i < 3; i++) await app.press('Space'); // set 1, rest, set 2
  await app.press('Space');
  await app.page.getByRole('button', { name: 'Discard set' }).click();
  expect(await app.state()).toMatchObject({ mode: 'lifting', currentSetNumber: 2, setsThisSession: [{ setNum: 1 }] });
});

test('clicking the stage advances; clicking a set opens it for editing', async ({ app }) => {
  await app.open();
  await app.press('Space');
  await app.timer().click();
  expect((await app.state()).mode).toBe('resting');
  await app.page.locator('.session-rail-item').click();
  await expect(app.shown('edit-set-modal')).toBeVisible();
  expect((await app.state()).mode).toBe('resting');
  await app.page.locator('#edit-reps').selectOption('12');
  await app.page.locator('#edit-set-modal').getByRole('button', { name: 'Save' }).click();
  expect(await app.state()).toMatchObject({ mode: 'resting', setsThisSession: [{ reps: 12 }] });
});

test('Begin session keeps what was picked first', async ({ app }) => {
  await app.open();
  const pick = (grid, name) => app.page.locator(`#${grid}-grid`).getByRole('button', { name, exact: true }).click();
  await pick('exercise', 'Iso Curl');
  await pick('weight', '30');
  await pick('reps', '8');
  await app.press('Space');
  expect(await app.state()).toMatchObject({ mode: 'lifting', currentExercise: 'Iso Curl', currentWeight: 30, currentReps: 8 });
  // The next session starts fresh, and fills in what wasn't picked
  await app.end();
  await pick('exercise', 'Incline Curl');
  await app.press('Space');
  expect(await app.state()).toMatchObject({ currentExercise: 'Incline Curl', currentWeight: 20, currentReps: 10 });
});

test('an exercise removed after picking it is not used', async ({ app }) => {
  await app.open();
  await app.page.evaluate(() => { selectExercise('Bench'); deleteExercise('Bench'); });
  await app.press('Space');
  expect(await app.state()).toMatchObject({ currentExercise: 'Standing Curl', currentWeight: 20 });
});

test('a default weight of 0 counts as a weight', async ({ app }) => {
  await app.open();
  await app.press('Space');
  await app.page.evaluate(() => selectExercise('Pullup'));
  await expect(app.page.locator('#weight-grid .active')).toHaveText('0');
  await app.press('Space');
  expect((await app.state()).setsThisSession[0].weight).toBe(0);
});
