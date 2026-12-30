# Rest Timer: code review and implementation plan

Written 2026-12-28 from a full read of `index.html`, `REST-TIMER.md` and `lakebed-version/`.
This is a hand-off for a new session: it holds the findings, the decisions already made, and a
phased plan. The owner wants every item here done.

**Revised 2026-12-28** after a second read against the code. Changes are marked *(revised)*, and
B12–B15 are new.

Line numbers refer to `index.html` as it stood on `main` at `0f19ae8` plus the uncommitted
favicon `<link>` (line 7). Earlier edits shift them, so search for the function name if a
number looks off. The code now lives in `src/js/`.

---

## Ground rules for whoever picks this up

- **Keep the current UI.** The owner built the clean, minimal interface over many rounds and
  likes it. Don't restyle anything this plan doesn't call for. New UI must stay out of the main
  screen during a workout.
- **Edit `src/`, never `index.html`.** The build joins `src/` into the one file that ships (decided
  2026-12-28). Still no framework and no runtime dependencies. See `REST-TIMER.md`.
- **Raise `version` in `package.json`** in every PR that changes the app, then rebuild.
  It shows in Settings, under Data, so the owner can tell which version their phone has.
- **Use US English** in code comments, commit messages and docs.
- **Branches use bare kebab-case names with no prefix**, e.g. `fix-pause-and-live-session`,
  `core-workout-tracking`. Never `feat/…` or `fix/…`.
- **Git identity** is already set locally to the `mfclay` noreply address. The remote uses the
  `github-mfclay-rest-timer` SSH alias. Don't touch either. Leave `gh` unauthenticated.
- **Real workout data lives in the browser**, under `localStorage` on whatever origin the owner
  uses (`mfclay.github.io` on their phone, most likely). Opening `index.html` from disk uses a
  separate `file://` storage, so local testing can't damage real history. Still, any change to
  load, migrate or import code must keep old data readable: test it against a JSON export of the
  real history before shipping.
- **Turn each phase's manual checks into tests** in `tests/` where a desktop browser can run them
  (`npm test`). The phone layout is ≤599px. Sound, screen wake and installing still need a phone.

### Work already in progress elsewhere

- **The favicon** is now the first commit on `fix-pause-and-live-session`. *(revised)*
- **A worktree at `~/Source/REST-TIMER-agents-md`** (branch `share-instructions-via-agents-md`,
  no commits yet) has an uncommitted change: `lakebed-version/rest-timer/CLAUDE.md` replaced with
  `@AGENTS.md`. Phase 6 removes `lakebed-version/` from `main`, so settle that branch first. Ask
  the owner whether to finish it, fold it into Phase 6, or drop it.

---

## Findings

### Bugs

