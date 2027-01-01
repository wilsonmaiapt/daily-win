const STORAGE_KEY = 'wm_dailywin_v3';
const LEGACY_KEYS = ['wm_dailywin_v2', 'wm_dailywin_v1'];
const WIN_THRESHOLD = 70;
const WEEKDAYS = ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB', 'DOM'];

const DEFAULT_TEMPLATE = [
  { time: '06:30', title: 'água', qty: '500 ml', metric: '' },
  { time: '06:35', title: 'creatina', qty: '5 g', metric: '' },
  { time: '07:00', title: 'pequeno-almoço', qty: '1', metric: '' },
  { time: '07:30', title: 'suplementação', qty: '1', metric: '' },
  { time: '08:00', title: 'abdominais', qty: '50', metric: 'abs' },
  { time: '08:10', title: 'flexões', qty: '50', metric: 'pushups' },
  { time: '09:00', title: 'PT', qty: '1', metric: '' },
  { time: '10:30', title: 'lanche', qty: '1', metric: '' },
  { time: '13:00', title: 'almoço', qty: '1', metric: '' },
  { time: '17:00', title: 'lanche', qty: '1', metric: '' },
  { time: '20:30', title: 'jantar', qty: '1', metric: '' },
];

function toISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function fromISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function addDays(iso, delta) {
  const dt = fromISO(iso);
  dt.setDate(dt.getDate() + delta);
  return toISO(dt);
}

function getMonday(iso) {
  const dt = fromISO(iso);
  const offset = (dt.getDay() + 6) % 7;
  dt.setDate(dt.getDate() - offset);
  return toISO(dt);
}

const TODAY_ISO = toISO(new Date());
let storageOk = true;
let uidCounter = 0;

function nextId(prefix) {
  uidCounter += 1;
  return `${prefix}-${Date.now()}-${uidCounter}`;
}

function sanitizeState(raw) {
  const base = {
    template: DEFAULT_TEMPLATE.map((t) => ({ ...t })),
    history: {},
    runs: [],
    bestStreak: 0,
  };
  if (!raw || typeof raw !== 'object') return base;

  if (Array.isArray(raw.template) && raw.template.length) {
    base.template = raw.template.map((t) => ({
      time: String(t.time || ''),
      title: String(t.title || ''),
      qty: String(t.qty || ''),
      metric: t.metric === 'abs' || t.metric === 'pushups' ? t.metric : '',
    }));
  }

  if (raw.history && typeof raw.history === 'object') {
    Object.entries(raw.history).forEach(([iso, items]) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !Array.isArray(items)) return;
      base.history[iso] = items.map((item, idx) => ({
        id: String(item.id || `${iso}-${idx}`),
        time: String(item.time || ''),
        title: String(item.title || ''),
        qty: String(item.qty || ''),
        metric: item.metric === 'abs' || item.metric === 'pushups' ? item.metric : '',
        done: Boolean(item.done),
      }));
    });
  }

  if (Array.isArray(raw.runs)) {
    base.runs = raw.runs.filter((r) => r && typeof r === 'object').map((r, idx) => ({
      id: String(r.id || `run-${idx}`),
      date: String(r.date || TODAY_ISO),
      km: Number(r.km) || 0,
      duration: String(r.duration || ''),
      sec: Number(r.sec) || 0,
      note: String(r.note || ''),
    }));
  }

  base.bestStreak = Math.max(0, Number(raw.bestStreak) || 0);
  return base;
}

function loadState() {
  try {
    const rawText = localStorage.getItem(STORAGE_KEY);
    if (rawText) {
      return sanitizeState(JSON.parse(rawText));
    }
    for (const key of LEGACY_KEYS) {
      const oldText = localStorage.getItem(key);
      if (oldText) {
        const old = JSON.parse(oldText);
        if (old && old.history) return sanitizeState(old);
      }
    }
  } catch (err) {
    console.error('Erro ao ler localStorage:', err);
  }
  return sanitizeState(null);
}

