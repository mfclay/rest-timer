// ============== HISTORY ==============
// One page: a calendar beside a weekly grid (or one exercise's progress) and the sessions.
// focus narrows all of it to { lift: name } or { core: true }. openKey is the session showing
// its sets, and editing is true while that session's core and notes are being changed.
// weeks is the time range, 0 for everything.
const historyView = { focus: null, weeks: 13, metric: 'best', openKey: null, editing: false, moreLifts: false };
const HISTORY_RANGES = [[4, '4 weeks'], [13, '3 months'], [0, 'All']];
const GAP_NOTE_DAYS = 21; // say so in the list when this long passed between sessions

function openHistory() {
  Object.assign(historyView, { focus: null, openKey: null, editing: false, moreLifts: false });
  renderHistory({ toTop: true });
  openModal('history-modal');
}

// Past sessions plus the in-progress one, in a single shape so "today, still going" is
// treated like any other workout. Newest first.
function allSessionEntries() {
  const entries = history.map(s => ({ key: String(s.startTime), active: false, session: s }));
  if (inSession() && STATE.sessionStart) {
    entries.push({
      key: 'current',
      active: true,
      session: setCoreNote({
        startTime: STATE.sessionStart,
        duration: Math.floor((Date.now() - STATE.sessionStart) / 1000),
        name: STATE.sessionName || 'Current session',
        notes: STATE.sessionNotes,
        sets: STATE.setsThisSession,
      }, STATE.sessionCore),
    });
  }
  return entries.sort((a, b) => b.session.startTime - a.session.startTime);
}

function isInFocus(entry) {
  const { focus } = historyView;
  if (!focus) return true;
  return focus.core ? !!coreNote(entry.session) : entry.lifts.has(focus.lift);
}

function renderHistory({ toTop = false } = {}) {
  const main = document.getElementById('history-main');
  const side = document.getElementById('history-side');
  const scrolled = main.scrollTop;
  jumpedTo = null;
  hideHistoryTip();
  document.getElementById('history-range').innerHTML = segmentedHtml('range', HISTORY_RANGES, historyView.weeks);

  const all = allSessionEntries();
  if (all.length === 0) {
    side.innerHTML = '';
    main.innerHTML = '<div class="empty-history">No sessions yet. Start your first one to see it here.</div>';
    return;
  }
  const exercises = measureLifts(all);
  const oldest = all[all.length - 1].session.startTime;
  const from = historyView.weeks ? weeksBefore(Date.now(), historyView.weeks - 1) : oldest;
  const ranged = all.filter(e => e.session.startTime >= from);
  const listed = ranged.filter(isInFocus);

  const { focus } = historyView;
  let top;
  if (!focus) top = overviewHtml(ranged, exercises, from);
  else if (focus.core) top = coreProgressHtml(listed, from);
  else top = liftProgressHtml(listed, all, exercises, from, main);
  main.innerHTML = top + sessionListHtml(listed, exercises);
  side.innerHTML = `<div id="history-calendar"></div>${focus ? '' : historyTotalsHtml(ranged, from)}`;
  main.scrollTop = toTop ? 0 : scrolled;
  syncCalendar();
}

function segmentedHtml(action, options, current) {
  return options.map(([value, text]) =>
    `<button data-history="${action}" data-value="${value}" aria-pressed="${value === current}">${text}</button>`).join('');
}
function statHtml(valueHtml, label) {
  return `<div class="stat"><div class="num">${valueHtml}</div><div class="lbl">${escapeHtml(label)}</div></div>`;
}
function historyTotalsHtml(entries, from) {
  const oldest = entries.length ? entries[entries.length - 1].session.startTime : Date.now();
  const weeks = Math.max(1, (Date.now() - Math.max(from, oldest)) / (7 * DAY_MS));
  const seconds = entries.reduce((sum, e) => sum + (Number(e.session.duration) || 0), 0);
  return `<div class="history-totals">
    ${statHtml(entries.length, `${entries.length === 1 ? 'session' : 'sessions'}, ${(entries.length / weeks).toFixed(1)} a week`)}
    ${statHtml(fmtDuration(seconds), 'total time')}
    ${statHtml(`${entries.filter(e => coreNote(e.session)).length} of ${entries.length}`, 'with core')}
  </div>`;
}

