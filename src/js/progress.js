// ============== PROGRESS ==============
// The numbers behind History: what each session did for each exercise, the weekly grid and
// the chart. Nothing here is saved. It's worked out from the sessions each time.
const LINE_BREAK_DAYS = 28;  // the chart's line breaks over a longer gap than this
const GRID_WEEKS_MAX = 53;
const DAY_MS = 24 * 60 * 60 * 1000;

// Estimated one-rep max (Epley), so 90 × 12 counts as better than 90 × 10
function oneRepMax(weight, reps) { return reps <= 1 ? weight * reps : weight * (1 + reps / 30); }
function dayKey(ts) { return new Date(ts).toDateString(); }
function weekStart(ts) { // midnight on Sunday, like the calendar's rows
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay()).getTime();
}
function weeksBefore(ts, n) {
  const d = new Date(weekStart(ts));
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7 * n).getTime();
}

// Adds `lifts` to each entry: exercise name -> { sets, best, score, total, trend, isBest }.
// trend compares the best set with the last time: 1 better, 0 the same, -1 lower, null the first time.
// Returns the exercises too, the most often trained first.
function measureLifts(entries) {
  const exercises = new Map();
  const oldestFirst = [...entries].sort((a, b) => a.session.startTime - b.session.startTime);
  oldestFirst.forEach(entry => {
    entry.lifts = new Map();
    entry.session.sets.forEach(set => {
      const name = String(set.exercise || '—');
      if (!entry.lifts.has(name)) entry.lifts.set(name, { sets: [] });
      entry.lifts.get(name).sets.push({ weight: Number(set.weight) || 0, reps: Number(set.reps) || 0 });
    });
    entry.lifts.forEach((lift, name) => {
      if (!exercises.has(name)) exercises.set(name, { name, days: new Set(), bodyweight: true });
      const exercise = exercises.get(name);
      exercise.days.add(dayKey(entry.session.startTime));
      if (lift.sets.some(s => s.weight > 0)) exercise.bodyweight = false;
    });
  });
  const last = new Map();
  const record = new Map();
  oldestFirst.forEach(entry => entry.lifts.forEach((lift, name) => {
    // An exercise never done with weight is measured by reps alone
    const { bodyweight } = exercises.get(name);
    const score = s => (bodyweight ? s.reps : oneRepMax(s.weight, s.reps));
    lift.best = lift.sets.reduce((a, b) => (score(b) > score(a) ? b : a));
    lift.score = score(lift.best);
    lift.total = lift.sets.reduce((sum, s) => sum + (bodyweight ? s.reps : s.weight * s.reps), 0);
    lift.trend = last.has(name) ? Math.sign(lift.score - last.get(name)) : null;
    lift.isBest = record.has(name) && lift.score > record.get(name);
    last.set(name, lift.score);
    record.set(name, Math.max(lift.score, record.get(name) ?? 0));
  }));
  return [...exercises.values()].sort((a, b) => b.days.size - a.days.size);
}
// Reps are violet everywhere in History, so they're never mistaken for the weight.
// The tag is tspan inside the chart.
function repsHtml(reps, tag = 'span') { return `<${tag} class="reps"><${tag} class="times">×</${tag}>${escapeHtml(reps ?? '—')}</${tag}>`; }
function setHtml(set, bodyweight, tag = 'span') {
  return bodyweight
    ? `<${tag} class="set"><${tag} class="reps">${escapeHtml(set.reps ?? '—')}</${tag}> ${set.reps === 1 ? 'rep' : 'reps'}</${tag}>`
    : `<${tag} class="set">${escapeHtml(set.weight ?? '—')} ${repsHtml(set.reps, tag)}</${tag}>`;
}
// One exercise's list: sets in a row at the same weight share a tile, so the weight is written once.
// Without weight, each set has its own tile.
function setTilesHtml(sets, bodyweight) {
  if (bodyweight) return sets.map(s => `<span class="set-tile"><span class="reps">${s.reps}</span> <span class="unit">${s.reps === 1 ? 'rep' : 'reps'}</span></span>`).join(' ');
  const groups = [];
  sets.forEach(s => {
    if (groups.at(-1)?.weight === s.weight) groups.at(-1).reps.push(s.reps);
    else groups.push({ weight: s.weight, reps: [s.reps] });
  });
  return groups.map(({ weight, reps }) => `
    <span class="set-tile weighted">
      <span class="load">${weight} <span class="unit">${SETTINGS.unit}</span></span>
      <span class="tile-reps">${reps.map(r => repsHtml(r)).join(' ')}</span>
    </span>
  `).join('');
}