let state = loadState();
let selectedISO = TODAY_ISO;
let viewMonth = fromISO(TODAY_ISO).getMonth();
let viewYear = fromISO(TODAY_ISO).getFullYear();
let dragIndex = null;

function showSaveFeedback(ok) {
  const label = document.getElementById('dayLabel');
  if (!label) return;
  label.dataset.base = selectedISO;
  label.textContent = ok ? `${selectedISO} · guardado` : `${selectedISO} · ERRO ao guardar`;
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    storageOk = true;
    showSaveFeedback(true);
  } catch (err) {
    console.error('Erro ao gravar localStorage:', err);
    storageOk = false;
    showSaveFeedback(false);
    alert('Não foi possível gravar localmente (verifica espaço/modo privado do Safari). Usa Exportar JSON.');
  }
}

function ensureDay(iso) {
  if (!Array.isArray(state.history[iso])) {
    state.history[iso] = state.template.map((t) => ({
      id: nextId(iso),
      time: t.time,
      title: t.title,
      qty: t.qty || '',
      metric: t.metric || '',
      done: false,
    }));
  }
  return state.history[iso];
}

function parseNumber(val) {
  const match = String(val || '').replace(',', '.').match(/[\d.]+/);
  return match ? Number(match[0]) : 0;
}

function dayStats(iso) {
  const items = state.history[iso];
  if (!Array.isArray(items)) {
    return { total: 0, done: 0, losses: 0, pct: 0, abs: 0, pushups: 0, exists: false };
  }
  const total = items.length;
  const done = items.filter((i) => i.done).length;
  let abs = 0;
  let pushups = 0;
  items.forEach((i) => {
    const n = parseNumber(i.qty);
    if (i.metric === 'abs') abs += n;
    if (i.metric === 'pushups') pushups += n;
  });
  const pct = total ? Math.round((done / total) * 100) : 0;
  return { total, done, losses: total - done, pct, abs, pushups, exists: true };
}

function isWin(iso) {
  const st = dayStats(iso);
  return st.exists && st.total > 0 && st.pct >= WIN_THRESHOLD;
}

// --- Streak (sem mutar estado durante render) ---
function computeStreak() {
  let current = 0;
  let cursor = isWin(TODAY_ISO) ? TODAY_ISO : addDays(TODAY_ISO, -1);
  let guard = 0;
  while (isWin(cursor) && guard < 3650) {
    current++;
    cursor = addDays(cursor, -1);
    guard++;
  }
  const best = Math.max(state.bestStreak || 0, current);
  return { current, best };
}

function syncBestStreak() {
  const { current } = computeStreak();
  if (current > (state.bestStreak || 0)) {
    state.bestStreak = current;
    saveState();
  }
}

function renderStreak() {
  const { current, best } = computeStreak();
  document.getElementById('streakCount').textContent = `${current}d`;
  document.getElementById('bestStreak').textContent = `${best}d`;
  const badge = document.getElementById('streakBadge');
  badge.textContent = current >= 30 ? 'Elite' : current >= 7 ? 'Fogo' : current >= 1 ? 'Ativo' : 'Base';
  document.getElementById('mascotBox').innerHTML = current >= 7
    ? `<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M12 2C12 2 18 7.2 18 13a6 6 0 1 1-12 0c0-2.5 1.1-4.8 2.6-6.5.2 2.2 1.4 3.5 1.4 3.5S11 6.2 12 2Z" fill="#EA580C"/></svg>`
    : `<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="7" stroke="#D97706" stroke-width="2"/></svg>`;
}

// --- Tabs ---
document.querySelectorAll('.tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach((c) => c.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    if (btn.dataset.tab === 'runs') renderRuns();
    if (btn.dataset.tab === 'calendar') { renderMonth(); renderYearHeatmap(); }
    if (btn.dataset.tab === 'kpis') renderKPIs();
  });
});

