// ============== MODALS ==============
function openModal(id) { document.getElementById(id).classList.add('show'); }
function closeModal(id) {
  const modal = document.getElementById(id);
  modal.classList.remove('show');
  // A focused button would still respond to Enter while hidden
  if (modal.contains(document.activeElement)) document.activeElement.blur();
}
function closeOnBackdrop(e, id) { if (e.target.id === id) dismissModal(id); }
// Close without submitting (Esc, Cancel or a click outside), keeping any typed notes
function dismissModal(id) {
  MODAL_KEEP_DRAFT[id]?.();
  closeModal(id);
}

let toastTimer = null;
function showToast(text) {
  const toast = document.getElementById('toast');
  toast.textContent = text;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), TOAST_MS);
}

function openSettings() {
  renderTargetsList();
  renderFillCoreButton();
  renderBackupStatus();
  renderSync();
  const active = SETTINGS.globalRest !== null;
  document.getElementById('global-rest-input').value = fmtTime(SETTINGS.globalRest ?? DEFAULT_REST_SECONDS);
  document.getElementById('global-rest-toggle').classList.toggle('on', active);
  document.getElementById('sound-toggle').classList.toggle('on', SETTINGS.sound);
  document.getElementById('wake-toggle').classList.toggle('on', SETTINGS.wake);
  document.querySelectorAll('.seg-opt').forEach(el => el.classList.toggle('active', el.dataset.unit === SETTINGS.unit));
  openModal('settings-modal');
}

function renderTargetsList() {
  const list = document.getElementById('targets-list');
  list.classList.toggle('dimmed', SETTINGS.globalRest !== null);
  list.innerHTML = Object.keys(SETTINGS.targets).map(name => `
    <div class="settings-row">
      <span class="name">${escapeHtml(name)}</span>
      <input class="target-input" value="${fmtTime(SETTINGS.targets[name])}" onchange="updateTarget(${jsString(name)}, this.value)" />
      <button class="delete-btn" onclick="deleteExercise(${jsString(name)})">Remove</button>
    </div>
  `).join('');
}
function updateTarget(name, val) {
  const sec = parseTimeStr(val);
  if (!isNaN(sec) && sec > 0) {
    SETTINGS.targets[name] = sec;
    saveSettings();
  }
}
function toggleGlobalRest() {
  if (SETTINGS.globalRest !== null) {
    SETTINGS.globalRest = null;
  } else {
    const val = parseTimeStr(document.getElementById('global-rest-input').value);
    SETTINGS.globalRest = (!isNaN(val) && val > 0) ? val : DEFAULT_REST_SECONDS;
    document.getElementById('global-rest-input').value = fmtTime(SETTINGS.globalRest);
  }
  const active = SETTINGS.globalRest !== null;
  document.getElementById('global-rest-toggle').classList.toggle('on', active);
  document.getElementById('targets-list').classList.toggle('dimmed', active);
  saveSettings();
}
function updateGlobalRest(val) {
  if (SETTINGS.globalRest === null) return;
  const sec = parseTimeStr(val);
  if (!isNaN(sec) && sec > 0) { SETTINGS.globalRest = sec; saveSettings(); }
}
function deleteExercise(name) {
  delete SETTINGS.targets[name];
  delete SETTINGS.quickWeights[name];
  saveSettings();
  renderTargetsList();
  render();
}
function addExercise() {
  const name = document.getElementById('new-exercise').value.trim();
  const target = parseTimeStr(document.getElementById('new-target').value.trim());
  if (!name) return;
  // Adding a name that's already there only changes its target, and only if one was typed
  if (target > 0) SETTINGS.targets[name] = target;
  else SETTINGS.targets[name] ??= DEFAULT_REST_SECONDS;
  SETTINGS.quickWeights[name] ??= defaultQuickWeights();
  saveSettings();
  document.getElementById('new-exercise').value = '';
  document.getElementById('new-target').value = '';
  renderTargetsList();
  render();
}
function toggleSound() { SETTINGS.sound = !SETTINGS.sound; document.getElementById('sound-toggle').classList.toggle('on', SETTINGS.sound); saveSettings(); }
function toggleWake() {
  SETTINGS.wake = !SETTINGS.wake;
  document.getElementById('wake-toggle').classList.toggle('on', SETTINGS.wake);
  saveSettings();
  if (SETTINGS.wake && inSession()) requestWakeLock();
  else releaseWakeLock();
}
function setUnit(u) {
  SETTINGS.unit = u;
  document.querySelectorAll('.seg-opt').forEach(el => el.classList.toggle('active', el.dataset.unit === u));
  saveSettings();
  render();
}
function resetSettings() {
  if (!confirm('Reset all settings to defaults? Your workout history will not be affected.')) return;
  Object.assign(SETTINGS, structuredClone(DEFAULT_SETTINGS));
  saveSettings();
  openSettings();
  render();
}

function openNotes() {
  document.getElementById('notes-textarea').value = STATE.sessionNotes;
  showCoreField('notes-core-field', 'notes-core', 'notes-textarea', STATE.sessionCore);
  openModal('notes-modal');
  setTimeout(() => document.getElementById('notes-textarea').focus(), 50);
}
function keepNotesDraft() {
  STATE.sessionNotes = document.getElementById('notes-textarea').value;
  STATE.sessionCore = coreFieldValue('notes-core');
  saveLiveSession();
}
function saveNotes() {
  keepNotesDraft();
  closeModal('notes-modal');
}