| # | Severity | Problem | Where |
|---|---|---|---|
| B1 | High | **A reload loses the session in progress.** Only settings and finished history are saved. A reload, or the phone's browser dropping the tab between sets, discards the whole workout. | `STATE` at 1346, storage at 1371–1381 |
| B2 | High | **Pause carries over into the next set.** `finishLifting` (1793), `startNextSet` (1811), `beginSession` (1775) and `resetSession` (2331) never clear `STATE.paused`/`pausedAt`. Pressing Space or tapping the stage while paused shows `-1:-3`-style garbage. After resuming, the timer runs behind permanently, so the chime is late and the logged `restAfter` is too short. Pause → End session → Begin session starts the new session broken the same way. Paused time is also counted in `liftDuration`/`restAfter`. | 1661–1674, 1793–1821, 2331 |
| B3 | Medium | **Shortcuts fire behind open modals.** The keydown handler only checks whether an input has focus. With History or Settings open, Space runs `primaryAction`, and P and E work too. | 2433–2475 |
| B4 | Medium | **Import overwrites all history with no confirmation.** The only check is `Array.isArray`. Choosing the same file twice does nothing because the file input is never reset. Settings (targets, quick weights, reps) are never exported, so a new device starts from scratch. | 2403–2430 |
| B5 | Low | **"Today"/"Yesterday" are computed in 24-hour steps.** A session from 10pm last night shows as "Today" at 8am. | 2264–2270 |
| B6 | Low | **The CSV export drops zeros and escapes badly.** `set.weight \|\| ''` writes weight `0` (Pullup) as blank, and the same applies to reps and durations. Only notes are quote-escaped, so a `"` in a session or exercise name breaks the row. | 2376–2401 |
| B7 | Low | **Corrupted storage stops the app from loading.** `JSON.parse` in `loadSettings`/`loadHistory` has no `try/catch`. | 1371–1381 |
| B8 | Low | **Defaults can be modified.** On first run with no stored settings, `{ ...DEFAULT_SETTINGS }` is a shallow copy, so `SETTINGS.targets` *is* `DEFAULT_SETTINGS.targets`. Adding or removing an exercise changes the defaults, and "Reset to defaults" then keeps the change until the next reload. | 1371–1375, 2035–2041 |
| B9 | Low | **The fallback rest target disagrees with the defaults.** `180` is hard-coded in `getRestTarget`, `saveEditedSet`, `setCustomExercise` and `addExercise`, while every default target is `60` (except Pooping, 600). `addExercise` also has a `'3:00'` fallback, matched by the `3:00` placeholder on `#new-target`. *(revised)* | 1384, 1739, 1941, 2013 |
| B10 | Low | **Exercise names break inline handlers.** Handlers are built as strings, e.g. `onclick="selectExercise('${escapeAttr(name)}')"`, and `escapeAttr` only escapes `'`, so a name containing `"` or `\` breaks its button. The Edit set dropdown inserts exercise names without escaping at all. An imported file could inject markup, including through fields expected to be numbers (`reps` and `startTime` are inserted raw). *(revised)* | 1532, 1646–1647, 1691, 1972–1973, 2365 |
| B11 | Low | **Typed notes can be lost silently.** Esc closes the Notes dialog and drops unsaved text. This matters more once notes and core are used mid-session. The End session dialog has the same problem: Cancel or Esc drops everything typed there. *(revised)* | 2043–2051, 2292–2297, 2438 |
| B12 | Medium | **Weight 0 is stored as "no weight".** `quickWeights[…]?.[0] \|\| null` turns Pullup's default `0` into `null`, so a Pullup set logs no weight unless `0` is tapped by hand. Fixing the CSV export (B6) alone doesn't help, because the zero never reaches it. *(new)* | 1784, 1885 |
| B13 | Low | **Notes typed before Begin session are erased.** The Notes button works in Ready, but `beginSession` clears `sessionNotes`. *(new)* | 1780 |
| B14 | Low | **Enter on a focused Cancel button submits the dialog.** The Enter handler doesn't check for a focused button, so tabbing to Cancel in End session and pressing Enter ends the session. *(new)* | 2446–2459 |
| B15 | Low | **Re-adding an existing exercise in Settings erases its quick weights.** `addExercise` overwrites `quickWeights[name]` without checking. *(new)* | 2009–2015 |
| B16 | Low | **The Add button in Settings is cut off on phones.** The name field won't shrink, so the row runs past the edge of the dialog. *(new)* | `.add-row` |
| B17 | Medium | **A closed dialog's button can still fire.** The button clicked last keeps focus while hidden. Click End session, start another session, press Enter, and the new session ends. *(new)* | `closeModal` |

### Structure (no user-visible bug yet, but the cause of B1/B2/B10)

- **S1: No single place handles mode changes.** Each transition sets `mode`/`modeStart` by hand.
  `endSession` copies the set-logging code from `finishLifting` (2302–2312) and the rest-closing
  code from `startNextSet` (2313–2316). One `transition()` function would settle the pause, save
  the live session and render.
- **S2: Event handlers are built as strings** inside rendered HTML. Replace them with
  `data-action` / `data-value` attributes and one delegated click listener. Values become data,
  not code, which removes the escaping problem in B10.
- **S3: Stored data has no schema version.** Adding `session.core` (and a new export format) needs
  a version number and a `migrate()` step on load.
- **S4: Smaller cleanups.**
  - The volume reduce is duplicated (2144, 2272).
  - The top-level `let history` shadows `window.history`. It works, but it's confusing. Renaming
    is optional; leave it if it adds churn.

### Housekeeping

- **H1: `lakebed-version/` has drifted.** It's a second, separate version of the app (Preact) from
  2026-05-25. It lacks History detail and the global rest override. Keep it on a branch and
  remove it from `main`.
- **H2: `REST-TIMER.md` is out of date.**
  - It says the "over" chime plays at 2× the target; the code plays it at target + 15s (1853).
  - It says the file is ~2100 lines; it's ~2500.
  - It doesn't document `globalRest`.
  - The new features in this plan need documenting.
- **H3: No root `AGENTS.md`.** Add one that points agents at `REST-TIMER.md`. The
  `share-instructions-via-agents-md` branch doesn't cover this: it only touches
  `lakebed-version/`. *(revised)*
- **H4: Browser storage is the only copy of the history.** Safari deletes a site's storage after
  seven days of Safari use without interacting with the site. Home Screen apps keep their own
  day count, and WebKit says it doesn't expect their data to be deleted, which is an intent
  rather than a guarantee ([WebKit, 2020](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)).
  **A Home Screen app doesn't share storage with Safari**
  ([iOS PWA notes](https://firt.dev/notes/pwa-ios/)), so on an iPhone it opens with an empty
  history until a backup is imported into it. *(revised)* Mitigations: call
  `navigator.storage.persist()`, add a small web app manifest so "Add to Home Screen" opens full
  screen, and show a "last backup" hint in Settings.
- **H5: `ideas.md` is empty.** Delete it or fill it in.
- **H6: `docs/worklog-2026-05-25.md` has details that shouldn't be in a public repo.** See the
  "Deployment" section. Trim it. *(new)*

---

## Feature: record the core workout

### What the owner wants

- A structured record of whether they did a core workout in a session, plus a few words on what
  they did and the reps (e.g. "dead bugs 3×12, plank 2×45s").
- **Nothing that demands attention during the workout.** Core happens between sets of other
  exercises, during rest, and tapping a new button while the timer runs is too much.
- Today they type it into the notes when saving the session. The new design should fit that
  habit, not replace it with something heavier.

### Design (already agreed in principle)

- **Capture it in the End session dialog,** between Session name and Notes:

  ```
  END SESSION
  Session name   [ Push day                        ]
  Core           [ dead bugs 3×12, plank 2×45s     ]
                 recent: [dead bugs 3×12] [hollow hold 3×20]
  Notes          [                                 ]
  ```

  - It's one optional line. Filled in means core was done, blank means it wasn't. No toggle.
  - It shows up to 3–4 **recent distinct core entries** from history as chips. Tapping one fills
    the line in one tap. The session-name autocomplete (2355–2373) is the model to follow.
  - Phone dictation works in it naturally. Nothing special is needed.
- **Mid-session capture is optional.** Add the same Core line to the Notes dialog (header button,
  already there), so it can be entered during rest if wanted. Both dialogs edit the same draft
  value, and the End dialog shows what was entered earlier.
- **Don't add anything to the main screen.** No new button, no new keyboard shortcut needed.
- **Data:** `session.core = { note: string }` on the saved session. If no core was done, leave
  the field off or set it to `null`. Keep the reps inside the free text; don't parse them. The
  live draft goes in `STATE.sessionCore` and is saved with the live session (Phase 1).
- **Show it in History:**
  - Session cards get a small "Core" tag, plus the note text, kept as short as the existing
    notes line.
  - Session detail gets a "Core" line above the notes.
  - Calendar days where core was done get a subtle mark, such as a dot or ring, distinct from the
    "worked" tint and the "today" border.
  - Month stats get a third figure: "core N / M sessions".
- **Let past sessions be edited.** The History detail view is read-only today. Add an edit action
  for the core line (and notes, while there) on finished sessions, so a forgotten entry can be
  fixed. Keep it small: an inline field or a small dialog, and save to `rt-history`.
- **Exports:**
  - CSV gets a `session_core` column.
  - JSON includes `core` (it's on the session object anyway).
- **Fill in past sessions.** Offer a one-time pass that finds existing session notes mentioning
  core (case-insensitive "core"; ask the owner what else they wrote, e.g. "abs", "plank"). It
  shows the matches and copies the confirmed ones into `core.note`, leaving `notes` unchanged.
  **Show the matches and get the owner's OK before writing anything.** This can be a one-off
  button in Settings → Data that removes itself once it has run, or a console snippet; ask
  which they prefer.

### Rejected alternatives (don't revisit without asking)

- Logging core as sets through the exercise grid: that's the mid-rest tapping the owner wants
  to avoid.
- Parsing the notes field on every load: too fragile. Use it only for the one-time fill-in.

---

## Implementation plan

Work in order; each phase builds on the one before. One branch and one PR per phase is the
default (PR #1 set that pattern). Combining small phases is fine if the owner agrees.

### Phase 0: prep

1. Commit the favicon. Done, as the first commit on the Phase 1 branch.
2. Settle the `share-instructions-via-agents-md` worktree (see "Work already in progress").
3. Export a JSON backup of real history from the owner's phone and keep it for migration tests
   in Phases 4–5. It may contain personal notes, so keep it out of the repo; use
   `~/Source/agent-scratchpad/REST-TIMER/`.

### Phase 1: state transitions, pause fixes, live-session persistence (B1, B2, S1)

Branch: `fix-pause-and-live-session`

1. Add `effectiveNow()`, which returns `STATE.paused ? STATE.pausedAt : Date.now()`. Use it for
   every duration calculation (lift, rest, and the timer display), so paused time is never
   counted.
2. Add a single `transition(nextMode)` used by `beginSession`, `finishLifting`, `startNextSet`,
   `discardSet` and `endSession`:
   - Calculate any duration being closed with `effectiveNow()` *before* changing anything.
   - Clear `paused`/`pausedAt`, set `mode` and `modeStart = Date.now()`, and reset
     `lastWarningPlayed`.
   - Save the live session (step 4), then `render()`.
   - Decision: pressing Space or tapping the stage while paused resumes *and* transitions in one
     step. The closed duration excludes the pause.
3. Move the duplicated set-logging into `logCurrentSet()` and the rest-closing into
   `closeRest()`, and use them from both the normal flow and `endSession`. `resetSession` also
   clears the pause.
4. Save the live session under a new key `rt-live`: *(revised)*
   - **Fields:** `mode`, `sessionStart`, `modeStart`, `currentSetNumber`, `currentExercise`,
     `currentWeight`, `currentReps`, `setsThisSession`, `sessionName`, `sessionNotes`,
     `sessionCore` (used from Phase 5), `paused`, `pausedAt`, and `savedAt` (the time of the last
     activity, which the stale check needs).
   - **`lastWarningPlayed` isn't stored.** It changes on a timer tick, not on any of the saves
     below, so a stored copy would be out of date and the chime would replay. Work it out from
     the elapsed rest when restoring.
   - **When:** write on every transition, pause/resume, set edit, config change, and notes/name
     change. Remove the key in `resetSession`, *after* the session is in history. A save in
     Ready does nothing, so it can't delete another tab's session.
   - **On load:** if `rt-live` holds a usable session, restore it, restart the timer and elapsed
     intervals, ask for the wake lock again, put the session name back in the header input, and
     render. Ignore unreadable data.
   - **Audio:** a restored page has had no tap yet, so the browser keeps its audio suspended.
     Resume audio on the first click or key, and skip a chime that can't play on time.
   - **Stale sessions:** if `savedAt` is more than 3 hours old, ask whether to save the session to
     history or discard it. (The first draft used 12 hours since `sessionStart`, which would
     silently resume an 8pm session at 7am.) Saving ends the session at `savedAt`, leaves the
     last rest blank, and leaves out a set that was still in progress. Esc doesn't close the
     prompt.
   - **Two tabs:** restoring makes it easy to have one session open twice. A `storage` listener
     keeps tabs in step, and a session is saved to history once per `startTime`.
   - **B3 moves here from Phase 2.** Otherwise Space would start a new session behind the
     stale prompt and overwrite the old one.
   - Session length stays wall-clock time, pauses included. Only lift and rest exclude them.
5. **Manual checks:**
   - Pause during lifting, press Space: rest starts at 00:00 and counts up normally, and the
     logged `liftDuration` excludes the pause.
   - Pause during rest, then Space: the next set starts cleanly, and `restAfter` excludes the
     pause.
   - Pause, End session, Begin session: the new session's timer is normal.
   - Mid-rest, reload: same set count, the rest timer continues from the right value, the rail
     shows the sets, and the chime doesn't replay if the target had already passed.
   - Mid-lift, reload: same as above for the lift timer.
   - End a session, reload: the app is in Ready and `rt-live` is gone.
   - Move `savedAt`, `sessionStart` and `modeStart` in `rt-live` back 13 hours and reload: the
     save-or-discard prompt appears.
   - Rest past the target, reload, tap once: later chimes are still audible. Check this on the
     phone.

### Phase 2: small bug fixes (B5–B9, B11–B17)

Branch: `fix-small-bugs`

1. **B3:** done in Phase 1. *(revised)*
2. **B5:** compare calendar dates (midnight to midnight), not 24-hour steps. Round the day
   difference: a daylight-saving change makes one day 23 or 25 hours. *(revised)*
3. **B6:** replace `|| ''` with `?? ''`, and escape every CSV cell with a single
   `csvCell(v)` helper that doubles `"` and wraps the cell in quotes.