// --- Semana ---
function renderWeekStrip() {
  const monday = getMonday(selectedISO);
  const el = document.getElementById('weekStrip');
  el.innerHTML = Array.from({ length: 7 }, (_, i) => {
    const iso = addDays(monday, i);
    const dt = fromISO(iso);
    const st = dayStats(iso);
    return `
      <button class="day-btn${iso === selectedISO ? ' active' : ''}${isWin(iso) ? ' win' : ''}" data-iso="${iso}" type="button">
        <span class="day-name">${WEEKDAYS[i]}</span>
        <span class="day-num mono">${dt.getDate()}</span>
        <span class="day-mini">${st.exists ? `${st.done}/${st.total}` : '—'}</span>
      </button>
    `;
  }).join('');
  el.querySelectorAll('.day-btn').forEach((b) => b.addEventListener('click', () => {
    selectedISO = b.dataset.iso;
    ensureDay(selectedISO);
    renderAll();
  }));
}

document.getElementById('prevWeekBtn').addEventListener('click', () => { selectedISO = addDays(selectedISO, -7); renderAll(); });
document.getElementById('nextWeekBtn').addEventListener('click', () => { selectedISO = addDays(selectedISO, 7); renderAll(); });

// --- Foco & Checklist ---
function renderChecklist() {
  const items = ensureDay(selectedISO);
  const next = items.find((i) => !i.done);
  const st = dayStats(selectedISO);

  document.getElementById('dayLabel').textContent = storageOk ? `${selectedISO} · ok` : `${selectedISO} · erro`;
  document.getElementById('dayScore').textContent = `${st.done}/${st.total} (${st.pct}%)`;
  document.getElementById('dayProgressFill').style.width = `${st.pct}%`;

  const focusBtn = document.getElementById('focusDoneBtn');
  if (!next) {
    document.getElementById('focusTitle').textContent = 'Fechado';
    document.getElementById('focusMeta').textContent = 'WIN';
    focusBtn.style.display = 'none';
  } else {
    document.getElementById('focusTitle').textContent = next.title;
    document.getElementById('focusMeta').textContent = `${next.time || ''} ${next.qty ? '· ' + next.qty : ''}`;
    focusBtn.style.display = 'inline-block';
    focusBtn.onclick = () => {
      next.done = true;
      syncBestStreak();
      saveState();
      renderAll();
    };
  }

  const list = document.getElementById('checklist');
  list.innerHTML = '';

  items.forEach((item, index) => {
    const li = document.createElement('li');
    li.className = `check-item${item.done ? ' done' : ''}${next && item.id === next.id ? ' is-next' : ''}`;
    li.draggable = true;

    const metricLabel = item.metric === 'abs' ? 'ABS' : item.metric === 'pushups' ? 'FLEX' : '';
    li.innerHTML = `
      <span class="drag-handle" title="Arrastar">⋮⋮</span>
      <div class="check-main">
        <input type="checkbox" ${item.done ? 'checked' : ''} />
        <span class="item-title"></span>
        <input class="inline-edit edit-time" type="time" value="${item.time || ''}" />
        <input class="inline-edit edit-qty" type="text" value="${item.qty || ''}" placeholder="qtd" />
        ${metricLabel ? `<span class="metric-tag">${metricLabel}</span>` : ''}
      </div>
      <button class="icon-btn del" type="button">×</button>
    `;
    li.querySelector('.item-title').textContent = item.title;

    li.querySelector('input[type="checkbox"]').addEventListener('change', () => {
      item.done = !item.done;
      syncBestStreak();
      saveState();
      renderAll();
    });

    const timeInput = li.querySelector('.edit-time');
    const commitTime = () => {
      if (item.time !== timeInput.value) {
        item.time = timeInput.value;
        saveState();
        renderChecklist();
      }
    };
    timeInput.addEventListener('change', commitTime);
    timeInput.addEventListener('blur', commitTime);

    const qtyInput = li.querySelector('.edit-qty');
    const commitQty = () => {
      const val = qtyInput.value.trim();
      if (item.qty !== val) {
        item.qty = val;
        saveState();
      }
    };
    qtyInput.addEventListener('change', commitQty);
    qtyInput.addEventListener('blur', commitQty);

    li.querySelector('.del').addEventListener('click', () => {
      state.history[selectedISO] = items.filter((t) => t.id !== item.id);
      saveState();
      renderAll();
    });

    li.addEventListener('dragstart', () => { dragIndex = index; li.classList.add('dragging'); });
    li.addEventListener('dragend', () => {
      dragIndex = null;
      li.classList.remove('dragging');
      document.querySelectorAll('.check-item').forEach((el) => el.classList.remove('drag-over'));
    });
    li.addEventListener('dragover', (e) => { e.preventDefault(); if (dragIndex !== index) li.classList.add('drag-over'); });
    li.addEventListener('dragleave', () => li.classList.remove('drag-over'));
    li.addEventListener('drop', (e) => {
      e.preventDefault();
      li.classList.remove('drag-over');
      if (dragIndex === null || dragIndex === index) return;
      const [moved] = items.splice(dragIndex, 1);
      items.splice(index, 0, moved);
      dragIndex = null;
      saveState();
      renderAll();
    });

    list.appendChild(li);
  });
}

