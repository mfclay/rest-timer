// ============== ACTIONS ==============
function primaryAction() {
  if (STATE.mode === MODE.READY) beginSession();
  else if (STATE.mode === MODE.LIFTING) finishLifting();
  else if (STATE.mode === MODE.RESTING) startNextSet();
}

function togglePause() {
  if (!inSession()) return;
  if (STATE.paused) {
    // Resume — shift modeStart forward by the paused duration so the timer continues from where it was
    const pausedDuration = Date.now() - STATE.pausedAt;
    STATE.modeStart += pausedDuration;
    STATE.paused = false;
    STATE.pausedAt = null;
  } else {
    STATE.paused = true;
    STATE.pausedAt = Date.now();
  }
  saveLiveSession();
  render();
}

let editingSetIndex = null;

function openEditLastSet() {
  if (STATE.setsThisSession.length === 0) return;
  editSetByIndex(STATE.setsThisSession.length - 1);
}

function editSetByIndex(idx) {
  const set = STATE.setsThisSession[idx];
  if (!set) return;
  editingSetIndex = idx;

  const exercises = Object.keys(SETTINGS.targets);
  const exSel = document.getElementById('edit-exercise-select');
  const exCustom = document.getElementById('edit-exercise-custom');
  exSel.innerHTML = exercises.map(e => `<option value="${escapeHtml(e)}" ${e === set.exercise ? 'selected' : ''}>${escapeHtml(e)}</option>`).join('')
    + `<option value="__custom__">Custom…</option>`;
  if (set.exercise && !exercises.includes(set.exercise)) {
    exSel.value = '__custom__';
    exCustom.value = set.exercise;
    exCustom.style.display = '';
  } else {
    exCustom.style.display = 'none';
    exCustom.value = '';
  }

  showEditWeights(set.exercise, set.weight);

  const reps = [...SETTINGS.quickReps];
  if (set.reps != null && !reps.includes(set.reps)) reps.push(set.reps);
  reps.sort((a, b) => a - b);
  const repsSel = document.getElementById('edit-reps');
  repsSel.innerHTML = reps.map(r => `<option value="${r}" ${r === set.reps ? 'selected' : ''}>${r}</option>`).join('');

  openModal('edit-set-modal');
}

// The exercise's quick weights, plus the selected one if it isn't among them
function showEditWeights(exercise, selected) {
  const weights = [...(SETTINGS.quickWeights[exercise] || [])];
  if (selected != null && !weights.includes(selected)) weights.push(selected);
  weights.sort((a, b) => a - b);
  document.getElementById('edit-weight').innerHTML = weights.map(w => `<option value="${w}" ${w === selected ? 'selected' : ''}>${w}</option>`).join('');
}

function onEditExerciseChange() {
  const sel = document.getElementById('edit-exercise-select');
  const custom = document.getElementById('edit-exercise-custom');
  const isCustom = sel.value === '__custom__';
  custom.style.display = isCustom ? '' : 'none';
  if (isCustom) { custom.value = ''; custom.focus(); }
  // Offer the new exercise's weights, but keep the one already selected: it's what was lifted
  const weight = parseFloat(document.getElementById('edit-weight').value);
  showEditWeights(isCustom ? null : sel.value, isNaN(weight) ? null : weight);
}

function saveEditedSet() {
  if (editingSetIndex === null) return;
  const set = STATE.setsThisSession[editingSetIndex];
  if (!set) return;
  const exSel = document.getElementById('edit-exercise-select');
  const ex = exSel.value === '__custom__'
    ? document.getElementById('edit-exercise-custom').value.trim()
    : exSel.value;
  if (ex && !SETTINGS.targets[ex]) {
    SETTINGS.targets[ex] = DEFAULT_REST_SECONDS;
    SETTINGS.quickWeights[ex] = defaultQuickWeights();
    saveSettings();
  }
  const w = parseFloat(document.getElementById('edit-weight').value);
  const r = parseInt(document.getElementById('edit-reps').value, 10);
  if (ex) set.exercise = ex;
  set.weight = isNaN(w) ? null : w;
  set.reps = isNaN(r) ? null : r;
  editingSetIndex = null;
  closeModal('edit-set-modal');
  saveLiveSession();
  render();
}

