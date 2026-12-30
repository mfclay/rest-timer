// ============== BACKUP, RESTORE AND CSV ==============
// A backup is one JSON file with everything worth keeping: history, exercises and settings.
// Raise BACKUP_VERSION only when an older app would misread the file; it refuses newer ones.
const BACKUP_APP = 'rest-timer';
const BACKUP_VERSION = 2; // version 1 was a bare list of sessions, before 1.6.0
const BACKUP_DUE_DAYS = 30;

// Hands the user a file. Phones get the share sheet, because a Home Screen app on an iPhone may
// have nowhere to download to. Returns false if they backed out of it.
async function saveFile(file) {
  if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (e) {
      if (e.name === 'AbortError') return false;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return true;
}
// Today by the user's own clock, as 2026-12-30
function fileDate() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
}

function csvCell(value) { return `"${String(value ?? '').replace(/"/g, '""')}"`; }
async function exportCSV() {
  const rows = [['session_start','session_name','session_notes','session_core','set_num','exercise','weight','reps','lift_duration_s','rest_after_s']];
  history.forEach(s => {
    // A session with no sets still gets a row, so its notes and core aren't left out
    const sets = s.sets.length > 0 ? s.sets : [{}];
    sets.forEach(set => {
      rows.push([
        new Date(s.startTime).toISOString(),
        s.name,
        s.notes,
        coreNote(s),
        set.setNum,
        set.exercise,
        set.weight,
        set.reps,
        set.liftDuration,
        set.restAfter,
      ]);
    });
  });
  const csv = rows.map(r => r.map(csvCell).join(',')).join('\n');
  await saveFile(new File([csv], `rest-timer-history-${fileDate()}.csv`, { type: 'text/csv' }));
}

async function backUp() {
  const time = Date.now();
  const backup = { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: new Date(time).toISOString(), settings: SETTINGS, history };
  const saved = await saveFile(new File([JSON.stringify(backup, null, 2)], `rest-timer-backup-${fileDate()}.json`, { type: 'application/json' }));
  if (!saved) return;
  localStorage.setItem(BACKUP_KEY, String(time));
  renderBackupStatus();
  showToast('Backed up your history, exercises and settings');
}

function renderBackupStatus() {
  const el = document.getElementById('backup-status');
  const last = Number(localStorage.getItem(BACKUP_KEY));
  if (!last) {
    el.textContent = 'Not backed up yet';
    el.classList.toggle('due', history.length > 0);
    return;
  }
  const days = calendarDaysAgo(new Date(last));
  const when = days <= 0 ? 'today' : days === 1 ? 'yesterday' : days < 14 ? `${days} days ago` : `${Math.floor(days / 7)} weeks ago`;
  const since = history.filter(s => s.startTime + (Number(s.duration) || 0) * 1000 > last).length;
  el.textContent = `Last backup: ${when}${since > 0 ? `, ${plural(since, 'session')} since` : ''}`;
  el.classList.toggle('due', since > 0 && days > BACKUP_DUE_DAYS);
}

// ---- Restoring ----
let pendingImport = null; // what was read from the chosen file, while the dialog asks about it

async function importData(e) {
  const file = e.target.files[0];
  if (!file) return;
  const text = await file.text();
  e.target.value = ''; // so the same file can be chosen again
  try {
    pendingImport = readBackup(text);
  } catch (err) {
    alert(err instanceof NewerBackupError
      ? 'That backup is from a newer version of Rest Timer, so nothing was imported. Reload the page to update, then try again.'
      : 'Could not read that file, so nothing was imported. Choose a backup made by this app.');
    return;
  }
  openImport();
}