document.getElementById('addTaskForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const title = document.getElementById('taskTitle').value.trim();
  if (!title) return;
  ensureDay(selectedISO).push({
    id: nextId(selectedISO),
    time: document.getElementById('taskTime').value,
    title,
    qty: document.getElementById('taskQty').value.trim(),
    metric: document.getElementById('taskMetric').value,
    done: false,
  });
  document.getElementById('taskTitle').value = '';
  document.getElementById('taskQty').value = '';
  saveState();
  renderAll();
});

document.getElementById('saveTemplateBtn').addEventListener('click', () => {
  state.template = ensureDay(selectedISO).map(({ time, title, qty, metric }) => ({ time, title, qty, metric }));
  saveState();
  alert('Rotina-base atualizada.');
});

document.getElementById('resetDayBtn').addEventListener('click', () => {
  ensureDay(selectedISO).forEach((t) => (t.done = false));
  saveState();
  renderAll();
});

// --- Corridas ---
document.getElementById('runDate').value = TODAY_ISO;

function parseDurationSec(str) {
  const parts = String(str || '').trim().split(':').map(Number);
  if (!parts.length || parts.some(Number.isNaN)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function formatPace(sec, km) {
  if (!sec || !km) return '—';
  const paceSec = Math.round(sec / km);
  const m = Math.floor(paceSec / 60);
  const s = String(paceSec % 60).padStart(2, '0');
  return `${m}:${s}/km`;
}

document.getElementById('runForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const km = Number(String(document.getElementById('runKm').value).replace(',', '.'));
  const duration = document.getElementById('runDuration').value.trim();
  const sec = parseDurationSec(duration);
  if (!km || !sec) return;
  state.runs.unshift({
    id: nextId('run'),
    date: document.getElementById('runDate').value || TODAY_ISO,
    km,
    duration,
    sec,
    note: document.getElementById('runNote').value.trim(),
  });
  document.getElementById('runKm').value = '';
  document.getElementById('runDuration').value = '';
  document.getElementById('runNote').value = '';
  saveState();
  renderRuns();
});

function renderRuns() {
  const runs = state.runs || [];
  const totalKm = runs.reduce((acc, r) => acc + (Number(r.km) || 0), 0);
  const totalSec = runs.reduce((acc, r) => acc + (Number(r.sec) || 0), 0);

  document.getElementById('runsTotalKm').textContent = totalKm.toFixed(1);
  document.getElementById('runsCount').textContent = runs.length;
  document.getElementById('runsAvgPace').textContent = formatPace(totalSec, totalKm);

  const feed = document.getElementById('runsFeed');
  if (!runs.length) {
    feed.innerHTML = `<p class="muted small">Sem corridas registadas.</p>`;
    return;
  }
  feed.innerHTML = runs.map((r) => `
    <div class="run-item">
      <div>
        <div class="run-stats mono">
          <span class="accent">${r.date}</span>
          <strong>${Number(r.km).toFixed(2)} km</strong>
          <span>${r.duration}</span>
          <span class="muted">${formatPace(r.sec, r.km)}</span>
        </div>
        ${r.note ? `<div class="run-note">${r.note}</div>` : ''}
      </div>
      <button class="icon-btn del" data-id="${r.id}" type="button">×</button>
    </div>
  `).join('');

  feed.querySelectorAll('.del').forEach((btn) => btn.addEventListener('click', () => {
    state.runs = state.runs.filter((r) => r.id !== btn.dataset.id);
    saveState();
    renderRuns();
  }));
}

document.getElementById('copyRunsReportBtn').addEventListener('click', () => {
  const txt = (state.runs || []).map((r) => `${r.date} | ${Number(r.km).toFixed(2)} km | ${r.duration} | ${formatPace(r.sec, r.km)}${r.note ? ' | ' + r.note : ''}`).join('\n');
  navigator.clipboard?.writeText(txt || 'Sem corridas.');
  alert('Report de corridas copiado.');
});

// --- Calendário Mês & Ano ---
function renderMonth() {
  const first = new Date(viewYear, viewMonth, 1);
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const offset = (first.getDay() + 6) % 7;
  document.getElementById('monthTitle').textContent = first.toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' });

  let html = '<div class="cal-cell empty"></div>'.repeat(offset);
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = toISO(new Date(viewYear, viewMonth, d));
    const st = dayStats(iso);
    html += `
      <button type="button" class="cal-cell${iso === TODAY_ISO ? ' today' : ''}${isWin(iso) ? ' win' : ''}" data-iso="${iso}">
        <span class="mono small">${d}</span>
        <span class="cal-pct">${st.exists ? st.pct + '%' : ''}</span>
      </button>
    `;
  }
  const grid = document.getElementById('monthGrid');
  grid.innerHTML = html;
  grid.querySelectorAll('[data-iso]').forEach((el) => el.addEventListener('click', () => {
    selectedISO = el.dataset.iso;
    ensureDay(selectedISO);
    document.querySelector('.tab[data-tab="today"]').click();
    renderAll();
  }));
}

