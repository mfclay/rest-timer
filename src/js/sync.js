// ============== SYNC ==============
// Keeps history and settings the same on every device signed in to one account. This file decides
// what to take from the account and what to send. The account itself is a `backend` that the hosted
// version (lakebed/client) hands to connectAccount(). Without one, as on GitHub Pages, sync is off.
//
// Sessions and settings carry updatedAt, and the newest version wins. Anything saved before sync
// existed has none, and counts as 0. Deleted sessions are remembered in deletedSessions, so a
// device that still has one can't bring it back.
const SYNC_RETRY_MS = 30_000;
const SYNC_BATCH_BYTES = 45_000; // Lakebed takes at most 64 KiB in one call

const account = {
  backend: null, // { signIn(), signOut(), save({ sessions, settings }) }
  status: 'loading', // 'loading' | 'out' | 'refused' | 'in'
  userId: null,
  data: null, // what the account has: { sessions: [{ startTime, updatedAt, deleted, json }], settings: { updatedAt, json } | null }
  sending: false,
  failed: false,
};
let syncRetryTimer = null;

function connectAccount(backend) {
  account.backend = backend;
  document.getElementById('sync-section').hidden = false;
  renderSync();
}
// Called whenever the account changes: signing in or out, or another device saving something
function accountChanged({ status, userId = null, data = null }) {
  // A copy, because sendChanges adds to it
  Object.assign(account, { status, userId, data: data && { sessions: [...data.sessions], settings: data.settings } });
  if (status === 'in' && data) {
    takeSettings();
    takeSessions();
    sendChanges();
  }
  renderSync();
}

// ---- Which account this device syncs with, kept so it can tell when sign-in has run out ----
function lastSync() {
  try { return JSON.parse(localStorage.getItem(SYNC_KEY)) ?? {}; } catch (e) { return {}; }
}

function takeSessions() {
  const here = new Map(history.map(s => [s.startTime, s]));
  let changed = false;
  for (const { startTime, updatedAt, deleted, json } of account.data.sessions) {
    const mine = here.get(startTime);
    if (updatedAt <= (mine ? mine.updatedAt ?? 0 : deletedSessions[startTime] ?? -1)) continue;
    if (deleted) {
      deletedSessions[startTime] = updatedAt;
      changed = here.delete(startTime) || changed;
    } else {
      here.set(startTime, JSON.parse(json));
      delete deletedSessions[startTime];
      changed = true;
    }
  }
  storeDeleted();
  if (!changed) return;
  history = [...here.values()].sort((a, b) => a.startTime - b.startTime);
  storeHistory();
  keepStorage();
  const open = document.getElementById('history-modal').classList.contains('show');
  if (open && !historyView.editing) renderHistory();
}

function takeSettings() {
  const theirs = account.data.settings;
  const firstTime = lastSync().userId !== account.userId;
  localStorage.setItem(SYNC_KEY, JSON.stringify({ userId: account.userId, on: true }));
  if (!theirs || (!firstTime && theirs.updatedAt <= (SETTINGS.updatedAt ?? 0))) return;
  const settings = usableSettings(JSON.parse(theirs.json));
  if (!settings) return;
  let { updatedAt } = theirs;
  if (firstTime) {
    // The account's settings win, however recently this device's were touched, but exercises
    // added here come along
    const added = Object.keys(SETTINGS.targets).filter(name => !(name in settings.targets) && !(name in DEFAULT_SETTINGS.targets));
    added.forEach(name => {
      settings.targets[name] = SETTINGS.targets[name];
      settings.quickWeights[name] = SETTINGS.quickWeights[name] ?? defaultQuickWeights();
    });
    if (added.length > 0) updatedAt = changedNow(updatedAt);
  }
  Object.assign(SETTINGS, settings, { updatedAt });
  storeSettings();
  render();
  if (document.getElementById('settings-modal').classList.contains('show')) openSettings();
}