// ---- Top of the page: everything, one exercise, or core ----
function overviewHtml(ranged, exercises, from) {
  // One-offs stay out of the way unless they're all there is
  const regular = exercises.filter(x => x.days.size > 1);
  const shown = historyView.moreLifts || regular.length === 0 ? exercises : regular;
  const rows = shown.map(x => ({ name: x.name, action: 'lift', value: x.name, unit: 'set', count: e => e.lifts.get(x.name)?.sets.length || 0 }));
  if (allSessionEntries().some(e => coreNote(e.session))) rows.push({ name: 'Core', action: 'core', unit: 'session', count: e => (coreNote(e.session) ? 1 : 0) });
  const hidden = exercises.length - shown.length;
  return `
    <div class="phone-totals">${historyTotalsHtml(ranged, from)}</div>
    <div class="history-caption">Sets each week, brighter for more. Pick one to see its progress.</div>
    ${weekGridHtml(ranged, rows, from)}
    ${hidden > 0 ? `<button class="history-link" data-history="more">Show ${hidden} more</button>` : ''}
  `;
}
function focusHeadHtml(name, extra = '') {
  return `
    <button class="history-btn" id="history-back" data-history="everything">&larr; Everything</button>
    <div class="focus-head"><h2>${escapeHtml(name)}</h2>${extra}</div>
  `;
}
function coreProgressHtml(listed, from) {
  const kinds = new Map();
  listed.forEach(e => coreKinds(e.session).forEach(k => kinds.set(k, (kinds.get(k) || 0) + 1)));
  const top = [...kinds].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const rows = top.map(([kind]) => ({ name: kind, unit: 'session', count: e => (coreKinds(e.session).includes(kind) ? 1 : 0) }));
  return `
    ${focusHeadHtml('Core')}
    <div class="stat-tiles">${top.slice(0, 3).map(([kind, n]) => statHtml(`${n}×`, kind)).join('')}</div>
    ${rows.length ? `<div class="history-caption">Sessions each week</div>${weekGridHtml(listed, rows, from)}` : ''}
  `;
}
function liftProgressHtml(listed, all, exercises, from, main) {
  const name = historyView.focus.lift;
  const bodyweight = exercises.find(x => x.name === name)?.bodyweight;
  const byBest = historyView.metric === 'best';
  const ever = all.filter(e => e.lifts.has(name)); // newest first
  const latest = ever[0];
  const record = ever.reduce((a, b) => (b.lifts.get(name).score >= a.lifts.get(name).score ? b : a));
  const best = (e, tag) => setHtml(e.lifts.get(name).best, bodyweight, tag);

  let caption;
  if (bodyweight) caption = byBest ? 'Most reps in one set, each session' : 'Reps added up for each session';
  else caption = byBest ? `Best set each session, as an estimated one-rep max (${SETTINGS.unit}), so extra reps count too` : `Weight × reps, added up for each session (${SETTINGS.unit})`;
  const points = [...listed].reverse().map(e => {
    const lift = e.lifts.get(name);
    const total = `${lift.total.toLocaleString()} ${bodyweight ? 'reps' : SETTINGS.unit}`;
    return {
      time: e.session.startTime,
      value: byBest ? lift.score : lift.total,
      label: byBest ? best(e, 'tspan') : total,
      tip: byBest ? best(e) : total,
      detail: lift.sets.map(s => setHtml(s, bodyweight)).join(', '),
    };
  });
  const width = Math.max(280, main.clientWidth - parseFloat(getComputedStyle(main).paddingLeft) - parseFloat(getComputedStyle(main).paddingRight));
  const metrics = [['best', 'Best set'], ['total', bodyweight ? 'Total reps' : 'Total weight']];
  return `
    ${focusHeadHtml(name, `<div class="seg-group" role="group" aria-label="Measure">${segmentedHtml('metric', metrics, historyView.metric)}</div>`)}
    <div class="stat-tiles">
      ${statHtml(best(latest), `last time, ${shortDate(latest.session.startTime)}`)}
      ${statHtml(best(record), `all-time best, ${shortDate(record.session.startTime)}`)}
      ${statHtml(listed.length, `${listed.length === 1 ? 'session' : 'sessions'} in ${historyView.weeks ? 'this range' : 'all'}`)}
    </div>
    ${points.length ? `<div class="history-caption">${caption}</div>${progressChartHtml(points, { width, from, title: `${name}: ${caption}`, zeroBased: !byBest })}` : ''}
  `;
}

