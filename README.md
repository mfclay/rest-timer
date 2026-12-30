# Rest Timer

A workout timer for strength training. It times each set and the rest after it, chimes when your
rest is up, and keeps a history of everything you lift.

**[Open Rest Timer](https://mfclay.github.io/rest-timer/)**: it runs in the browser on a phone or
computer, with nothing to install and no account.

<p>
  <img src="docs/images/timer-desktop.png" width="73%" alt="Resting between sets on a computer: a large green timer at 42 seconds, the last four sets, and buttons for the next exercise, weight and reps">
  <img src="docs/images/timer-phone.png" width="23.4%" alt="The same rest on a phone, with exercise, weight and reps in tabs">
</p>

## Using it

1. Pick an exercise, weight and reps.
2. Press **Begin session** and lift.
3. Press **Done — start rest**. The set is saved and your rest starts counting up.
4. Press **Start next set** when you're ready, and repeat.
5. Press **End** to name the session, add notes, and save it to your history.

On a keyboard, Space does steps 2 to 4.

You hear a chime when you reach your rest target. If you're still resting 15 seconds later, the timer
turns amber and you hear a lower tone. Every exercise starts with a one-minute target, which you can
change in Settings.

You can also:

- Change the next set's exercise, weight or reps while you rest.
- Pause, discard a set, or click a recent set to fix it.
- Record core work with a tap when you end a session.
- Add your own exercises, weights and reps, and choose lb or kg (switching doesn't convert weights).
- Reload the page mid-workout and pick up where you left off.

| Key | What it does |
|---|---|
| Space | Begin the session, finish a set, or start the next one |
| P | Pause or resume |
| E | Edit the last set, while resting |
| Esc | Close a dialog |

## History

History shows how many sets of each exercise you did each week. Each session lists your best sets and
whether they beat the last time.

![History: a calendar, a grid of sets per exercise per week, and a list of sessions with their best sets](docs/images/history.png)

Pick an exercise to chart its progress. Sets are compared by estimated one-rep max, so extra reps
count as progress even when the weight stays the same.

![Progress for Bench: a chart of the best set in each session over three months, then every set with its reps and weight](docs/images/exercise.png)

## Your data

Your workouts are saved in your browser and never sent anywhere. That also means:

- **Clearing your browser's site data erases them.** Use **Back up** in Settings now and then. It
  saves one file with your history, exercises and settings, and Settings shows when you last did it.
- **Each browser has its own history.** To move to another one, back up, then use **Restore a backup**
  there. It adds the sessions that are missing and leaves the rest alone.
- **An iPhone's Home Screen app counts as a separate browser.** To use the app from an icon, add it to
  your Home Screen first, then restore your backup there.

**Export CSV** gives you a file for a spreadsheet.

## Development

The app is plain HTML, CSS and JavaScript, with no framework. It ships as one file, `index.html`,
which is built from `src/`. To run it locally, open `index.html` in a browser.

To change it, edit the files in `src/`, never `index.html`. You need Node.js, plus Google Chrome for
the tests.

```bash
npm install      # once
npm run build    # writes index.html from src/
npm test         # checks that index.html matches src/, then runs the browser tests
```

Commit `src/` and `index.html` together. Every pull request runs the same checks.

`lakebed/` is a second version of the app, hosted on [Lakebed](https://lakebed.dev), that syncs one
person's devices through Google sign-in. Only its owner can sync there, but you can deploy your own.

[REST-TIMER.md](REST-TIMER.md) explains how the app works and how the code is organized.
