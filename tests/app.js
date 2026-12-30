// Opens the built index.html with a clock the test controls, and gives tests short
// names for the things they do most.
import { readFileSync } from 'node:fs';
import { test as base, expect } from '@playwright/test';

export const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
export const URL_ = 'https://rest-timer.test/';
export const PHONE = { width: 375, height: 700 };

export class App {
  constructor(page) {
    this.page = page;
    this.errors = [];
    this.dialogs = [];
    page.on('pageerror', (e) => this.errors.push(e.message));
    page.on('dialog', (d) => { this.dialogs.push(d.message()); d.accept(); });
  }
  // `now` is Denver time. `store` is what's in localStorage before the app loads.
  async open({ now = '2026-12-28T10:00:00', store = {} } = {}) {
    const time = Date.parse(`${now}-07:00`);
    await this.page.clock.install({ time: time - 60_000 });
    await this.page.goto(URL_);
    // Freeze the clock. Otherwise it also runs in real time, and results depend on how
    // fast the machine is. From here on, only wait() moves it.
    await this.page.clock.pauseAt(time);
    if (Object.keys(store).length > 0) {
      await this.page.evaluate((s) => {
        for (const [k, v] of Object.entries(s)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
      }, store);
      await this.reload();
    }
  }
  async reload() {
    await this.page.reload();
    await this.recordChimes();
  }
  async recordChimes() {
    await this.page.evaluate(() => {
      window.chimes = [];
      window.chimeTarget = () => chimes.push('target');
      window.chimeOver = () => chimes.push('over');
    });
  }
  press(key) { return this.page.keyboard.press(key); }
  wait(seconds) { return this.page.clock.runFor(seconds * 1000); }
  chimes() { return this.page.evaluate(() => window.chimes); }
  timer() { return this.page.locator('#timer'); }
  state() { return this.page.evaluate(() => JSON.parse(JSON.stringify(STATE))); }
  settings() { return this.page.evaluate(() => JSON.parse(JSON.stringify(SETTINGS))); }
  stored(key) { return this.page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key); }
  shown(id) { return this.page.locator(`#${id}.show`); }
  // Both dialogs focus a field a moment after opening
  async openEnd() {
    await this.page.locator('#end-btn').click();
    await this.wait(0.1);
  }
  async openNotes() {
    await this.page.getByRole('button', { name: 'Notes' }).click();
    await this.wait(0.1);
  }
  async end() {
    await this.openEnd();
    await this.page.locator('#end-modal').getByRole('button', { name: 'End session' }).click();
  }
}

export const test = base.extend({
  // Serves the page to every tab without a web server
  context: async ({ context }, use) => {
    await context.route('**/*', (route) => (
      route.request().url() === URL_
        ? route.fulfill({ contentType: 'text/html', body: html })
        : route.abort()
    ));
    await use(context);
  },
  app: async ({ page }, use) => {
    const app = new App(page);
    await use(app);
    expect(app.errors, 'uncaught errors in the page').toEqual([]);
  },
  secondTab: async ({ context, app }, use) => {
    const tab = new App(await context.newPage());
    await tab.page.goto(URL_);
    await use(tab);
    expect(tab.errors, 'uncaught errors in the second tab').toEqual([]);
  },
});
export { expect };

// A finished session for seeding history. `start` is Denver time.
export function session(start, extra = {}) {
  return {
    startTime: Date.parse(`${start}-07:00`), duration: 1800, name: 'Session', notes: '',
    sets: [{ setNum: 1, exercise: 'Squat', weight: 135, reps: 5, liftDuration: 20, restAfter: 60, timestamp: 1 }],
    ...extra,
  };
}