document.getElementById('prevMonthBtn').addEventListener('click', () => { if (--viewMonth < 0) { viewMonth = 11; viewYear--; } renderMonth(); });
document.getElementById('nextMonthBtn').addEventListener('click', () => { if (++viewMonth > 11) { viewMonth = 0; viewYear++; } renderMonth(); });
document.getElementById('todayJumpBtn').addEventListener('click', () => { const n = fromISO(TODAY_ISO); viewMonth = n.getMonth(); viewYear = n.getFullYear(); renderMonth(); });

function renderYearHeatmap() {
  document.getElementById('yearTitle').textContent = `Ano ${viewYear}`;
  const start = new Date(viewYear, 0, 1);
  const end = new Date(viewYear, 11, 31);
  const pad = (start.getDay() + 6) % 7;

  let html = '<div class="hm-cell" style="opacity:0;pointer-events:none"></div>'.repeat(pad);
  for (let dt = new Date(start); dt <= end; dt.setDate(dt.getDate() + 1)) {
    const iso = toISO(dt);
    const st = dayStats(iso);
    const lvl = !st.exists ? '' : st.pct >= WIN_THRESHOLD ? ' l3' : st.pct >= 40 ? ' l2' : st.pct > 0 ? ' l1' : '';
    html += `<div class="hm-cell${lvl}" data-iso="${iso}" title="${iso}: ${st.exists ? st.pct + '%' : '—'}"></div>`;
  }
  const el = document.getElementById('yearHeatmap');
  el.innerHTML = html;
  el.querySelectorAll('[data-iso]').forEach((elCell) => elCell.addEventListener('click', () => {
    selectedISO = elCell.dataset.iso;
    ensureDay(selectedISO);
    document.querySelector('.tab[data-tab="today"]').click();
    renderAll();
  }));
}

