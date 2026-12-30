// ============== HISTORY ==============
// Which history screen is showing: the calendar+list, or one session's sets.
// dayFilter narrows the list to a single calendar day. editing is true while a finished
// session's core and notes are being changed in the detail screen.
let historyView = { mode: 'list', sessionKey: null, dayFilter: null, editing: false };

function openHistory() {
  historyView = { mode: 'list', sessionKey: null, dayFilter: null, editing: false };
  renderHistory();
  openModal('history-modal');
}

function renderHistory() {
  const wrap = document.getElementById('history-content');
  if (historyView.mode === 'detail') {
    const html = renderSessionDetail();
    if (html) {
      wrap.classList.remove('history-grid');
      wrap.innerHTML = html;
      return;
    }
    historyView.mode = 'list';  // session vanished (e.g. history reimported)
  }
  wrap.classList.add('history-grid');
  if (history.length === 0 && !inSession()) {
    wrap.innerHTML = '<div class="empty-history" style="grid-column:1/-1;">No sessions yet. Start your first one to see it here.</div>';
    return;
  }
  wrap.innerHTML = `<div>${renderCalendar()}</div><div>${renderSessionList()}</div>`;
}

// Past sessions plus the in-progress one, in a single shape so the list and the
// detail view can treat "today, still going" like any other workout.
function allSessionEntries() {
  const entries = history.map(s => ({ key: String(s.startTime), active: false, session: s }));
  if (inSession() && STATE.sessionStart) {
    entries.push({
      key: 'current',
      active: true,
      session: setCoreNote({
        startTime: STATE.sessionStart,
        duration: Math.floor((Date.now() - STATE.sessionStart) / 1000),
        name: STATE.sessionName,
        notes: STATE.sessionNotes,
        sets: STATE.setsThisSession,
      }, STATE.sessionCore),
    });
  }
  return entries;
}

function openSessionDetail(key) {
  historyView.mode = 'detail';
  historyView.sessionKey = String(key);
  historyView.editing = false;
  renderHistory();
}
function backToHistoryList() {
  keepSessionEdit();
  historyView.mode = 'list';
  historyView.sessionKey = null;
  renderHistory();
}
function editSession() {
  historyView.editing = true;
  renderHistory();
  document.querySelector('.detail-form .modal-actions').scrollIntoView({ block: 'nearest' });
}
function cancelSessionEdit() {
  historyView.editing = false;
  renderHistory();
}
// Also runs when History closes or goes back mid-edit, so typed text isn't lost
function keepSessionEdit() {
  if (!historyView.editing) return;
  historyView.editing = false;
  const session = history.find(s => String(s.startTime) === historyView.sessionKey);
  if (!session) return;
  session.notes = document.getElementById('edit-notes').value;
  setCoreNote(session, coreFieldValue('edit-core'));
  saveHistory();
}
function saveSessionEdit() {
  if (!historyView.editing) return;
  keepSessionEdit();
  renderHistory();
}
function deleteSession() {
  const session = history.find(s => String(s.startTime) === historyView.sessionKey);
  if (!session) return;
  const day = new Date(session.startTime).toLocaleDateString('default', { month: 'long', day: 'numeric' });
  if (!confirm(`Delete "${session.name || 'Untitled'}" from ${day}, with its ${plural(session.sets.length, 'set')}? This can't be undone.`)) return;
  history = history.filter(s => s !== session);
  saveHistory();
  backToHistoryList();
}
function clearDayFilter() {
  historyView.dayFilter = null;
  renderHistory();
}
function openDay(day) {
  const onDay = allSessionEntries().filter(e => sameDay(e.session.startTime, day, calMonth, calYear));
  if (onDay.length === 1) { openSessionDetail(onDay[0].key); return; }
  historyView.dayFilter = { day, month: calMonth, year: calYear };
  historyView.mode = 'list';
  renderHistory();
}
function sameDay(ts, day, month, year) {
  const d = new Date(ts);
  return d.getDate() === day && d.getMonth() === month && d.getFullYear() === year;
}

