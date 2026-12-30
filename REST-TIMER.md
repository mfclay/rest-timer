# Rest Timer — Project Notes

A workout rest timer for strength training that ships as a single file, `index.html`, with its data in `localStorage`. No server, no framework, and no runtime dependencies beyond Google Fonts (Inter + JetBrains Mono). `index.html` is built from the files in `src/`; see [Code organization](#code-organization).

Open the file directly in a browser to use it, or visit the hosted version at https://mfclay.github.io/rest-timer/

---

## What it does

You pick an exercise, weight, and reps. You hit space to start lifting. You hit space again when you finish the set — the timer flips to a green rest countdown. You hit space when you're ready for your next set. Repeat. Pause/discard/edit are available throughout.

The point of the rest timer is to give you a **target rest duration per exercise** (e.g. 3 min for squat, 2 min for bench) and visual/audio cues as you approach it, hit it, or blow past it. The app tracks every set of every session and saves history.

---

## State machine

Three modes drive nearly every visual change in the app:

| Mode | Trigger | Timer shows | Primary button | What's logged |
|---|---|---|---|---|
| `ready` | App load, end of session | `00:00` (white) | "Begin session" | nothing |
| `lifting` | Press space from `ready` or `resting` | Counts up (white) | "Done — start rest" | nothing yet |
| `resting` | Press space from `lifting` | Counts up (green/amber/red as it crosses thresholds) | "Start next set" | the set that just finished |

Set objects are pushed to `STATE.setsThisSession` when `lifting → resting` happens. The `restAfter` field on that set is filled in later when `resting → lifting` happens.

```js
{
  setNum: 3,
  exercise: 'Squat',
  weight: 225,
  reps: 5,
  liftDuration: 18,    // seconds
  restAfter: 174,      // seconds, filled in when next set starts
  timestamp: 1715000000000,
}
```

The session itself is committed to history when the user ends it (red "End session" button, top right).

---

## Layout (the main view)

```
┌─────────────────────────────────────────────────────┐
│ Header: session name | elapsed | set #     [btns]   │
├─────────────────────────────────────────────────────┤
│                                                     │
│  ┌─────┐                                            │
│  │SET 1│       STATE LABEL                          │
│  │squat│                                            │
│  └─────┘                                            │
│  ┌─────┐         02:15                              │
│  │SET 2│                                            │
│  └─────┘    Target: 03:00 · Last rest: 00:42        │
│  ┌─────┐                                            │
│  │SET 3│       [ START NEXT SET ]                   │
│  └─────┘                                            │
│                                                     │
├─────────────────────────────────────────────────────┤
│  EXERCISE   |    WEIGHT    |    REPS                │
│  [grid]     |    [grid]    |    [grid]              │
└─────────────────────────────────────────────────────┘
```

- The **session rail** on the left is an overlay (absolute-positioned inside `.stage`) of recent sets — last 5 — fading older cards toward the top. Click a card to edit that set in a modal. Below 820px there's no room beside the timer, so only the last set shows, as one line above it.
- The **bottom panel** with three zones (Exercise / Weight / Reps) is always visible regardless of mode. You can pre-tweak the next set's params during rest, or adjust the current set's params during lifting.
- The **stage** holds the state label, big timer, meta line (target + last rest), and the primary action button.

There's a low-opacity **footer** below the bottom panel for Pause / Discard set, only shown during `lifting` and `resting`.

---

## Responsive breakpoints

| Width | Config layout | Rail behavior | Other |
|---|---|---|---|
| ≥ 1100px | 3-column (1.4fr / 1fr / 1fr) | Full cards (set num + main + rest) | Default sizing |
| 820–1099px | 3-column (1fr / 1fr / 1fr) | Compact cards (exercise, weight and reps only), narrower rail | App padding, config gap, timer tighten |
| 600–819px | 3-column (1fr / 1fr / 1fr) | Last set only, as a line above the timer | Header compresses further, timer caps at 96px |
| ≤ 599px | **Tabbed** (Exercise / Weight / Reps — one at a time) | Last set only, as a line above the timer | Icon-only header buttons, kbd hints hidden, bigger touch targets |

The bottom panel takes the height it needs and the stage gets the rest. The timer is sized by width and height, and below 850px tall the spacing tightens, so the label, timer and button always fit. Below 520px tall (a phone on its side) the page scrolls. The footer keeps its space while hidden so the timer doesn't move when a session starts. `tests/layout.spec.js` checks all of this at common sizes.

**Phone config tabs (≤599px)**: The three config zones become a tab bar. Selecting an exercise auto-advances to the Weight tab; selecting a weight auto-advances to Reps. Tab state is tracked in `STATE.configTab`. On wider viewports the tab bar is `display: none` and all three zones show simultaneously.

---

## Persistent state (localStorage)

Four keys:

- `rt-settings` — per-exercise rest targets (in seconds), quick-pick weights per exercise, quick-pick reps, sound on/off, wake-lock on/off, lb/kg unit
- `rt-history` — array of completed sessions; each session contains its sets array, start time and duration, name, notes, and `core: { note }` if core was done
- `rt-live` — the session in progress, saved on every change so a reload can resume it; removed when the session ends
- `rt-last-backup` — when the last backup was made, in milliseconds

```js
// rt-settings shape
{
  targets: { 'Squat': 60, 'Bench': 60, ... },
  quickWeights: { 'Squat': [135, 185, 225, 275], ... },
  quickReps: [3, 5, 8, 10, 12],
  sound: true,
  wake: true,
  unit: 'lb',
}
```

`coreFilled` in `rt-settings` means past notes have already been offered for the Core field.

**Backups.** Settings → Data → Back up saves one JSON file:
`{ app: 'rest-timer', version: 2, exportedAt, settings, history }`. Phones get the share sheet
instead of a download. Settings says when the last one was made, in amber once it's over 30 days
old with sessions since. Files from before 1.6.0 are only the list of sessions, and still import.

**Restoring merges.** A dialog asks first. It adds the sessions this browser doesn't have, matched
by start time, and leaves the rest as they are. Exercises and settings are a separate checkbox, and
replace the ones here. `usableSettings()` keeps only values that are safe to use. A file with a
newer `version` than the app knows is refused. There's no sync, so this is how a laptop and a phone
share a history.

**On a Home Screen.** `manifest.webmanifest` and `icons/` make the app open full screen. On an iPhone
the Home Screen app has its own storage, apart from Safari's, so history has to be moved with a
backup. The icons are `favicon.svg` with square corners and a margin.

---

## History

One dialog, with a time range (4 weeks, 3 months, All) that applies to everything in it.

- **Calendar**, on the left. It shows the month of whichever session is at the top of the list, and
  clicking a day goes to that session. Phones have no room beside the list, so each month's
  calendar is in the list instead.
- **Weekly grid**: a row per exercise and a cell per week, brighter for more sets. Exercises done
  on only one day are behind "Show N more". Core has a row too.
- **One exercise**: clicking its row, or its name on a card, narrows the calendar and list to it
  and replaces the grid with a chart. Core opens a grid of its kinds instead.
- **Sessions**: a card shows each exercise's best set and whether it beat the last time (▲ = ▼).
  Clicking a card opens it in place, with every set and rest, and buttons to edit core and notes or
  delete the session. Sets can't be edited. The session in progress is included.

**Best set** compares sets by estimated one-rep max (Epley: weight × (1 + reps ÷ 30)), so 90 × 12
beats 90 × 10. An exercise never done with weight is compared by reps. The chart's line breaks
where more than 4 weeks passed, so time off doesn't look like a trend.

Clicks inside History go through one listener: elements have `data-history` (a key of
`HISTORY_ACTIONS`) and `data-value`, so names are never part of the code.

---

## Core workout

Core is usually done between sets of something else, so nothing about it is on the main screen.
The Core field is in the End session and Notes dialogs, which share the same draft, and when editing
a finished session. It has a box for adding an exercise, then a pill for each of the latest 8
different ones. Highlighted pills are what was done; none highlighted means no core. Something typed
but not added still counts when the dialog closes.

It's saved as one line of text with commas between exercises, so a comma can't be part of a name.
Reps stay inside the text and aren't parsed.

In History it shows on session cards, in the totals, and as a row in the weekly grid. CSV has a
`session_core` column.

Core used to go in the notes. If past notes seem to mention it, Settings → Data offers once to fill
in the Core field from them. `guessCore()` makes the suggestions, and each can be changed first.

---

## Code organization

The browser runs one file, `index.html`, which is **generated** from `src/`. Both are committed.

```
src/page.html          the markup, with {{placeholders}} for the styles and script
src/styles.css
src/js/                plain scripts that share one scope, joined in this order:
  defaults.js          version, default settings and timings
  storage.js           localStorage: settings, history, the session in progress
  state.js             MODE, STATE, SETTINGS and other in-memory state
  time.js              clock that stops while paused, time formatting
  device.js            chimes (Web Audio) and screen wake lock
  render.js            render() = state + config + header + session rail
  session.js           transition() and the actions that use it, set editing, timers
  live-session.js      restoring a session after a reload, keeping two tabs in step
  config.js            choosing exercise, weight and reps
  modals.js            opening and closing dialogs, Settings, Notes
  core.js              the Core field: its pills, and reading and saving them
  progress.js          History's numbers: best sets, the weekly grid, the chart
  history.js           the History page: calendar, list, one exercise's view
  fill-core.js         the one-time offer to fill in core from past notes
  end-session.js       End session dialog, session-name suggestions
  export-import.js     backup, restore and CSV
  keyboard.js          shortcuts, Enter and Esc in dialogs
  start.js             runs last: first render, then restores a session
scripts/build.mjs      the build, and the list that sets the order above
tests/                 browser tests (Playwright)
```

| Command | What it does |
|---|---|
| `npm run build` | Writes `index.html` from `src/` |
| `npm run check` | Fails if `index.html` doesn't match `src/`, and says why |
| `npm test` | Runs the check, then the browser tests |

**Names in inline handlers** go through `jsString()`: `onclick="pick(${jsString(name)})"`. It handles
quotes, backslashes and markup. Elsewhere in HTML, use `escapeHtml()`.

**Constants** live in the file that owns them, not in one shared file: `MODE` and `inSession()` in
`state.js`, storage keys in `storage.js`, timings in `defaults.js`. Name a value when it's used in
more than one place or its meaning isn't obvious.

**The source hash.** The build puts a hash of `src/` and the version in a comment at the top of
`index.html`, and its first 7 characters next to the version in Settings. `npm run check` rebuilds
the page and compares every byte. If they differ, the hash says why: a different hash means the
source changed without a rebuild, and the same hash means `index.html` was edited directly. GitHub
runs the check and the tests on every pull request.

---

## Keyboard shortcuts

- **Space** — primary action (begin / finish set / start next set)
- **P** — pause/resume the active timer
- **E** — edit the last set (only while resting)
- **ESC** — close any open modal

---

## Audio cues (during rest)

When sound is enabled, the timer plays:
- A two-tone chime when rest hits the target duration for that exercise
- A lower tone when rest reaches 2× the target ("you're loitering")

Frequencies are hardcoded in `chimeTarget()` and `chimeOver()`.

---

## Known design choices worth not breaking

- **One file ships, many files are edited.** `index.html` still opens with a double-click and is hosted as is. The build only joins files: no bundler, no transpiling.
- **No framework**. Vanilla JS, direct DOM manipulation through `render()` calls. State changes call `render()`, which re-renders the four chunks (state, config, header, rail).
- **The bottom panel never swaps content based on mode** — this was an explicit fix from an earlier iteration. The session rail overlay replaced the old "recent sets" panel during lifting, so config can stay put.
- **Color tokens** in `:root` (e.g., `--selected: #2b3247`, `--green`, `--amber`, `--red`, `--blue`). The selected button color is intentionally muted vs. the bright `--blue` used for input focus rings.

---

## Things that would be reasonable to add

- Per-set notes (the app has session-level notes only)
- Programmable workout templates ("today is push day → these exercises in this order")
- A service worker, so the app opens with no connection