4. **B7:** wrap the storage parse calls in `try/catch`. If parsing fails, copy the raw string
   to a `rt-*-corrupt-<timestamp>` key so nothing is lost, then fall back to the defaults or
   empty history and warn once.
5. **B8:** build settings from a deep copy of the defaults
   (`structuredClone(DEFAULT_SETTINGS)`), both on first load and in `resetSettings`.
6. **B9:** add a `DEFAULT_REST_SECONDS` constant (60, matching the defaults) and use it in
   every place that now says `180`, plus the `'3:00'` fallback and placeholder.
7. **B11:** if Esc or a backdrop click closes the Notes dialog with changed text, save it
   instead of discarding it. Notes are low-stakes and the Save button stays. Do the same for the
   name and notes when End session is canceled; Phase 5 relies on it. *(revised)*
8. **B12–B15:** *(new)*
   - B12: use `?? null` for default weights.
   - B13: don't clear notes in `beginSession`; `resetSession` already does.
   - B14: let Enter activate a focused button.
   - B15: keep existing quick weights when an exercise is added again.
   - B16: let the name field shrink.
   - B17: drop focus when a dialog closes.
9. **Manual checks:**
   - With History open, Space does nothing.
   - A session from last night at 11pm shows "Yesterday" this morning.
   - Select Pullup, log a set without touching the weight: it's logged and exported as `0`.
   - A name containing a quote exports correctly.
   - Put `{bad json` in `rt-history` and reload: the app loads and the corrupt copy is kept.
   - Fresh profile: add an exercise, then Reset to defaults, and the exercise is gone.