// ---- Weekly grid ----
// rows: [{ name, action, value, count(entry), unit }]. A row with an action is a button.
function weekGridHtml(entries, rows, from) {
  const now = Date.now();
  const starts = [];
  for (let t = weekStart(from); t <= now; t = weeksBefore(t, -1)) starts.push(t);
  const weeks = starts.slice(-GRID_WEEKS_MAX);
  const columns = `style="grid-template-columns:repeat(${weeks.length},minmax(0,1fr))"`;
  const month = t => new Date(t + 3 * DAY_MS).getMonth(); // the month most of the week is in
  const months = weeks.map((t, i) => {
    const starting = i === 0 || month(t) !== month(weeks[i - 1]);
    // No name where the next month's would run into it, or where it would run off the end
    const room = weeks.length < 9 || (i < weeks.length - 1 && !(i === 0 && month(weeks[1]) !== month(t)));
    return `<span>${starting && room ? new Date(t + 3 * DAY_MS).toLocaleDateString('default', { month: 'short' }) : ''}</span>`;
  }).join('');

  const rowsHtml = rows.map(row => {
    const counts = new Map();
    entries.forEach(e => {
      const week = weekStart(e.session.startTime);
      counts.set(week, (counts.get(week) || 0) + row.count(e));
    });
    const cells = weeks.map(t => {
      const n = counts.get(t) || 0;
      const level = n === 0 ? 0 : Math.min(4, Math.ceil(n / (row.unit === 'set' ? 4 : 1)));
      return `<i class="level-${level}" data-tip="${plural(n, row.unit)}" data-tip-sub="${escapeHtml(row.name)}, week of ${shortDate(t)}"></i>`;
    }).join('');
    const total = weeks.reduce((sum, t) => sum + (counts.get(t) || 0), 0);
    const inner = `<span class="week-name">${escapeHtml(row.name)}</span><span class="week-cells" ${columns}>${cells}</span>`;
    return row.action
      ? `<button class="week-row" data-history="${row.action}" data-value="${escapeHtml(row.value ?? '')}" aria-label="${escapeHtml(row.name)}, ${plural(total, row.unit)}. See progress">${inner}<span class="week-go">›</span></button>`
      : `<div class="week-row">${inner}</div>`;
  }).join('');
  return `<div class="week-grid"><div class="week-row week-months"><span></span><span class="week-cells" ${columns}>${months}</span></div>${rowsHtml}</div>`;
}