// ---- Sessions ----
function sessionListHtml(listed, exercises) {
  if (listed.length === 0) {
    const what = historyView.focus ? `No ${historyView.focus.core ? 'core' : historyView.focus.lift}` : 'No sessions';
    return `<div class="empty-history">${escapeHtml(what)} in this range.</div>`;
  }
  let month = null;
  return listed.map((entry, i) => {
    const start = new Date(entry.session.startTime);
    const newer = listed[i - 1];
    const gap = newer && !historyView.focus ? (newer.session.startTime - entry.session.startTime) / DAY_MS : 0;
    let html = gap > GAP_NOTE_DAYS ? `<div class="gap-note">${plural(Math.round(gap / 7), 'week')} off</div>` : '';
    const thisMonth = `${start.getFullYear()}-${start.getMonth()}`;
    if (thisMonth !== month) {
      month = thisMonth;
      // Phones show the calendar here, since there's no room beside the list
      html += `<div class="month-title">${monthTitle(start)}</div><div class="month-calendar" data-month="${monthTitle(start)}">${calendarHtml(start, listed)}</div>`;
    }
    return html + sessionCardHtml(entry, exercises);
  }).join('');
}

function sessionCardHtml(entry, exercises) {
  const s = entry.session;
  const { focus } = historyView;
  const open = historyView.openKey === entry.key;
  const isBodyweight = name => exercises.find(x => x.name === name).bodyweight;
  let body = '';
  if (open) {
    body = `<div class="session-card-detail">${sessionDetailHtml(entry, isBodyweight)}</div>`;
  } else {
    const lifts = [...entry.lifts].filter(([name]) => !focus || focus.lift === name);
    body = `
      ${lifts.length ? `<div class="lifts ${focus ? 'one' : ''}">${lifts.map(([name, lift]) => liftHtml(name, lift, isBodyweight(name))).join('')}</div>` : ''}
      ${!focus || focus.core ? coreLineHtml(s) : ''}
      ${s.notes && !focus && !coreNote(s) ? `<div class="session-card-note">"${escapeHtml(s.notes)}"</div>` : ''}
    `;
  }
  return `
    <article class="session-card ${entry.active ? 'active' : ''}" data-key="${escapeHtml(entry.key)}" data-start="${Number(s.startTime)}">
      <button class="session-card-head" data-history="toggle" data-value="${escapeHtml(entry.key)}" aria-expanded="${open}">
        <span class="session-card-date">${sessionDate(s.startTime)}</span>
        <span class="session-card-name">${escapeHtml(s.name || 'Untitled')}</span>
        <span class="session-card-dur">${entry.active ? 'IN PROGRESS' : fmtDuration(Number(s.duration) || 0)}</span>
      </button>
      ${body}
    </article>
  `;
}
function liftHtml(name, lift, bodyweight) {
  const focused = !!historyView.focus;
  const [mark, meaning] = { 1: ['▲', 'Better than last time'], 0: ['=', 'Same as last time'], '-1': ['▼', 'Lower than last time'] }[lift.trend] ?? ['', ''];
  const bestYet = lift.isBest ? '<span class="best-yet">Best yet</span>' : '';
  return `
    <div class="lift">
      ${focused ? `
        <span class="lift-count">${plural(lift.sets.length, 'set')}</span>
        <span class="set-tiles">${lift.sets.map(s => setTileHtml(s, bodyweight)).join(' ')}</span>
        ${bestYet}
      ` : `
        <button class="lift-name" data-history="lift" data-value="${escapeHtml(name)}">${escapeHtml(name)}</button>
        ${bestYet}
        <span class="lift-sets">${setHtml(lift.best, bodyweight)}</span>
      `}
      <span class="lift-trend ${lift.trend > 0 ? 'up' : ''}" title="${meaning}" ${meaning ? `role="img" aria-label="${meaning}"` : ''}>${mark}</span>
    </div>
  `;
}
function coreLineHtml(s) {
  const note = coreNote(s);
  return note ? `<div class="core-line"><span class="core-tag">Core</span>${escapeHtml(note)}</div>` : '';
}