### Phase 3: delegated event handling (S2, B10)

Branch: `delegate-click-handlers`

1. Replace the string-built `onclick` attributes in rendered HTML with
   `data-action="…" data-value="…"` and one `document` click listener that dispatches through an
   `ACTIONS` map. Cover:
   - `renderZone` items, pager and Custom buttons
   - session rail cards
   - targets list (`updateTarget` uses `change`, so add a delegated `change` listener too)
   - autocomplete items
   - calendar days and month navigation
   - history cards, back and filter buttons
2. Escape every stored value inserted into HTML with `escapeHtml`, including the `<option>`
   values and labels in `editSetByIndex` and fields that should be numbers. Remove `escapeAttr` once nothing uses it.
3. Static buttons in the HTML may keep their inline `onclick` where it reads well. They don't
   take user data.
4. **Keep the click rules from `ee563ec`:** clicks on rail cards and the primary button must not
   reach the stage's catch-all click handler. Test this explicitly.
5. **Manual checks:**
   - Add an exercise named `Farmer's "carry" \ test`. Select it, choose its weights, edit a set
     to use it, remove it in Settings, and see it in History. Everything works and displays
     correctly.
   - Rail clicks open Edit and don't advance the timer.
   - Phone-width tab auto-advance still works.

### Phase 4: schema version, backup and import (S3, B4, H4)

