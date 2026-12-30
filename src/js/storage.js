// ============== STORAGE ==============
// Everything the app keeps in localStorage. Renaming a key would lose what's saved under it.
const SETTINGS_KEY = 'rt-settings';
const HISTORY_KEY = 'rt-history';
const LIVE_KEY = 'rt-live';
const BACKUP_KEY = 'rt-last-backup'; // when, in milliseconds
const DELETED_KEY = 'rt-deleted'; // startTime -> when it was deleted
const SYNC_KEY = 'rt-sync'; // { userId, on }: the account this device syncs with

const unreadableData = []; // filled by readStored, reported once after the first render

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
  const stored = readStored(SETTINGS_KEY, 'settings', v => v !== null && typeof v === 'object' && !Array.isArray(v));
  return { ...structuredClone(DEFAULT_SETTINGS), ...stored };
}
// The time to put on a change. Always later than the version it replaces, even if that came from a
// device whose clock is ahead, because the latest one wins when devices sync.
function changedNow(previous = 0) { return Math.max(Date.now(), previous + 1); }

function storeSettings() { localStorage.setItem(SETTINGS_KEY, JSON.stringify(SETTINGS)); }
function saveSettings() {
  SETTINGS.updatedAt = changedNow(SETTINGS.updatedAt);
  storeSettings();
  sendChanges();
}
function loadHistory() {
  return readStored(HISTORY_KEY, 'workout history', Array.isArray) ?? [];
}
function storeHistory() { localStorage.setItem(HISTORY_KEY, JSON.stringify(history)); }
// Set updatedAt on any session that changed first, or other devices won't get the change
function saveHistory() {
  storeHistory();
  sendChanges();
}
function loadDeleted() {
  try { return JSON.parse(localStorage.getItem(DELETED_KEY)) ?? {}; } catch (e) { return {}; }
}
function storeDeleted() { localStorage.setItem(DELETED_KEY, JSON.stringify(deletedSessions)); }
// Asks the browser not to clear this data when space runs low. It may say no.
function keepStorage() { navigator.storage?.persist?.().catch(() => {}); }

// The session in progress is saved on every change, so a reload (or the phone
// dropping the tab between sets) picks up where it left off.
const LIVE_FIELDS = [
  'mode', 'sessionStart', 'modeStart', 'currentSetNumber',
  'currentExercise', 'currentWeight', 'currentReps', 'setsThisSession',
  'sessionName', 'sessionNotes', 'sessionCore', 'paused', 'pausedAt',
];
// After this long with no activity, ask about the session instead of resuming it.
const STALE_SESSION_MS = 3 * 60 * 60 * 1000;

// Does nothing outside a session: another tab, or a stale session waiting on an answer,
// may still own the stored copy. Only resetSession and the stale prompt remove it.
function saveLiveSession() {
  if (!inSession()) return;
  const live = { savedAt: Date.now() };
  LIVE_FIELDS.forEach(k => { live[k] = STATE[k]; });
  try { localStorage.setItem(LIVE_KEY, JSON.stringify(live)); }
  catch (e) { console.log('Could not save the live session:', e); }
}

function readLiveSession() {
  try {
    const live = JSON.parse(localStorage.getItem(LIVE_KEY));
    const usable = live
      && (live.mode === MODE.LIFTING || live.mode === MODE.RESTING)
      && [live.savedAt, live.sessionStart, live.modeStart].every(Number.isFinite)
      && (!live.paused || Number.isFinite(live.pausedAt))
      && Array.isArray(live.setsThisSession);
    return usable ? live : null;
  } catch (e) { return null; }
}

function getRestTarget() {
  return SETTINGS.globalRest ?? SETTINGS.targets[STATE.currentExercise] ?? DEFAULT_REST_SECONDS;
}