// --- KPIs & Report Final ---
function renderKPIs() {
  const monday = getMonday(selectedISO);
  let wWins = 0, wLosses = 0, wAbs = 0, wPush = 0;

  document.getElementById('weeklyChart').innerHTML = Array.from({ length: 7 }, (_, i) => {
    const iso = addDays(monday, i);
    const st = dayStats(iso);
    if (st.exists) {
      wWins += st.done; wLosses += st.losses; wAbs += st.abs; wPush += st.pushups;
    }
    return `
      <div class="bar-col">
        <span class="bar-pct">${st.pct}%</span>
        <div class="bar-track"><div class="bar-fill${isWin(iso) ? ' win' : ''}" style="height:${st.pct}%"></div></div>
        <span class="bar-label mono">${WEEKDAYS[i]}</span>
      </div>
    `;
  }).join('');

  const curMonthPrefix = selectedISO.slice(0, 7);
  const curYearPrefix = selectedISO.slice(0, 4);
  let mAbs = 0, mPush = 0, yAbs = 0, yPush = 0;

  Object.keys(state.history).forEach((iso) => {
    const st = dayStats(iso);
    if (iso.startsWith(curYearPrefix)) { yAbs += st.abs; yPush += st.pushups; }
    if (iso.startsWith(curMonthPrefix)) { mAbs += st.abs; mPush += st.pushups; }
  });

  document.getElementById('kpiWL').textContent = `${wWins} / ${wLosses}`;
  document.getElementById('kpiAbsWeek').textContent = wAbs;
  document.getElementById('kpiPushWeek').textContent = wPush;
  document.getElementById('kpiMonthTotals').textContent = `${mAbs} / ${mPush}`;
  document.getElementById('kpiYearTotals').textContent = `${yAbs} / ${yPush}`;

  const { current, best } = computeStreak();
  const totalKm = (state.runs || []).reduce((a, r) => a + (Number(r.km) || 0), 0).toFixed(2);
  document.getElementById('reportOutput').value = [
    `DAILYWIN REPORT (${selectedISO})`,
    `Streak: ${current}d (Recorde: ${best}d)`,
    `Semana: ${wWins} Wins / ${wLosses} Losses`,
    `Abdominais: Sem ${wAbs} | Mês ${mAbs} | Ano ${yAbs}`,
    `Flexões: Sem ${wPush} | Mês ${mPush} | Ano ${yPush}`,
    `Corridas: ${(state.runs || []).length} sessões | ${totalKm} km`,
  ].join('\n');
}

document.getElementById('copyFullReportBtn').addEventListener('click', () => {
  navigator.clipboard?.writeText(document.getElementById('reportOutput').value);
  alert('Report copiado.');
});

// --- Backup JSON ---
document.getElementById('exportBtn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `dailywin-v3-${TODAY_ISO}.json`;
  a.click();
  URL.revokeObjectURL(url);
});
document.getElementById('importBtn').addEventListener('click', () => document.getElementById('importFile').click());
document.getElementById('importFile').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const imp = JSON.parse(reader.result);
      if (!imp || !imp.history) throw new Error('Formato inválido');
      state = sanitizeState(imp);
      saveState();
      renderAll();
      renderKPIs();
      renderRuns();
      alert('Backup importado e guardado.');
    } catch {
      alert('JSON inválido.');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
});

function renderAll() {
  renderStreak();
  renderWeekStrip();
  renderChecklist();
}

ensureDay(selectedISO);
saveState();
renderAll();
