// ============== CONFIG SELECTORS ==============
// Phones show one zone at a time, in tabs. Keep the width in step with styles.css.
function isPhoneLayout() { return window.matchMedia('(max-width: 599px)').matches; }

function selectExercise(name) {
  STATE.currentExercise = name;
  STATE.pages.weight = 0;
  const lastSet = [...STATE.setsThisSession].reverse().find(s => s.exercise === name);
  if (lastSet) {
    STATE.currentWeight = lastSet.weight;
    STATE.currentReps = lastSet.reps;
  } else {
    STATE.currentWeight = SETTINGS.quickWeights[name]?.[0] ?? null;
  }
  if (isPhoneLayout()) STATE.configTab = 'weight';
  saveLiveSession();
  render();
}
function selectWeight(w) {
  STATE.currentWeight = w;
  if (isPhoneLayout()) STATE.configTab = 'reps';
  saveLiveSession();
  render();
}
function selectReps(r) { STATE.currentReps = r; saveLiveSession(); render(); }

let customValueType = null;
function openCustomValue(type) {
  customValueType = type;
  document.getElementById('custom-value-title').textContent = type === 'weight' ? `Custom weight (${SETTINGS.unit})` : 'Custom reps';
  document.getElementById('custom-value-input').value = '';
  const options = type === 'weight'
    ? (STATE.currentExercise && SETTINGS.quickWeights[STATE.currentExercise]) || []
    : SETTINGS.quickReps;
  const select = document.getElementById('custom-value-select');
  select.innerHTML = options.map(v => `<option value="${v}">${v}</option>`).join('');
  openModal('custom-value-modal');
}
function setCustomValue() {
  const inputEl = document.getElementById('custom-value-input');
  const selectEl = document.getElementById('custom-value-select');
  const raw = inputEl.value.trim() !== '' ? inputEl.value : selectEl.value;
  const v = parseFloat(raw);
  if (isNaN(v)) return;
  if (customValueType === 'weight') {
    STATE.currentWeight = v;
    if (STATE.currentExercise && SETTINGS.quickWeights[STATE.currentExercise]) {
      if (!SETTINGS.quickWeights[STATE.currentExercise].includes(v)) {
        SETTINGS.quickWeights[STATE.currentExercise].push(v);
        SETTINGS.quickWeights[STATE.currentExercise].sort((a,b)=>a-b);
        saveSettings();
      }
    }
  } else {
    const r = Math.round(v);
    STATE.currentReps = r;
    if (!SETTINGS.quickReps.includes(r)) {
      SETTINGS.quickReps.push(r);
      SETTINGS.quickReps.sort((a, b) => a - b);
      saveSettings();
    }
  }
  closeModal('custom-value-modal');
  saveLiveSession();
  render();
}

function setCustomExercise() {
  const name = document.getElementById('custom-exercise-input').value.trim();
  if (!name) return;
  if (!SETTINGS.targets[name]) {
    SETTINGS.targets[name] = DEFAULT_REST_SECONDS;
    SETTINGS.quickWeights[name] = defaultQuickWeights();
    saveSettings();
  }
  STATE.currentExercise = name;
  closeModal('custom-exercise-modal');
  saveLiveSession();
  render();
}