Branch: `versioned-backup-and-import`

1. Add `rt-schema-version` (current = 1 for existing data; this phase moves it to 2) and a
   `migrate()` that runs on load before anything reads history or settings. Version 2 adds
   nothing required; it exists so Phase 5 and later changes have a place to hook in. Migrations
   must be idempotent.
2. Change the JSON export to a full backup:
   `{ app: 'rest-timer', version: 2, exportedAt, settings, history }`. Keep CSV for history
   only.
3. Import:
   - Accept the new backup object *and* the old bare-array format.
   - Run the file's data through the same `migrate()` as stored data, and refuse a file whose
     `version` is newer than the app's. *(revised)*
   - Check each session's shape: `startTime` is a number and `sets` is an array; skip the rest
     and report how many were skipped.
   - **Merge by `startTime` by default.** Imported sessions with a new `startTime` are added, and
     ones already present are skipped. Offer "Replace all history" only as an explicit second
     choice behind a confirmation.
   - Import settings only if the file has them, and only after confirmation.
   - Reset `input.value` afterward so the same file can be imported again.
4. Storage durability:
   - Call `navigator.storage.persist()` once (no dialog appears in most browsers; ignore
     failures).
   - Save the time of the last export and show "Last backup: N days ago" under the Data buttons
     in Settings.
   - Add a minimal `manifest.webmanifest` (name, icons, `display: standalone`,
     theme/background `#0a0a0a`) and an `apple-touch-icon`, so Add to Home Screen gives an
     app-like launch. The touch icon must be a 180×180 PNG: iOS ignores an SVG there. *(revised)*
   - **Moving to the Home Screen app is a data move** *(new)*: end any session, export from
     Safari, add to Home Screen, import there, check the history, then stop using the Safari
     copy. Ship import before the manifest. Test on the phone that export works inside the Home
     Screen app; if the download fails, use the share sheet (`navigator.share` with a file). A service worker for offline use is **optional**; ask
     before adding it, because it changes how updates reach the phone.
