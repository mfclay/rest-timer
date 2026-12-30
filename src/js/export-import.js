// ============== DATA EXPORT/IMPORT ==============
function csvCell(value) { return `"${String(value ?? '').replace(/"/g, '""')}"`; }
function exportCSV() {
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
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `rest-timer-history-${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function exportJSON() {
  const blob = new Blob([JSON.stringify(history, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `rest-timer-history-${new Date().toISOString().slice(0,10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function importData(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const data = JSON.parse(ev.target.result);
      if (!Array.isArray(data)) throw new Error('Not a list of sessions');
      alert(mergeSessions(data));
      renderFillCoreButton();
    } catch (err) {
      alert('Could not read that file, so nothing was imported. Only JSON exports from this app can be imported.');
    }
  };
  reader.readAsText(file);
  e.target.value = ''; // so the same file can be chosen again
}

// Adds the sessions this browser doesn't have, going by start time. The ones it does have stay
// as they are. Returns a message saying what happened.
function mergeSessions(data) {
  const usable = data.filter(s => s && Number.isFinite(s.startTime) && Array.isArray(s.sets) && s.sets.every(x => x && typeof x === 'object'));
  const known = new Set(history.map(s => s.startTime));
  const added = usable.filter(s => !known.has(s.startTime) && known.add(s.startTime));
  if (added.length > 0) {
    history = [...history, ...added].sort((a, b) => a.startTime - b.startTime);
    saveHistory();
  }
  const already = usable.length - added.length;
  const unreadable = data.length - usable.length;
  return [
    `Added ${plural(added.length, 'session')}.`,
    already > 0 ? `${already} already here ${already === 1 ? 'was' : 'were'} left as ${already === 1 ? 'it is' : 'they are'}.` : '',
    unreadable > 0 ? `${unreadable} couldn't be read and ${unreadable === 1 ? 'was' : 'were'} skipped.` : '',
  ].filter(Boolean).join(' ');
}