function renderSessionDetail() {
  const entry = allSessionEntries().find(e => e.key === historyView.sessionKey);
  if (!entry) return null;
  const s = entry.session;
  const d = new Date(s.startTime);

  // Group by exercise, keeping the order each exercise was first performed
  const groups = [];
  const byName = new Map();
  s.sets.forEach(set => {
    const name = set.exercise || '—';
    if (!byName.has(name)) { const g = { name, sets: [] }; byName.set(name, g); groups.push(g); }
    byName.get(name).sets.push(set);
  });

  const volOf = (sets) => sets.reduce((sum, x) => sum + ((x.weight || 0) * (x.reps || 0)), 0);
  const totalVol = volOf(s.sets);

  const groupsHtml = groups.map(g => {
    const gVol = volOf(g.sets);
    const rows = g.sets.map(set => `
      <div class="detail-set">
        <span>${set.weight != null ? escapeHtml(String(set.weight)) : '—'} × ${set.reps ?? '—'}</span>
        <span class="detail-set-rest">${set.restAfter ? `rest ${fmtTime(set.restAfter)}` : '—'}</span>
      </div>
    `).join('');
    return `
      <div class="detail-group">
        <div class="detail-group-head">
          <span class="detail-group-name">${escapeHtml(g.name)}</span>
          <span class="detail-group-meta">${plural(g.sets.length, 'set')}${gVol > 0 ? ` · ${gVol.toLocaleString()} ${SETTINGS.unit}` : ''}</span>
        </div>
        ${rows}
      </div>
    `;
  }).join('');

  return `
    <div class="detail-head">
      <button class="detail-back" onclick="backToHistoryList()">&larr; Back</button>
      <span class="detail-title">${escapeHtml(s.name || 'Untitled')}</span>
      <span class="detail-dur">${entry.active ? 'IN PROGRESS' : fmtTimeLong(s.duration)}</span>
    </div>
    <div class="detail-date">${d.toLocaleDateString('default', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} · started ${d.toLocaleTimeString('default', { hour: 'numeric', minute: '2-digit' })}</div>
    <div class="detail-groups">
      ${groupsHtml || '<div class="empty-history">No sets were logged in this session.</div>'}
    </div>
    ${historyView.editing && !entry.active ? sessionEditHtml(s) : sessionNotesHtml(s, entry.active)}
    <div class="detail-totals">${plural(s.sets.length, 'set')} · ${plural(groups.length, 'exercise')}${totalVol > 0 ? ` · ${totalVol.toLocaleString()} ${SETTINGS.unit} total volume` : ''}</div>
  `;
}

function coreLineHtml(s) {
  const note = coreNote(s);
  return note ? `<div class="core-line"><span class="core-tag">Core</span>${escapeHtml(note)}</div>` : '';
}
function sessionNotesHtml(s, active) {
  const hasText = coreNote(s) || s.notes;
  return `
    ${coreLineHtml(s)}
    ${s.notes ? `<div class="detail-notes">"${escapeHtml(s.notes)}"</div>` : ''}
    ${active ? '' : `
      <div class="detail-actions">
        <button class="detail-edit" onclick="editSession()">${hasText ? 'Edit core and notes' : 'Add core or notes'}</button>
        <button class="detail-delete" onclick="deleteSession()">Delete session</button>
      </div>
    `}
  `;
}
function sessionEditHtml(s) {
  return `
    <div class="detail-form">
      <div id="edit-core-field" class="modal-section">${coreFieldHtml('edit-core', 'edit-notes', coreNote(s))}</div>
      <div class="modal-section-label">Notes</div>
      <textarea id="edit-notes" class="modal-textarea">${escapeHtml(s.notes || '')}</textarea>
      <div class="modal-actions">
        <button class="modal-btn secondary" onclick="cancelSessionEdit()">Cancel</button>
        <button class="modal-btn primary" onclick="saveSessionEdit()">Save</button>
      </div>
    </div>
  `;
}

let calMonth = new Date().getMonth();
let calYear = new Date().getFullYear();

function renderCalendar() {
  const monthName = new Date(calYear, calMonth).toLocaleString('default', { month: 'long', year: 'numeric' });
  const firstDay = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const today = new Date();
  const isToday = (d) => d === today.getDate() && calMonth === today.getMonth() && calYear === today.getFullYear();

  const workedDays = new Set(
    history
      .filter(s => { const d = new Date(s.startTime); return d.getMonth() === calMonth && d.getFullYear() === calYear; })
      .map(s => new Date(s.startTime).getDate())
  );
  if (inSession() && new Date(STATE.sessionStart).getMonth() === calMonth && new Date(STATE.sessionStart).getFullYear() === calYear) {
    workedDays.add(new Date(STATE.sessionStart).getDate());
  }

  const coreDays = new Set(
    allSessionEntries()
      .filter(e => coreNote(e.session))
      .map(e => new Date(e.session.startTime))
      .filter(d => d.getMonth() === calMonth && d.getFullYear() === calYear)
      .map(d => d.getDate())
  );

  const monthSessions = history.filter(s => { const d = new Date(s.startTime); return d.getMonth() === calMonth && d.getFullYear() === calYear; });
  const totalSec = monthSessions.reduce((sum, s) => sum + (s.duration || 0), 0);

  const f = historyView.dayFilter;
  let cells = '';
  for (let i = 0; i < firstDay; i++) cells += `<div class="cal-day empty"></div>`;
  for (let d = 1; d <= daysInMonth; d++) {
    const cls = ['cal-day'];
    const worked = workedDays.has(d);
    if (worked) cls.push('worked');
    if (coreDays.has(d)) cls.push('core');
    if (isToday(d)) cls.push('today');
    if (f && f.day === d && f.month === calMonth && f.year === calYear) cls.push('selected');
    const click = worked ? ` onclick="openDay(${d})" title="View this day"` : '';
    cells += `<div class="${cls.join(' ')}"${click}>${d}</div>`;
  }

  return `
    <div class="month-header">
      <div class="month-name">${monthName}</div>
      <div class="month-nav">
        <button onclick="navMonth(-1)">&lt;</button>
        <button onclick="navMonth(1)">&gt;</button>
      </div>
    </div>
    <div class="cal-grid">
      <div class="cal-dow">S</div><div class="cal-dow">M</div><div class="cal-dow">T</div><div class="cal-dow">W</div><div class="cal-dow">T</div><div class="cal-dow">F</div><div class="cal-dow">S</div>
      ${cells}
    </div>
    <div class="month-stats">
      <div class="stat"><div class="num">${monthSessions.length}</div><div class="lbl">sessions</div></div>
      <div class="stat"><div class="num">${fmtTimeLong(totalSec)}</div><div class="lbl">total time</div></div>
      <div class="stat"><div class="num">${monthSessions.filter(coreNote).length} / ${monthSessions.length}</div><div class="lbl">with core</div></div>
    </div>
  `;
}