// An open card: every set and the rest after it, then core and notes
function sessionDetailHtml(entry, isBodyweight) {
  const s = entry.session;
  const start = new Date(s.startTime);
  const groups = [...entry.lifts].map(([name, lift]) => {
    const sets = s.sets.filter(set => String(set.exercise || '—') === name);
    return `
      <div class="detail-group">
        <div class="detail-group-head">
          <button class="detail-group-name" data-history="lift" data-value="${escapeHtml(name)}">${escapeHtml(name)}</button>
          <span class="detail-group-meta">${plural(sets.length, 'set')}${isBodyweight(name) ? '' : ` · ${lift.total.toLocaleString()} ${SETTINGS.unit}`}</span>
        </div>
        ${sets.map(set => `
          <div class="detail-set">
            ${setHtml(set, isBodyweight(name))}
            <span class="detail-set-rest">${set.restAfter ? `rest ${fmtTime(Number(set.restAfter))}` : '—'}</span>
          </div>
        `).join('')}
      </div>
    `;
  }).join('');
  return `
    <div class="detail-date">Started ${start.toLocaleTimeString('default', { hour: 'numeric', minute: '2-digit' })}</div>
    <div class="detail-groups">${groups || '<div class="empty-history">No sets were logged in this session.</div>'}</div>
    ${historyView.editing && !entry.active ? sessionEditHtml(s) : sessionNotesHtml(s, entry.active)}
  `;
}
function sessionNotesHtml(s, active) {
  const hasText = coreNote(s) || s.notes;
  return `
    ${coreLineHtml(s)}
    ${s.notes ? `<div class="detail-notes">"${escapeHtml(s.notes)}"</div>` : ''}
    ${active ? '' : `
      <div class="detail-actions">
        <button class="history-btn detail-edit" data-history="edit">${hasText ? 'Edit core and notes' : 'Add core or notes'}</button>
        <button class="history-btn detail-delete" data-history="delete">Delete session</button>
      </div>
    `}
  `;
}
function sessionEditHtml(s) {
  return `
    <div class="detail-form">
      <div class="modal-section">${coreFieldHtml('edit-core', 'edit-notes', coreNote(s))}</div>
      <div class="modal-section-label">Notes</div>
      <textarea id="edit-notes" class="modal-textarea">${escapeHtml(s.notes || '')}</textarea>
      <div class="modal-actions">
        <button class="modal-btn secondary" data-history="cancel">Cancel</button>
        <button class="modal-btn primary" data-history="save">Save</button>
      </div>
    </div>
  `;
}