// What this device has that's newer than the account's
function unsentChanges() {
  const theirs = new Map(account.data.sessions.map(row => [row.startTime, row.updatedAt]));
  const sessions = history
    .filter(s => (s.updatedAt ?? 0) > (theirs.get(s.startTime) ?? -1))
    .map(s => ({ startTime: s.startTime, updatedAt: s.updatedAt ?? 0, deleted: false, json: JSON.stringify(s) }));
  Object.entries(deletedSessions).forEach(([start, updatedAt]) => {
    const startTime = Number(start);
    if (updatedAt > (theirs.get(startTime) ?? Infinity)) sessions.push({ startTime, updatedAt, deleted: true, json: '' });
  });
  // Settings that were never changed here are only the defaults, and not worth sending
  const changedHere = localStorage.getItem(SETTINGS_KEY) !== null;
  const updatedAt = SETTINGS.updatedAt ?? 0;
  const settings = changedHere && updatedAt > (account.data.settings?.updatedAt ?? -1)
    ? { updatedAt, json: JSON.stringify(SETTINGS) } : null;
  return { sessions, settings };
}

async function sendChanges() {
  if (!account.backend || account.status !== 'in' || !account.data || account.sending) return;
  account.sending = true;
  clearTimeout(syncRetryTimer);
  try {
    for (;;) {
      const { sessions, settings } = unsentChanges();
      if (sessions.length === 0 && !settings) break;
      const batch = [];
      let bytes = 0;
      for (const item of sessions) {
        bytes += new Blob([JSON.stringify(item)]).size;
        if (batch.length > 0 && bytes > SYNC_BATCH_BYTES) break;
        batch.push(item);
      }
      renderSync();
      const { userId } = account;
      await account.backend.save({ sessions: batch, settings });
      if (account.status !== 'in' || account.userId !== userId) break; // signed out meanwhile
      const sent = new Set(batch.map(item => item.startTime));
      account.data.sessions = [...account.data.sessions.filter(row => !sent.has(row.startTime)), ...batch];
      if (settings) account.data.settings = settings;
    }
    account.failed = false;
  } catch (e) {
    console.log('Could not sync:', e);
    account.failed = true;
    syncRetryTimer = setTimeout(sendChanges, SYNC_RETRY_MS);
  }
  account.sending = false;
  renderSync();
}
window.addEventListener('online', sendChanges);

// ---- In Settings ----
function syncState() {
  if (account.status === 'loading') return { text: 'Connecting…' };
  if (account.status === 'refused') return { text: "This account can't sync here.", warn: true, button: 'Sign out' };
  if (account.status === 'out') {
    return lastSync().on
      ? { text: 'Signed out. New sessions stay on this device until you sign in.', warn: true, button: 'Sign in' }
      : { text: 'Sign in with Google to have your sessions on all your devices.', button: 'Sign in' };
  }
  if (account.failed) return { text: "Couldn't sync. Trying again soon.", warn: true, button: 'Sign out' };
  return { text: account.sending || !account.data ? 'Syncing…' : 'Up to date', button: 'Sign out' };
}
function renderSync() {
  if (!account.backend) return;
  const { text, warn = false, button } = syncState();
  const status = document.getElementById('sync-status');
  status.textContent = text;
  status.classList.toggle('due', warn);
  const buttonEl = document.getElementById('sync-button');
  buttonEl.hidden = !button;
  buttonEl.textContent = button ?? '';
  buttonEl.className = `modal-btn ${button === 'Sign in' ? 'primary' : 'secondary'}`;
  // Nobody opens Settings to check on sync, so the gear says when it needs them
  document.querySelector('.gear').classList.toggle('attention', warn);
}
function syncButton() {
  if (account.status === 'out') { account.backend.signIn(); return; }
  // Signing out on purpose isn't something to warn about later
  localStorage.setItem(SYNC_KEY, JSON.stringify({ ...lastSync(), on: false }));
  account.backend.signOut();
}
