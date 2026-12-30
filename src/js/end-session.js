// ============== END SESSION ==============
function confirmEndSession() {
  document.getElementById('end-name').value = STATE.sessionName || '';
  document.getElementById('end-notes').value = STATE.sessionNotes || '';
  showCoreField('end-core-field', 'end-core', 'end-notes', STATE.sessionCore);
  openModal('end-modal');
  setTimeout(() => document.getElementById('end-name').focus(), 50);
}
function keepEndDraft() {
  STATE.sessionName = document.getElementById('end-name').value.trim();
  STATE.sessionNotes = document.getElementById('end-notes').value;
  STATE.sessionCore = coreFieldValue('end-core');
  document.getElementById('session-name-input').value = STATE.sessionName;
  saveLiveSession();
}
function endSession() {
  if (!inSession()) return;
  STATE.sessionName = document.getElementById('end-name').value.trim() || 'Untitled';
  STATE.sessionNotes = document.getElementById('end-notes').value;
  STATE.sessionCore = coreFieldValue('end-core');
  // If currently lifting, log that set first
  if (STATE.mode === MODE.LIFTING) logCurrentSet();
  else closeRest();
  addToHistory(setCoreNote({
    startTime: STATE.sessionStart,
    duration: Math.floor((Date.now() - STATE.sessionStart) / 1000),
    name: STATE.sessionName,
    notes: STATE.sessionNotes,
    sets: STATE.setsThisSession,
  }, STATE.sessionCore));
  closeModal('end-modal');
  resetSession();
}

// startTime identifies a session, so saving the same one twice replaces it
function addToHistory(session) {
  session.updatedAt = changedNow();
  const existing = history.findIndex(s => s.startTime === session.startTime);
  if (existing >= 0) history[existing] = session;
  else history.push(session);
  saveHistory();
  keepStorage();
}

function resetSession() {
  STATE.sessionStart = null;
  STATE.currentSetNumber = 0;
  STATE.currentExercise = null;
  STATE.currentWeight = null;
  STATE.currentReps = null;
  STATE.setsThisSession = [];
  STATE.sessionNotes = '';
  STATE.sessionName = '';
  STATE.sessionCore = '';
  STATE.configTab = 'exercise';
  document.getElementById('session-name-input').value = '';
  if (timerInterval) clearInterval(timerInterval);
  if (elapsedInterval) clearInterval(elapsedInterval);
  releaseWakeLock();
  localStorage.removeItem(LIVE_KEY);
  transition(MODE.READY);
}

function getLastRestForExercise(name) {
  const sets = STATE.setsThisSession.filter(s => s.exercise === name && s.restAfter !== null);
  return sets.length > 0 ? sets[sets.length - 1].restAfter : null;
}

// ============== AUTOCOMPLETE ==============
const sessionNameInput = document.getElementById('session-name-input');
const autoEl = document.getElementById('autocomplete');
sessionNameInput.addEventListener('input', () => {
  STATE.sessionName = sessionNameInput.value;
  saveLiveSession();
  const q = sessionNameInput.value.toLowerCase().trim();
  if (!q) { autoEl.style.display = 'none'; return; }
  const names = [...new Set(history.map(s => s.name).filter(Boolean))];
  const matches = names.filter(n => n.toLowerCase().includes(q) && n.toLowerCase() !== q).slice(0, 5);
  if (matches.length === 0) { autoEl.style.display = 'none'; return; }
  autoEl.innerHTML = matches.map(n => `<div class="autocomplete-item" onclick="pickSessionName(${jsString(n)})">${escapeHtml(n)}</div>`).join('');
  autoEl.style.display = 'block';
});
sessionNameInput.addEventListener('blur', () => setTimeout(() => autoEl.style.display = 'none', 150));
function pickSessionName(n) {
  sessionNameInput.value = n;
  STATE.sessionName = n;
  saveLiveSession();
  autoEl.style.display = 'none';
}