class NewerBackupError extends Error {}
function readBackup(text) {
  const data = JSON.parse(text);
  const backup = Array.isArray(data) ? { history: data } : data;
  if (!Array.isArray(data)) {
    if (data?.app !== BACKUP_APP || !Array.isArray(data.history)) throw new Error('Not a backup');
    if (!(data.version <= BACKUP_VERSION)) throw new NewerBackupError();
  }
  const usable = backup.history.filter(s => s && Number.isFinite(s.startTime) && Array.isArray(s.sets) && s.sets.every(x => x && typeof x === 'object'));
  const known = new Set(history.map(s => s.startTime));
  return {
    time: Date.parse(backup.exportedAt) || null,
    total: usable.length,
    added: usable.filter(s => !known.has(s.startTime) && known.add(s.startTime)),
    unreadable: backup.history.length - usable.length,
    settings: usableSettings(backup.settings),
  };
}

// The parts of some saved settings that are safe to use, or null if there are no exercises in them
function usableSettings(raw) {
  const targets = Object.entries(raw?.targets ?? {}).filter(([, seconds]) => Number.isFinite(seconds) && seconds > 0);
  if (targets.length === 0) return null;
  const numbers = list => (Array.isArray(list) && list.length > 0 && list.every(Number.isFinite) ? list : null);
  return {
    globalRest: raw.globalRest > 0 && Number.isFinite(raw.globalRest) ? raw.globalRest : null,
    targets: Object.fromEntries(targets),
    quickWeights: Object.fromEntries(targets.map(([name]) => [name, numbers(raw.quickWeights?.[name]) ?? defaultQuickWeights()])),
    quickReps: numbers(raw.quickReps) ?? [...DEFAULT_SETTINGS.quickReps],
    sound: raw.sound !== false,
    wake: raw.wake !== false,
    unit: raw.unit === 'kg' ? 'kg' : 'lb',
    ...(raw.coreFilled === true && { coreFilled: true }),
  };
}

function openImport() {
  const { time, total, added, unreadable, settings } = pendingImport;
  const here = total - added.length;
  let about = 'Every one is already on this device.';
  if (total === 0) about = 'There are none in this file.';
  else if (here === 0) about = 'Adds them all. Nothing here is replaced.';
  else if (added.length > 0) about = `Adds the ${added.length} this device doesn't have. The other ${here} ${here === 1 ? 'stays' : 'stay'} as ${here === 1 ? 'it is' : 'they are'} here.`;
  if (unreadable > 0) about += ` ${unreadable} more couldn't be read and will be skipped.`;

  document.getElementById('import-date').textContent = time
    ? `Made ${new Date(time).toLocaleDateString('default', { month: 'long', day: 'numeric', year: 'numeric' })}` : '';
  document.getElementById('import-count').textContent = plural(total, 'session');
  document.getElementById('import-about').textContent = about;
  const sessionsBox = document.getElementById('import-sessions');
  sessionsBox.checked = added.length > 0;
  sessionsBox.disabled = added.length === 0;
  document.getElementById('import-settings-row').hidden = !settings;
  document.getElementById('import-settings').checked = !!settings;
  updateImportButton();
  closeModal('settings-modal');
  openModal('import-modal');
}
function updateImportButton() {
  document.getElementById('import-save').disabled = !['import-sessions', 'import-settings'].some(id => document.getElementById(id).checked);
}

function runImport() {
  if (document.getElementById('import-save').disabled) return;
  const { time, added, settings } = pendingImport;
  const done = [];
  if (document.getElementById('import-sessions').checked) {
    // On a device with no history yet, this file is its backup too
    if (history.length === 0 && time) localStorage.setItem(BACKUP_KEY, String(time));
    // Importing a session that was deleted here is a choice to have it back
    added.filter(s => s.startTime in deletedSessions).forEach(s => {
      s.updatedAt = changedNow(deletedSessions[s.startTime]);
      delete deletedSessions[s.startTime];
    });
    storeDeleted();
    history = [...history, ...added].sort((a, b) => a.startTime - b.startTime);
    saveHistory();
    keepStorage();
    done.push(`Added ${plural(added.length, 'session')}`);
  }
  if (document.getElementById('import-settings').checked) {
    Object.assign(SETTINGS, settings);
    saveSettings();
    render();
    done.push(done.length ? 'your exercises and settings' : 'Replaced your exercises and settings');
  }
  closeModal('import-modal');
  openSettings();
  showToast(done.join(' and '));
}
