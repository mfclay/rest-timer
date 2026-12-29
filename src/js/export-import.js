// ============== DATA EXPORT/IMPORT ==============
function csvCell(value) { return `"${String(value ?? '').replace(/"/g, '""')}"`; }
function exportCSV() {
  const rows = [['session_start','session_name','session_notes','set_num','exercise','weight','reps','lift_duration_s','rest_after_s']];
  history.forEach(s => {
    s.sets.forEach(set => {
      rows.push([
        new Date(s.startTime).toISOString(),
        s.name,
        s.notes,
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
      if (Array.isArray(data)) {
        history = data;
        saveHistory();
        alert('Imported ' + data.length + ' sessions.');
      }
    } catch (err) {
      alert('Could not parse file. Only JSON exports are importable.');
    }
  };
  reader.readAsText(file);
}