// Every mode change goes through here. It always clears a pause, so a paused timer
// can't leak into the next set. Log the set or rest being closed *before* calling it:
// those durations depend on the mode's start time and pause.
function transition(nextMode) {
  STATE.mode = nextMode;
  STATE.modeStart = nextMode === MODE.READY ? null : Date.now();
  STATE.paused = false;
  STATE.pausedAt = null;
  STATE.lastWarningPlayed = null;
  saveLiveSession();
  render();
}

function logCurrentSet() {
  STATE.setsThisSession.push({
    setNum: STATE.currentSetNumber,
    exercise: STATE.currentExercise,
    weight: STATE.currentWeight,
    reps: STATE.currentReps,
    liftDuration: secondsInMode(),
    restAfter: null,
    timestamp: Date.now(),
  });
}

// Record the rest that just ended on the set it followed
function closeRest() {
  const lastSet = STATE.setsThisSession[STATE.setsThisSession.length - 1];
  if (lastSet) lastSet.restAfter = secondsInMode();
}

function discardSet() {
  if (!inSession()) return;
  if (!confirm('Discard this set? It will not be logged to history.')) return;
  // While lifting, no set has been logged yet, so restarting the lift is enough.
  // While resting, the last logged set is the one being discarded.
  if (STATE.mode === MODE.RESTING) STATE.setsThisSession.pop();
  transition(MODE.LIFTING);
}

function beginSession() {
  STATE.sessionStart = Date.now();
  STATE.currentSetNumber = 1;
  STATE.setsThisSession = [];
  // Keep whatever was picked before starting, and fill in the rest
  if (!(STATE.currentExercise in SETTINGS.targets)) {
    STATE.currentExercise = Object.keys(SETTINGS.targets)[0];
    STATE.currentWeight = null;
  }
  STATE.currentWeight ??= SETTINGS.quickWeights[STATE.currentExercise]?.[0] ?? null;
  STATE.currentReps ??= SETTINGS.quickReps.includes(10) ? 10 : (SETTINGS.quickReps[0] ?? null);
  transition(MODE.LIFTING);
  startTimer();
  startElapsed();
  requestWakeLock();
}

function finishLifting() {
  logCurrentSet();
  transition(MODE.RESTING);
}

function startNextSet() {
  closeRest();
  STATE.currentSetNumber++;
  transition(MODE.LIFTING);
}

function startTimer() {
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = setInterval(updateTimer, 100);
  updateTimer();
}
function startElapsed() {
  if (elapsedInterval) clearInterval(elapsedInterval);
  elapsedInterval = setInterval(updateElapsed, 1000);
  updateElapsed();
}
// Session length is wall-clock time: unlike lift and rest, it includes pauses
function updateElapsed() {
  if (!STATE.sessionStart) return;
  const sec = Math.floor((Date.now() - STATE.sessionStart) / 1000);
  document.getElementById('elapsed-val').textContent = fmtTimeLong(sec);
}

// Which rest cue applies after this many seconds: null, 'target' or 'over'
function restCue(elapsed) {
  const target = getRestTarget();
  if (elapsed >= target + OVER_REST_SECONDS) return 'over';
  if (elapsed >= target) return 'target';
  return null;
}

function updateTimer() {
  if (!STATE.modeStart || !inSession()) return;
  const elapsed = secondsInMode();
  const timer = document.getElementById('timer');
  const label = document.getElementById('state-label');
  timer.textContent = fmtTime(elapsed);

  if (STATE.paused) {
    timer.className = 'timer paused';
    return;
  }

  if (STATE.mode === MODE.RESTING) {
    const cue = restCue(elapsed);
    if (cue === 'over') {
      timer.className = 'timer amber target-reached';
      label.className = 'state-label amber';
      label.textContent = 'OVER REST';
      if (STATE.lastWarningPlayed !== 'over') {
        chimeOver();
        STATE.lastWarningPlayed = 'over';
      }
    } else if (cue === 'target') {
      timer.className = 'timer green target-reached';
      if (STATE.lastWarningPlayed !== 'target') {
        chimeTarget();
        STATE.lastWarningPlayed = 'target';
      }
    } else {
      timer.className = 'timer green';
    }
  } else {
    timer.className = 'timer';
  }
}