5. **Manual checks:**
   - An old-format export imports, merges without duplicates, and leaves existing sessions alone.
   - The new export round-trips: export, clear storage, import, and everything is identical.
   - A malformed file is refused with a clear message.
   - The same file can be imported twice in a row.
   - The owner's real backup from Phase 0 migrates and displays correctly.

### Phase 5: core workout tracking

Branch: `core-workout-tracking`

Build the design above in this order:

1. Data: add `STATE.sessionCore` (saved in `rt-live`) and `session.core = { note }` written in
   `endSession` when the note is non-empty. Bump the schema to 3 only if a migration is actually
   needed; an optional field may not need one.
2. End session dialog: the Core line and the recent-entry chips (distinct by text, newest first,
   max 3–4). Enter in the Core input moves to Notes rather than submitting, unless the owner
   prefers otherwise; check `MODAL_SUBMIT` handling.
3. Notes dialog: the same Core line, bound to `STATE.sessionCore`.
4. History:
   - the card tag
   - the Core line in the detail view
   - the calendar mark
   - the month stat
5. Editing finished sessions: core (and notes) from the detail view, saved to `rt-history`.
6. CSV column `session_core`.
7. The one-time fill-in from past notes, with the owner's approval of matches (see the design).
8. **Manual checks:**
   - End a session with a core entry: it appears on the card, in the detail view, on the
     calendar and in the month stat.
   - End one without: no tag or mark.
   - Chips appear and fill in one tap.
   - Enter core mid-session through Notes, then reload, then End: the entry is still there.
   - Edit core on a past session.
   - Check everything at phone width; the End dialog must not overflow.
   - The main screen looks exactly as it did before.

