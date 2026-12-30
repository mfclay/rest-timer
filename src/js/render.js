// ============== RENDERING ==============
function render() {
  renderState();
  renderConfig();
  renderHeader();
  renderSessionRail();
}

function renderHeader() {
  const elapsedEl = document.getElementById('elapsed');
  const setEl = document.getElementById('set-counter');
  const endBtn = document.getElementById('end-btn');
  const footer = document.getElementById('footer');
  if (!inSession()) {
    elapsedEl.style.display = 'none';
    setEl.style.display = 'none';
    endBtn.style.display = 'none';
    footer.style.visibility = 'hidden'; // keeps its space, so the timer doesn't move
  } else {
    elapsedEl.style.display = 'inline';
    setEl.style.display = 'inline';
    endBtn.style.display = 'flex';
    footer.style.visibility = 'visible';
    setEl.textContent = `Set ${STATE.currentSetNumber}`;
  }

  // Pause button reflects state
  const pauseBtn = document.getElementById('pause-btn');
  const pauseLabel = document.getElementById('pause-label');
  if (STATE.paused) {
    pauseBtn.classList.add('active');
    pauseLabel.textContent = 'Resume';
  } else {
    pauseBtn.classList.remove('active');
    pauseLabel.textContent = 'Pause';
  }
}

function renderState() {
  const label = document.getElementById('state-label');
  const timer = document.getElementById('timer');
  const meta = document.getElementById('timer-meta');
  const btn = document.getElementById('primary-btn');

  const stage = document.querySelector('.stage');
  stage.classList.toggle('interactive', inSession());

  if (STATE.mode === MODE.READY) {
    label.textContent = 'READY';
    label.className = 'state-label ready';
    timer.textContent = '00:00';
    timer.className = 'timer';
    meta.textContent = '';
    btn.innerHTML = 'Begin session <span class="kbd">SPACE</span>';
    btn.className = 'primary-btn';
  } else if (STATE.mode === MODE.LIFTING) {
    label.innerHTML = 'LIFTING' + (STATE.paused ? '<span class="paused-badge">PAUSED</span>' : '');
    label.className = 'state-label lifting';
    timer.className = STATE.paused ? 'timer paused' : 'timer';
    btn.innerHTML = 'Done — start rest <span class="kbd">SPACE</span>';
    btn.className = 'primary-btn';
    const desc = [STATE.currentExercise, STATE.currentWeight ? `${STATE.currentWeight} ${SETTINGS.unit}` : null, STATE.currentReps ? `${STATE.currentReps} reps` : null].filter(Boolean).join(' · ');
    meta.textContent = desc;
  } else if (STATE.mode === MODE.RESTING) {
    label.innerHTML = 'RESTING' + (STATE.paused ? '<span class="paused-badge">PAUSED</span>' : '');
    label.className = 'state-label resting';
    btn.innerHTML = 'Start next set <span class="kbd">SPACE</span>';
    btn.className = 'primary-btn green';
    const target = getRestTarget();
    const lastRest = getLastRestForExercise(STATE.currentExercise);
    meta.innerHTML = `Target: ${fmtTime(target)}${lastRest ? ` · Last rest: ${fmtTime(lastRest)}` : ''}`;
  }
}

