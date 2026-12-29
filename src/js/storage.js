// ============== STORAGE ==============
// Reads a saved value. If it's damaged, sets it aside under another key (so the next
// save can't overwrite it) and returns null, so the app still opens.
function readStored(key, label, isValid) {
  const raw = localStorage.getItem(key);
  if (raw === null) return null;
  try {
    const value = JSON.parse(raw);
    if (isValid(value)) return value;
  } catch (e) { /* not JSON: handled below */ }
  localStorage.removeItem(key);
  localStorage.setItem(`${key}-corrupt-${Date.now()}`, raw);
  unreadableData.push(label);
  return null;
}
function reportUnreadableData() {
  if (unreadableData.length === 0) return;
  alert(`Your saved ${unreadableData.join(' and ')} couldn't be read, so the app is starting without it. The damaged copy is still in this browser's storage.`);
  unreadableData.length = 0;
}

function loadSettings() {
  const stored = readStored('rt-settings', 'settings', v => v !== null && typeof v === 'object' && !Array.isArray(v));
  return { ...structuredClone(DEFAULT_SETTINGS), ...stored };
}
function saveSettings() { localStorage.setItem('rt-settings', JSON.stringify(SETTINGS)); }
function loadHistory() {
  return readStored('rt-history', 'workout history', Array.isArray) ?? [];
}
function saveHistory() { localStorage.setItem('rt-history', JSON.stringify(history)); }

// The session in progress is saved on every change, so a reload (or the phone
// dropping the tab between sets) picks up where it left off.
const LIVE_KEY = 'rt-live';
const LIVE_FIELDS = [
  'mode', 'sessionStart', 'modeStart', 'currentSetNumber',
  'currentExercise', 'currentWeight', 'currentReps', 'setsThisSession',
  'sessionName', 'sessionNotes', 'sessionCore', 'paused', 'pausedAt',
];
// After this long with no activity, ask about the session instead of resuming it.
const STALE_SESSION_MS = 3 * 60 * 60 * 1000;

// Does nothing in 'ready': another tab, or a stale session waiting on an answer,
// may still own the stored copy. Only resetSession and the stale prompt remove it.
function saveLiveSession() {
  if (STATE.mode === 'ready') return;
  const live = { savedAt: Date.now() };
  LIVE_FIELDS.forEach(k => { live[k] = STATE[k]; });
  try { localStorage.setItem(LIVE_KEY, JSON.stringify(live)); }
  catch (e) { console.log('Could not save the live session:', e); }
}

function readLiveSession() {
  try {
    const live = JSON.parse(localStorage.getItem(LIVE_KEY));
    const usable = live
      && (live.mode === 'lifting' || live.mode === 'resting')
      && [live.savedAt, live.sessionStart, live.modeStart].every(Number.isFinite)
      && (!live.paused || Number.isFinite(live.pausedAt))
      && Array.isArray(live.setsThisSession);
    return usable ? live : null;
  } catch (e) { return null; }
}

function getRestTarget() {
  return SETTINGS.globalRest ?? SETTINGS.targets[STATE.currentExercise] ?? DEFAULT_REST_SECONDS;
}
