import { test, expect } from './app.js';

// Phones with the browser's bars showing, a tablet, and laptop windows
const SIZES = [[360, 640], [375, 667], [390, 664], [600, 900], [820, 1180], [844, 390], [1280, 720], [1440, 789], [1512, 860], [1920, 1080]];

test('nothing on the main screen is cut off', async ({ app }) => {
  await app.open();
  await app.press('Space');
  for (let i = 0; i < 9; i++) await app.press('Space');
  await app.wait(5);
  expect((await app.state()).mode).toBe('resting');
  for (const [width, height] of SIZES) {
    await app.page.setViewportSize({ width, height });
    const cut = await app.page.evaluate(() => {
      const stage = document.querySelector('.stage').getBoundingClientRect();
      const outside = ['#state-label', '#timer', '#timer-meta', '#primary-btn', '.session-rail-item.recent'].filter(sel => {
        const r = document.querySelector(sel).getBoundingClientRect();
        return r.top < stage.top || r.bottom > stage.bottom || r.left < 0 || r.right > innerWidth;
      });
      const app = document.querySelector('.app');
      const page = document.scrollingElement;
      // Very short screens may scroll; the rest must fit
      const fits = getComputedStyle(document.body).overflowY === 'auto' || app.scrollHeight <= page.clientHeight;
      return fits ? outside : [...outside, 'page'];
    });
    expect(cut, `${width}×${height}`).toEqual([]);
  }
});

test('the last set shows its exercise, weight and reps at every width', async ({ app }) => {
  await app.open();
  await app.page.evaluate(() => { selectExercise('Shoulder Shrug'); selectWeight(22.5); selectReps(12); });
  for (let i = 0; i < 4; i++) await app.press('Space');
  for (const [width, height, cards] of [[375, 667, 1], [768, 1024, 1], [900, 900, 2], [1280, 800, 2]]) {
    await app.page.setViewportSize({ width, height });
    const visible = app.page.locator('.session-rail-item:visible');
    await expect(visible, `${width}`).toHaveCount(cards);
    await expect(visible.last().locator('.rail-load')).toHaveText('22.5 × 12');
    const clipped = await visible.last().evaluate(el => {
      const load = el.querySelector('.rail-load').getBoundingClientRect();
      return load.width === 0 || load.right > el.getBoundingClientRect().right;
    });
    expect(clipped, `${width}`).toBe(false);
  }
});

test('the timer stays put when a session starts', async ({ app }) => {
  await app.open();
  const before = await app.timer().boundingBox();
  await app.press('Space');
  expect((await app.timer().boundingBox()).y).toBe(before.y);
});