function renderConfig() {
  document.getElementById('bottom-panel').classList.toggle('dimmed', false);

  // Sync tab bar and zone visibility for phone layout
  const tab = STATE.configTab || 'exercise';
  document.querySelectorAll('.config-tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });
  const zonesEl = document.querySelector('.config-zones');
  if (zonesEl) {
    zonesEl.classList.remove('tab-exercise', 'tab-weight', 'tab-reps');
    zonesEl.classList.add(`tab-${tab}`);
  }

  renderZone({
    el: document.getElementById('exercise-grid'),
    items: Object.keys(SETTINGS.targets),
    activeValue: STATE.currentExercise,
    pageKey: 'exercise',
    onSelect: (name) => `selectExercise(${jsString(name)})`,
    customAction: `openModal('custom-exercise-modal'); setTimeout(()=>document.getElementById('custom-exercise-input').focus(), 50);`,
    formatLabel: (name) => escapeHtml(name),
  });

  renderZone({
    el: document.getElementById('weight-grid'),
    items: (STATE.currentExercise && SETTINGS.quickWeights[STATE.currentExercise]) || [],
    activeValue: STATE.currentWeight,
    pageKey: 'weight',
    onSelect: (w) => `selectWeight(${w})`,
    customAction: `openCustomValue('weight')`,
    formatLabel: (w) => w,
    placeholder: '←\nSELECT EXERCISE',
  });

  renderZone({
    el: document.getElementById('reps-grid'),
    items: SETTINGS.quickReps,
    activeValue: STATE.currentReps,
    pageKey: 'reps',
    onSelect: (r) => `selectReps(${r})`,
    customAction: `openCustomValue('reps')`,
    formatLabel: (r) => r,
  });
}

// Paginated zone renderer: 2x3 grid, bottom-right always "+Custom",
// bottom-left becomes pager when items overflow, otherwise fills with items.
function renderZone({ el, items, activeValue, pageKey, onSelect, customAction, formatLabel, placeholder }) {
  if (items.length === 0 && placeholder) {
    const [arrow, ...rest] = placeholder.split('\n');
    el.innerHTML = `<div class="zone-placeholder"><span class="placeholder-arrow">${arrow}</span><span>${rest.join('<br>')}</span></div>`;
    return;
  }
  const PER_PAGE_WITH_PAGER = 4;  // top 2 rows = 4 slots when paging
  const PER_PAGE_NO_PAGER = 5;    // top 2 rows + bottom-left = 5 slots when no paging needed
  const needsPaging = items.length > PER_PAGE_NO_PAGER;
  const pageSize = needsPaging ? PER_PAGE_WITH_PAGER : PER_PAGE_NO_PAGER;
  const totalPages = needsPaging ? Math.ceil(items.length / pageSize) : 1;

  // Clamp current page
  if (STATE.pages[pageKey] >= totalPages) STATE.pages[pageKey] = Math.max(0, totalPages - 1);
  const visiblePage = STATE.pages[pageKey];
  const start = visiblePage * pageSize;
  const visibleItems = items.slice(start, start + pageSize);

  let html = visibleItems.map(item =>
    `<button class="chunk ${activeValue === item ? 'active' : ''}" onclick="${onSelect(item)}">${formatLabel(item)}</button>`
  ).join('');

  // Fill remaining top slots with empty placeholders (when items < pageSize)
  for (let i = visibleItems.length; i < pageSize; i++) {
    html += `<div class="chunk empty"></div>`;
  }

  // Bottom-left: pager (when needed) or empty filler (when not)
  if (needsPaging) {
    html += `
      <div class="chunk-pager">
        <button onclick="changePage('${pageKey}', -1)" ${visiblePage === 0 ? 'disabled' : ''} aria-label="Previous">⌃</button>
        <div class="divider"></div>
        <button onclick="changePage('${pageKey}', 1)" ${visiblePage >= totalPages - 1 ? 'disabled' : ''} aria-label="Next"><span class="pager-flip">⌃</span></button>
      </div>
    `;
  }
  // (No filler needed when not paging — the 5th item already fills bottom-left)

  // Bottom-right: always "+ Custom"
  html += `<button class="chunk custom" onclick="${customAction}">+ Custom</button>`;

  el.innerHTML = html;
}

function changePage(key, delta) {
  STATE.pages[key] = Math.max(0, STATE.pages[key] + delta);
  render();
}

function setConfigTab(tab) {
  STATE.configTab = tab;
  render();
}

function renderSessionRail() {
  const wrap = document.getElementById('session-rail');
  if (STATE.setsThisSession.length === 0) {
    wrap.innerHTML = '';
    return;
  }
  // Last 5 sets, oldest at top, newest at bottom (closest to timer's vertical middle)
  const recent = STATE.setsThisSession.slice(-5);
  const lastIdx = recent.length - 1;
  wrap.innerHTML = recent.map((s, i) => {
    const isLast = i === lastIdx;
    // Older cards fade upward; newest is fully opaque
    const distanceFromNewest = lastIdx - i;
    const opacity = Math.max(0.35, 1 - distanceFromNewest * 0.18);
    const realIdx = STATE.setsThisSession.length - recent.length + i;
    return `<div class="session-rail-item ${isLast ? 'recent' : ''}" style="opacity:${opacity.toFixed(2)}" onclick="editSetByIndex(${realIdx})" title="Click to edit">
      <div class="rail-line">
        <span class="num">SET ${s.setNum}</span>
        <span class="rail-main">${escapeHtml(s.exercise || '—')}</span>
        <span class="rail-load">${escapeHtml(`${s.weight ?? '—'} × ${s.reps ?? '—'}`)}</span>
      </div>
      ${s.restAfter ? `<div class="rail-rest">rest ${fmtTime(s.restAfter)}</div>` : ''}
    </div>`;
  }).join('');
}

function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]); }
// Any text as a string inside an inline handler: onclick="pick(${jsString(name)})"
function jsString(s) { return escapeHtml(JSON.stringify(String(s))); }

// Sensible starter weights for new exercises — user can customize as they go
function defaultQuickWeights() {
  return [...(DEFAULT_QUICK_WEIGHTS[SETTINGS.unit] ?? DEFAULT_QUICK_WEIGHTS.lb)];
}