// ---- Changing what's shown ----
function cardFor(key) {
  return [...document.querySelectorAll('#history-main .session-card')].find(c => c.dataset.key === key);
}
function toggleSession(key) {
  keepSessionEdit();
  historyView.openKey = historyView.openKey === key ? null : key;
  renderHistory();
  const card = cardFor(key);
  card.querySelector('.session-card-head').focus({ preventScroll: true });
  card.scrollIntoView({ block: 'nearest' });
}
function focusHistory(focus) {
  keepSessionEdit();
  historyView.focus = focus;
  historyView.openKey = null;
  renderHistory({ toTop: true });
  document.getElementById('history-back')?.focus({ preventScroll: true });
}
function openSessionEntry() { return history.find(s => String(s.startTime) === historyView.openKey); }
function editSession() {
  historyView.editing = true;
  renderHistory();
  document.querySelector('.detail-form .modal-actions').scrollIntoView({ block: 'nearest' });
}
// Also runs when History closes or moves on mid-edit, so typed text isn't lost
function keepSessionEdit() {
  if (!historyView.editing) return;
  historyView.editing = false;
  const session = openSessionEntry();
  if (!session) return;
  const before = JSON.stringify(session);
  session.notes = document.getElementById('edit-notes').value;
  setCoreNote(session, coreFieldValue('edit-core'));
  if (JSON.stringify(session) === before) return;
  session.updatedAt = changedNow(session.updatedAt);
  saveHistory();
}
function saveSessionEdit() {
  if (!historyView.editing) return;
  keepSessionEdit();
  renderHistory();
}
function deleteSession() {
  const session = openSessionEntry();
  if (!session) return;
  const day = new Date(session.startTime).toLocaleDateString('default', { month: 'long', day: 'numeric' });
  if (!confirm(`Delete "${session.name || 'Untitled'}" from ${day}, with its ${plural(session.sets.length, 'set')}? This can't be undone.`)) return;
  history = history.filter(s => s !== session);
  deletedSessions[session.startTime] = changedNow(session.updatedAt);
  storeDeleted();
  saveHistory();
  historyView.openKey = null;
  // The exercise may have gone with it
  const { focus } = historyView;
  if (focus?.lift && !history.some(s => s.sets.some(x => String(x.exercise || '—') === focus.lift))) historyView.focus = null;
  renderHistory();
}

const HISTORY_ACTIONS = {
  range: value => { keepSessionEdit(); historyView.weeks = Number(value); renderHistory({ toTop: true }); },
  metric: value => { keepSessionEdit(); historyView.metric = value; renderHistory(); },
  lift: value => focusHistory({ lift: value }),
  core: () => focusHistory({ core: true }),
  everything: () => focusHistory(null),
  more: () => { keepSessionEdit(); historyView.moreLifts = true; renderHistory(); },
  toggle: toggleSession,
  day: value => scrollToCard(c => dayKey(Number(c.dataset.start)) === value),
  month: value => scrollToCard(c => c.dataset.start === value),
  edit: editSession,
  cancel: () => { historyView.editing = false; renderHistory(); },
  save: saveSessionEdit,
  delete: deleteSession,
};
(() => {
  const modal = document.getElementById('history-modal');
  const main = document.getElementById('history-main');
  modal.addEventListener('click', e => {
    const target = e.target.closest('[data-history]');
    if (target) { HISTORY_ACTIONS[target.dataset.history](target.dataset.value); return; }
    const chart = e.target.closest('.progress-chart');
    if (chart) { const { time } = nearestSpot(chart, e.clientX); scrollToCard(c => Number(c.dataset.start) === time); return; }
    // The rest of a closed card opens it too
    const card = e.target.closest('.session-card');
    if (card && !e.target.closest('.session-card-detail')) toggleSession(card.dataset.key);
  });
  main.addEventListener('pointermove', trackHistoryTip);
  main.addEventListener('pointerleave', hideHistoryTip);
  // Scrolling by hand lets the calendar follow the list again after a jump. It's updated here
  // because at the end of the list there's nothing left to scroll, so no scroll event comes.
  ['wheel', 'touchmove', 'pointerdown', 'keydown'].forEach(type => main.addEventListener(type, () => {
    if (jumpedTo === null) return;
    jumpedTo = null;
    syncCalendar();
  }, { passive: true }));
  main.addEventListener('scroll', () => { hideHistoryTip(); syncCalendar(); }, { passive: true });
  let width = window.innerWidth;
  window.addEventListener('resize', () => {
    if (window.innerWidth === width) return; // a phone's keyboard only changes the height
    width = window.innerWidth;
    if (modal.classList.contains('show') && !historyView.editing) renderHistory();
  });
})();

