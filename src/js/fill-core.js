// ============== FILL IN CORE FROM NOTES ==============
// Before there was a Core field, core went in the notes. This offers, once, to copy it over:
// Settings lists the sessions whose notes seem to mention core, with a suggestion for each to
// check or change. Only what's checked is saved, and the notes themselves never change.
const CORE_GUESSES = [
  [/pl[ai]nk/, 'planks'],
  [/(^|[^a-z]|ab+|crunch)bal[lzx]/, 'ab ball'], // the first part leaves out basketball
  [/floor|\bmat\b/, 'floor abs'],
  [/leg (lift|raise)/, 'leg lifts'],
  [/dead ?bug/, 'dead bugs'],
  [/hollow/, 'hollow hold'],
  [/sit-? ?up/, 'sit-ups'],
];

// Suggests core text for a note, or null if it doesn't seem to mention any
function guessCore(note) {
  const text = String(note || '').toLowerCase();
  if (/\bno (abs?|core)\b/.test(text)) return null;
  const mentionsAbs = /\babs?\b|\bcore\b/.test(text);
  let found = CORE_GUESSES.filter(([pattern, name]) => pattern.test(text) && (name !== 'floor abs' || mentionsAbs)).map(([, name]) => name);
  if (found.length === 0 && /crunch/.test(text)) found = ['crunches'];
  if (found.length === 0 && mentionsAbs) found = ['abs'];
  if (found.length === 0) return null;
  if (found.length > 1) return found.join(', ');
  const setsAndReps = text.match(/(\d+)\s*[x×]\s*(\d+s?)/);
  if (setsAndReps) return `${found[0]} ${setsAndReps[1]}×${setsAndReps[2]}`;
  const rounds = text.match(/(\d+(?:\.\d+)?(?:-\d+)?)\s*[x×]/)?.[1] ?? text.match(/[x×]\s*(\d+(?:\.\d+)?)/)?.[1];
  return rounds ? `${found[0]} ×${rounds}` : found[0];
}

const fillDrafts = new Map(); // startTime -> { on, text }, so closing the dialog keeps changes
function coreFillCandidates() {
  if (SETTINGS.coreFilled) return [];
  return [...history].sort((a, b) => b.startTime - a.startTime)
    .filter(s => !coreNote(s))
    .map(s => ({ session: s, guess: guessCore(s.notes) }))
    .filter(c => c.guess);
}
function renderFillCoreButton() {
  const button = document.getElementById('fill-core-btn');
  const n = coreFillCandidates().length;
  button.hidden = n === 0;
  button.textContent = `Fill in core from past notes (${plural(n, 'session')})`;
}
function openFillCore() {
  document.getElementById('fill-core-list').innerHTML = coreFillCandidates().map(({ session, guess }) => {
    const { on, text } = fillDrafts.get(session.startTime) ?? { on: true, text: guess };
    return `
      <div class="fill-row" data-start="${Number(session.startTime)}">
        <input type="checkbox" ${on ? 'checked' : ''} aria-label="Fill in ${shortDate(session.startTime)}" onchange="countFillCore()" />
        <div class="fill-note"><b>${shortDate(session.startTime)}</b> "${escapeHtml(session.notes)}"</div>
        <input class="modal-input" value="${escapeHtml(text)}" aria-label="Core for ${shortDate(session.startTime)}" autocomplete="off" />
      </div>
    `;
  }).join('');
  countFillCore();
  closeModal('settings-modal');
  openModal('fill-core-modal');
}
function fillCoreRows() {
  return [...document.querySelectorAll('.fill-row')].map(row => ({
    startTime: Number(row.dataset.start),
    on: row.querySelector('[type="checkbox"]').checked,
    text: row.querySelector('.modal-input').value,
  }));
}
function countFillCore() {
  const n = fillCoreRows().filter(r => r.on).length;
  const save = document.getElementById('fill-core-save');
  save.textContent = `Fill in ${plural(n, 'session')}`;
  save.disabled = n === 0;
}
function keepFillDrafts() {
  fillCoreRows().forEach(({ startTime, on, text }) => fillDrafts.set(startTime, { on, text }));
}
function saveFillCore() {
  const rows = fillCoreRows().filter(r => r.on);
  if (rows.length === 0) return;
  rows.forEach(({ startTime, text }) => {
    const session = history.find(s => s.startTime === startTime);
    if (!session) return;
    setCoreNote(session, coreItems(text).join(', '));
    session.updatedAt = changedNow(session.updatedAt);
  });
  saveHistory();
  SETTINGS.coreFilled = true;
  saveSettings();
  closeModal('fill-core-modal');
}
