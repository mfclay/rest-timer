// ============== CORE WORKOUT ==============
// Whether core was done, and what: session.core = { note }, the exercises as text separated by
// commas ("dead bugs 3×12, plank 2×45s"). Sessions without core have no `core` field.
const RECENT_CORE_LIMIT = 8;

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

// The exercises in some core text, each listed once whatever its capitals
function coreItems(...notes) {
  const byText = new Map();
  notes.join(',').split(',').map(s => s.trim()).filter(Boolean).forEach(item => {
    if (!byText.has(item.toLowerCase())) byText.set(item.toLowerCase(), item);
  });
  return [...byText.values()];
}
function sameCoreItem(a, b) { return a.toLowerCase() === b.toLowerCase(); }

// What kinds of core a session had, without the sets and reps: "Plank 2×45s" is "plank"
function coreKinds(session) {
  return coreItems(...coreItems(coreNote(session)).map(item =>
    item.toLowerCase().replace(/\S*\d\S*|(?<=\s|^)[x×](?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim() || item.toLowerCase()));
}

function recentCoreItems() {
  const newestFirst = [...history].sort((a, b) => b.startTime - a.startTime);
  return coreItems(...newestFirst.map(coreNote)).slice(0, RECENT_CORE_LIMIT);
}

// The Core field is the same in End session, Notes and History: a box for adding an exercise,
// then a pill for each one. The highlighted pills are what was done.
function coreFieldHtml(id, notesId, value) {
  const done = coreItems(value || '');
  const recent = recentCoreItems();
  const isDone = item => done.some(d => sameCoreItem(d, item));
  const pills = [
    ...done.filter(d => !recent.some(r => sameCoreItem(r, d))).map(d => corePillHtml(d, true)),
    ...recent.map(r => corePillHtml(r, isDone(r))),
  ];
  return `
    <div class="modal-section-label">Core (optional)</div>
    <div class="core-add">
      <input id="${id}" class="modal-input" placeholder="Add, like plank 2×45s" aria-label="Add a core exercise" autocomplete="off" enterkeyhint="done" data-enter-to="${notesId}" />
      <button type="button" class="add-btn" onclick="addCoreItems('${id}')">Add</button>
    </div>
    <div class="core-pills" onclick="toggleCorePill(event)">${pills.join('')}</div>
  `;
}
function corePillHtml(item, on) {
  return `<button type="button" class="core-pill" aria-pressed="${on}">${escapeHtml(item)}</button>`;
}
function showCoreField(containerId, id, notesId, value) {
  document.getElementById(containerId).innerHTML = coreFieldHtml(id, notesId, value);
}
function corePills(id) {
  return document.getElementById(id).closest('.core-add').nextElementSibling;
}
function toggleCorePill(e) {
  const pill = e.target.closest('.core-pill');
  if (pill) pill.setAttribute('aria-pressed', pill.getAttribute('aria-pressed') !== 'true');
}
// Turns what's typed into highlighted pills at the front. Returns false if nothing was typed.
function addCoreItems(id) {
  const input = document.getElementById(id);
  const pills = corePills(id);
  const items = coreItems(input.value);
  [...pills.children].filter(p => items.some(i => sameCoreItem(i, p.textContent))).forEach(p => p.remove());
  pills.insertAdjacentHTML('afterbegin', items.map(i => corePillHtml(i, true)).join(''));
  input.value = '';
  input.focus();
  return items.length > 0;
}
// What was done: the highlighted pills, plus anything typed but not added yet
function coreFieldValue(id) {
  const done = [...corePills(id).querySelectorAll('[aria-pressed="true"]')].map(p => p.textContent);
  return coreItems(...done, document.getElementById(id).value).join(', ');
}