// ---- Calendar ----
function monthTitle(date) { return date.toLocaleDateString('default', { month: 'long', year: 'numeric' }); }
function calendarHtml(date, entries) {
  const year = date.getFullYear();
  const month = date.getMonth();
  const today = dayKey(Date.now());
  const worked = new Set(entries.map(e => dayKey(e.session.startTime)));
  let cells = 'SMTWTFS'.split('').map(d => `<div class="cal-dow">${d}</div>`).join('');
  cells += '<div></div>'.repeat(new Date(year, month, 1).getDay());
  for (let d = 1; d <= new Date(year, month + 1, 0).getDate(); d++) {
    const key = dayKey(new Date(year, month, d));
    const cls = `cal-day ${key === today ? 'today' : ''}`;
    cells += worked.has(key)
      ? `<button class="${cls} worked" data-history="day" data-value="${key}" title="Go to this day">${d}</button>`
      : `<div class="${cls}">${d}</div>`;
  }
  return `<div class="cal-grid">${cells}</div>`;
}

// The calendar beside the list follows whichever session is at the top of it, or the one just
// jumped to, which can't reach the top if it's near the end of the list
let jumpedTo = null; // a card's data-start
function syncCalendar() {
  const box = document.getElementById('history-calendar');
  if (!box) return;
  const main = document.getElementById('history-main');
  const cards = [...main.querySelectorAll('.session-card')];
  const line = main.getBoundingClientRect().top + 60;
  const atEnd = main.scrollTop > 0 && main.scrollTop + main.clientHeight >= main.scrollHeight - 2;
  const current = cards.find(c => c.dataset.start === jumpedTo)
    ?? (atEnd ? cards[cards.length - 1] : cards.find(c => c.getBoundingClientRect().bottom > line));
  const date = current ? new Date(Number(current.dataset.start)) : new Date();
  const month = monthTitle(date);
  if (box.dataset.month !== month) {
    box.dataset.month = month;
    const entries = cards.map(c => ({ session: { startTime: Number(c.dataset.start) } }));
    // Earlier and Later go to the newest session of the next month that has any
    const months = cards.map(c => monthTitle(new Date(Number(c.dataset.start))));
    const first = months.indexOf(month);
    const older = cards[months.lastIndexOf(month) + 1];
    const newer = first > 0 ? cards[months.indexOf(months[first - 1])] : null;
    const nav = (card, text, label) => `<button class="history-btn" data-history="month" data-value="${card?.dataset.start ?? ''}" aria-label="${label}" ${card ? '' : 'disabled'}>${text}</button>`;
    box.innerHTML = `<div class="month-header"><div class="month-name">${month}</div><div class="month-nav">${nav(older, '&lt;', 'Earlier')}${nav(newer, '&gt;', 'Later')}</div></div>${calendarHtml(date, entries)}`;
  }
  const day = current && (jumpedTo !== null || main.scrollTop > 40) ? dayKey(date) : null;
  box.querySelectorAll('.cal-day.worked').forEach(b => b.classList.toggle('current', b.dataset.value === day));
}
function scrollToCard(matches) {
  const card = [...document.querySelectorAll('#history-main .session-card')].find(matches);
  if (!card) return;
  const main = document.getElementById('history-main');
  jumpedTo = card.dataset.start;
  syncCalendar(); // now, since there's no scroll event if the list can't move
  main.scrollTo({ top: main.scrollTop + card.getBoundingClientRect().top - main.getBoundingClientRect().top - 40, behavior: 'smooth' });
}

// ---- Dates ----
// Counts midnights passed, not 24-hour periods. Rounding covers the 23- and 25-hour
// days when the clocks change.
function calendarDaysAgo(date) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((today - day) / DAY_MS);
}
function shortDate(ts) {
  const d = new Date(ts);
  const thisYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('default', { month: 'short', day: 'numeric', ...(thisYear ? {} : { year: 'numeric' }) });
}
function sessionDate(ts) {
  const d = new Date(ts);
  const ago = calendarDaysAgo(d);
  if (ago === 0) return 'Today';
  if (ago === 1) return 'Yesterday';
  return `${d.toLocaleDateString('default', { weekday: 'short' })}, ${shortDate(ts)}`;
}
