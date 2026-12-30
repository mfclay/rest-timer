// ============== LIVE SESSION RESTORE ==============
function restoreLiveSession() {
  const live = readLiveSession();
  if (!live) return;
  if (Date.now() - live.savedAt > STALE_SESSION_MS) showStalePrompt(live);
  else adoptLiveSession(live);
}

function adoptLiveSession(live) {
  LIVE_FIELDS.forEach(k => { if (k in live) STATE[k] = live[k]; });
  // Count any cue already passed as played, so reloading doesn't replay the chime
  STATE.lastWarningPlayed = STATE.mode === MODE.RESTING ? restCue(secondsInMode()) : null;
  document.getElementById('session-name-input').value = STATE.sessionName;
  render();
  startTimer();
  startElapsed();
  requestWakeLock();
}

function showStalePrompt(live) {
  const when = new Date(live.sessionStart).toLocaleString('default', { weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  document.getElementById('stale-summary').textContent =
    `Your session from ${when} was never ended. It has ${plural(live.setsThisSession.length, 'logged set')}.`
    + (live.mode === MODE.LIFTING ? ' The set that was in progress won\'t be included.' : '');
  document.querySelector('.app').inert = true;
  openModal('stale-modal');
  document.getElementById('stale-save-btn').focus();
}
function closeStalePrompt() {
  document.querySelector('.app').inert = false;
  closeModal('stale-modal');
}
function saveStaleSession() {
  const live = readLiveSession();
  if (live) {
    // End it at the last activity. The final rest stays blank: nobody timed its end.
    addToHistory(setCoreNote({
      startTime: live.sessionStart,
      duration: Math.floor((live.savedAt - live.sessionStart) / 1000),
      name: (live.sessionName || '').trim() || 'Untitled',
      notes: live.sessionNotes || '',
      sets: live.setsThisSession,
    }, live.sessionCore));
  }
  localStorage.removeItem(LIVE_KEY);
  closeStalePrompt();
}
function discardStaleSession() {
  if (!confirm('Discard this session? Its sets will not be saved to history.')) return;
  localStorage.removeItem(LIVE_KEY);
  closeStalePrompt();
}

// Keep a second open tab in step. Otherwise it would write its own outdated copy of
// the session or the history over this one.
window.addEventListener('storage', (e) => {
  if (e.key === HISTORY_KEY) history = loadHistory();
  if (e.key === DELETED_KEY) deletedSessions = loadDeleted();
  if (e.key === SETTINGS_KEY && e.newValue !== null) {
    Object.assign(SETTINGS, loadSettings());
    render();
  }
  if (e.key !== LIVE_KEY) return;
  closeStalePrompt();
  const live = readLiveSession();
  if (live) {
    adoptLiveSession(live);
  } else if (inSession()) {
    closeModal('end-modal');
    resetSession();
  }
});