function navMonth(delta) {
  calMonth += delta;
  if (calMonth < 0) { calMonth = 11; calYear--; }
  if (calMonth > 11) { calMonth = 0; calYear++; }
  historyView.dayFilter = null;  // the filter is scoped to a month; don't carry it across
  renderHistory();
}

// Counts midnights passed, not 24-hour periods. Rounding covers the 23- and 25-hour
// days when the clocks change.
function calendarDaysAgo(date) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((today - day) / (1000 * 60 * 60 * 24));
}

function renderSessionList() {
  const f = historyView.dayFilter;
  let items = [];
  if (inSession() && (!f || sameDay(STATE.sessionStart, f.day, f.month, f.year))) {
    const dur = Math.floor((Date.now() - STATE.sessionStart) / 1000);
    const totalSets = STATE.setsThisSession.length;
    const exercises = new Set(STATE.setsThisSession.map(s => s.exercise)).size;
    items.push(`
      <div class="session-card active clickable" onclick="openSessionDetail('current')" title="View sets">
        <div class="session-card-head">
          <span class="session-card-name">${escapeHtml(STATE.sessionName || 'Current session')}</span>
          <span class="session-card-dur">IN PROGRESS</span>
        </div>
        <div class="session-card-meta">${plural(exercises, 'exercise')} · ${plural(totalSets, 'set')} · ${fmtTimeLong(dur)}</div>
        ${coreLineHtml({ core: { note: STATE.sessionCore } })}
      </div>
    `);
  }
  let sorted = [...history].sort((a,b) => b.startTime - a.startTime);
  sorted = f ? sorted.filter(s => sameDay(s.startTime, f.day, f.month, f.year)) : sorted.slice(0, 20);
  items = items.concat(sorted.map(s => {
    const d = new Date(s.startTime);
    let dateStr;
    const diffDays = calendarDaysAgo(d);
    if (diffDays === 0) dateStr = 'Today';
    else if (diffDays === 1) dateStr = 'Yesterday';
    else if (diffDays < 7) dateStr = d.toLocaleDateString('default', { weekday: 'long' });
    else dateStr = d.toLocaleDateString('default', { month: 'short', day: 'numeric' });
    const exCount = new Set(s.sets.map(x => x.exercise)).size;
    const totalVol = s.sets.reduce((sum, x) => sum + ((x.weight || 0) * (x.reps || 0)), 0);
    return `
      <div class="session-card clickable" onclick="openSessionDetail(${s.startTime})" title="View sets">
        <div class="session-card-head">
          <span class="session-card-name">${dateStr} · ${escapeHtml(s.name || 'Untitled')}</span>
          <span class="session-card-dur">${fmtTimeLong(s.duration)}</span>
        </div>
        <div class="session-card-meta">${plural(exCount, 'exercise')} · ${plural(s.sets.length, 'set')}${totalVol > 0 ? ` · ${totalVol.toLocaleString()} ${SETTINGS.unit}` : ''}</div>
        ${coreLineHtml(s)}
        ${s.notes ? `<div class="session-card-note">"${escapeHtml(s.notes)}"</div>` : ''}
      </div>
    `;
  }));
  const head = f
    ? `<div class="list-head"><button class="detail-back" onclick="clearDayFilter()">&larr; All</button><span>${new Date(f.year, f.month, f.day).toLocaleDateString('default', { weekday: 'long', month: 'short', day: 'numeric' })}</span></div>`
    : `<div class="list-head">Recent sessions</div>`;
  const empty = f ? 'No sessions on this day.' : 'No sessions yet.';
  return `${head}<div class="session-list">${items.join('') || `<div class="empty-history">${empty}</div>`}</div>`;
}