// ---- Chart ----
// points: [{ time, value, label, tip, detail }], oldest first. label is SVG, tip and detail are HTML.
function progressChartHtml(points, { width, from, title, zeroBased }) {
  const height = 200;
  const pad = { left: 44, right: 64, top: 24, bottom: 24 };
  const values = points.map(p => p.value);
  let low = zeroBased ? 0 : Math.min(...values);
  let high = Math.max(...values);
  const spread = (high - low) || high || 1;
  let step = 1;
  for (let i = 0; spread / step > 4; i++) step = [1, 2, 5][i % 3] * 10 ** Math.floor(i / 3);
  low = Math.floor(low / step) * step;
  high = Math.ceil(high / step) * step;
  if (high === low) high += step;

  const now = Date.now();
  const x = t => pad.left + ((t - from) / ((now - from) || 1)) * (width - pad.left - pad.right);
  const y = v => pad.top + ((high - v) / (high - low)) * (height - pad.top - pad.bottom);
  const n = v => v.toFixed(1);

  let grid = '';
  for (let v = low; v <= high; v += step) {
    grid += `<line class="chart-grid" x1="${pad.left}" x2="${width - pad.right}" y1="${n(y(v))}" y2="${n(y(v))}"/><text x="${pad.left - 8}" y="${n(y(v) + 4)}" text-anchor="end">${v.toLocaleString()}</text>`;
  }
  const first = new Date(from);
  const months = [];
  for (let d = new Date(first.getFullYear(), first.getMonth() + 1, 1); d <= now; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) months.push(d);
  const every = Math.ceil(months.length / Math.max(1, Math.floor((width - pad.left - pad.right) / 36)));
  const monthText = months.filter((d, i) => i % every === 0)
    .map(d => `<text x="${n(x(d.getTime()))}" y="${height - 6}">${d.toLocaleDateString('default', { month: 'short' })}</text>`).join('');

  const runs = [];
  points.forEach((p, i) => {
    if (i === 0 || p.time - points[i - 1].time > LINE_BREAK_DAYS * DAY_MS) runs.push([]);
    runs[runs.length - 1].push(p);
  });
  const at = p => `${n(x(p.time))},${n(y(p.value))}`;
  const lines = runs.filter(r => r.length > 1).map(r => `<polyline class="chart-line" points="${r.map(at).join(' ')}"/>`).join('');
  const dots = points.map(p => `<circle class="chart-dot" r="4" cx="${n(x(p.time))}" cy="${n(y(p.value))}"/>`).join('');

  // Name the last point, and the highest if it's far enough away to have room
  const latest = points[points.length - 1];
  const peak = points.reduce((a, b) => (b.value > a.value ? b : a));
  let labels = `<text class="chart-label" x="${n(x(latest.time) + 9)}" y="${n(y(latest.value) + 4)}">${latest.label}</text>`;
  if (x(latest.time) - x(peak.time) > 70) {
    labels += `<text class="chart-label" text-anchor="middle" x="${n(Math.max(pad.left + 24, x(peak.time)))}" y="${n(y(peak.value) - 10)}">${peak.label}</text>`;
  }
  const spots = escapeHtml(JSON.stringify(points.map(p => ({ ...p, x: x(p.time) }))));
  return `<svg class="progress-chart" viewBox="0 0 ${width} ${height}" height="${height}" role="img" aria-label="${escapeHtml(title)}. Every value is in the list below." data-spots="${spots}">
    ${grid}${monthText}${lines}<line class="chart-cross" y1="${pad.top}" y2="${height - pad.bottom}" visibility="hidden"/>${dots}${labels}</svg>`;
}

// ---- Tooltip, for the grid's cells and the chart ----
function showHistoryTip(titleHtml, subHtml, x, y, below) {
  const tip = document.getElementById('history-tip');
  tip.innerHTML = `<b>${titleHtml}</b>${subHtml}`;
  tip.hidden = false;
  const left = Math.max(8, Math.min(window.innerWidth - tip.offsetWidth - 8, x - tip.offsetWidth / 2));
  const above = y - tip.offsetHeight - 14;
  tip.style.left = `${left}px`;
  tip.style.top = `${below || above < 0 ? y + (below ? 4 : 18) : above}px`;
}
function hideHistoryTip() {
  document.getElementById('history-tip').hidden = true;
  document.querySelector('.chart-cross')?.setAttribute('visibility', 'hidden');
}
function nearestSpot(chart, clientX) {
  const box = chart.getBoundingClientRect();
  const x = (clientX - box.left) * (chart.viewBox.baseVal.width / box.width);
  return JSON.parse(chart.dataset.spots).reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
}
function trackHistoryTip(e) {
  const cell = e.target.closest('[data-tip]');
  const chart = e.target.closest('.progress-chart');
  if (cell) {
    showHistoryTip(escapeHtml(cell.dataset.tip), escapeHtml(cell.dataset.tipSub), e.clientX, e.clientY);
  } else if (chart) {
    const spot = nearestSpot(chart, e.clientX);
    const cross = chart.querySelector('.chart-cross');
    cross.setAttribute('x1', spot.x);
    cross.setAttribute('x2', spot.x);
    cross.setAttribute('visibility', 'visible');
    showHistoryTip(spot.tip, `${shortDate(spot.time)}: ${spot.detail}`, e.clientX, chart.getBoundingClientRect().bottom, true);
  } else {
    hideHistoryTip();
  }
}
