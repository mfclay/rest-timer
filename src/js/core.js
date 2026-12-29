// ============== CORE WORKOUT ==============
// Whether core was done, and what, as one line of free text: session.core = { note }.
// Sessions without core have no `core` field.
const RECENT_CORE_LIMIT = 4;

function coreNote(session) {
  const note = session.core?.note;
  return typeof note === 'string' ? note.trim() : '';
}
function setCoreNote(session, note) {
  const text = (note || '').trim();
  if (text) session.core = { note: text };
  else delete session.core;
  return session;
}

// The latest different core notes, newest first
function recentCoreNotes() {
  const byText = new Map();
  [...history].sort((a, b) => b.startTime - a.startTime).forEach(s => {
    const note = coreNote(s);
    if (note && !byText.has(note.toLowerCase())) byText.set(note.toLowerCase(), note);
  });
  return [...byText.values()].slice(0, RECENT_CORE_LIMIT);
}

// The Core line is the same in End session, Notes and History: a field, then chips that
// fill it in one tap. Enter moves on to the notes field.
function coreFieldHtml(id, notesId, value) {
  const chips = recentCoreNotes().map(note =>
    `<button type="button" class="core-chip" data-note="${escapeHtml(note)}">${escapeHtml(note)}</button>`).join('');
  return `
    <div class="modal-section-label">Core (optional)</div>
    <input id="${id}" class="modal-input" placeholder="dead bugs 3×12, plank 2×45s" autocomplete="off" enterkeyhint="next" data-enter-to="${notesId}" value="${escapeHtml(value || '')}" />
    ${chips ? `<div class="core-chips" onclick="pickRecentCore(event, '${id}')">${chips}</div>` : ''}
  `;
}
function showCoreField(containerId, id, notesId, value) {
  document.getElementById(containerId).innerHTML = coreFieldHtml(id, notesId, value);
}
function pickRecentCore(e, id) {
  const chip = e.target.closest('.core-chip');
  if (chip) document.getElementById(id).value = chip.dataset.note;
}
