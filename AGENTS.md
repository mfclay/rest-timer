# Rest Timer: agent instructions

Read [REST-TIMER.md](REST-TIMER.md) for how the app works, and
[docs/review-and-plan.md](docs/review-and-plan.md) for the plan and its ground rules.

- **Never edit `index.html`.** It's generated. Change the files in `src/`, run `npm run build`,
  and commit both.
- Run `npm install` once, then `npm test` before every commit. It checks that `index.html` matches
  `src/`, then runs the browser tests in your installed Chrome.
- Add or update a test in `tests/` for every change in behavior.
- Raise `version` in `package.json` in every PR that changes the app, then rebuild. Settings
  shows it.
- If `index.html` conflicts in a merge, resolve `src/` and rebuild. Don't fix it by hand.
- The app has no framework and no runtime dependencies. npm packages are for testing only.