### Phase 6: housekeeping (H1, H2, H3, H5)

Branch: `docs-and-cleanup`

1. H1: push a `lakebed-version` branch (or tag) that keeps the current tree, then delete
   `lakebed-version/` from `main`. Confirm with the owner first. **Keep the `.lakebed/` line in
   `.gitignore`.** Untracked `.lakebed/` folders stay on disk after the delete, and one holds a
   deploy file with a live claim token; without the ignore rule, `git add .` could publish it.
   *(revised)*
2. H2: update `REST-TIMER.md`:
   - the chime threshold
   - the line count
   - `globalRest`
   - `rt-live` and the schema version
   - the backup format
   - the core feature
   - the new code organization (`transition`, `ACTIONS`)
3. H3: done with the source split. Original item: add a root `AGENTS.md` (and a `CLAUDE.md` containing `@AGENTS.md`, if that's the pattern
   the other branch set up) pointing at `REST-TIMER.md` and repeating the ground rules above.
4. H5: delete `ideas.md` or move its purpose into `REST-TIMER.md`'s "reasonable to add" list.
5. H6: trim the worklog's deploy details.
6. Use this file to record status: mark each phase done, or delete it once everything has
   shipped.

---

## Status

| Phase | State |
|---|---|
| 0 Prep | Done |
| 1 Transitions, pause, live session (and B3) | Shipped in version 1.1 |
| 2 Small bugs | Shipped in version 1.2 |
| Source files, build and tests (added 2026-12-28) | Shipped in version 1.3.0 |
| 3 Delegated handlers | B10 is fixed in version 1.6.0, without the rest of this phase: `jsString()` makes any name safe in an inline handler, so the handlers could stay |
| 4 Schema, backup, import | Started: importing merges by start time and checks each session (version 1.5.0, fixes B4). There's no "Replace all" choice. Finished in version 1.6.0: settings in the backup, a last-backup line, `navigator.storage.persist()`, Home Screen support. The version number is in the backup file only; `rt-schema-version` and `migrate()` were left out because nothing needs migrating yet |
| 5 Core workout tracking | Shipped in version 1.4.0, ahead of Phases 3 and 4. Item 7, filling in past sessions, shipped in 1.5.0: a one-time dialog opened from Settings. The owner replaced the single line and its chips with a pill per exercise (2026-12-29); `REST-TIMER.md` describes it |
| Main screen and dialog fixes (added 2026-12-29) | Shipped in version 1.4.0: nothing cut off on short screens, Begin session keeps your picks, a readable last set on phones, ✕ to close, a shorter way to Settings' options, deleting a session |
| History page redesign (added 2026-12-29) | Shipped in version 1.5.0. `REST-TIMER.md` describes it. It uses one click listener, so History no longer needs Phase 3 |
| Sync and the hosted version (added 2026-12-30) | Built as version 1.7.0, in `lakebed/` and `src/js/sync.js`. `REST-TIMER.md` describes it |
| 6 Housekeeping | H1 done in version 1.7.0: `lakebed-version/`, an older rewrite, was deleted. The last copy is in commit `079000c` |
