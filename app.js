const STORAGE_KEY = 'wm_dailywin_v2';
const WIN_THRESHOLD = 70;
const WEEKDAYS = ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB', 'DOM'];

const DEFAULT_TEMPLATE = [
  { time: '06:30', title: 'Acordar & hidratar (500 ml água)', category: 'Saúde' },
  { time: '06:45', title: 'Caminhada matinal (15–20 min)', category: 'Saúde' },
  { time: '07:15', title: 'Pequeno-almoço + suplementação', category: 'Nutrição' },
  { time: '08:00', title: 'Turno de trabalho / Negócio', category: 'Trabalho' },
  { time: '13:00', title: 'Almoço equilibrado', category: 'Nutrição' },
  { time: '13:30', title: 'Caminhada pós-almoço', category: 'Saúde' },
  { time: '18:00', title: 'Treino (Ginásio / Hyrox / Corrida / Futebol)', category: 'Treino' },
  { time: '22:30', title: 'Preparar sono & recuperação', category: 'Rotina' },
];

// --- Utilitários de Data (YYYY-MM-DD local) ---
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
  const offset = (dt.getDay() + 6) % 7; // Segunda = 0
  dt.setDate(dt.getDate() - offset);
  return toISO(dt);
}

const TODAY_ISO = toISO(new Date());

// --- Estado Persistente ---
function loadState() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (raw && raw.history) return raw;
  } catch {}
  return {
    template: DEFAULT_TEMPLATE.map((t) => ({ ...t })),
    history: {}, // { '2026-12-31': [{ id, time, title, category, done }] }
    bestStreak: 0,
  };
}

let state = loadState();
let selectedISO = TODAY_ISO;
let viewMonth = fromISO(TODAY_ISO).getMonth();
let viewYear = fromISO(TODAY_ISO).getFullYear();
let dragIndex = null;

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function ensureDay(iso) {
  if (!state.history[iso]) {
    state.history[iso] = state.template.map((t, i) => ({
      id: `${iso}-${i}-${Date.now()}`,
      time: t.time,
      title: t.title,
      category: t.category,
      done: false,
    }));
  }
  return state.history[iso];
}

function dayStats(iso) {
  const items = state.history[iso];
  if (!items) return { total: 0, done: 0, losses: 0, pct: 0, exists: false };
  const total = items.length;
  const done = items.filter((i) => i.done).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  return { total, done, losses: total - done, pct, exists: true };
}

function isWin(iso) {
  const st = dayStats(iso);
  return st.exists && st.total > 0 && st.pct >= WIN_THRESHOLD;
}

// --- Cálculo de Streak & Mascote Original ---
function computeStreak() {
  let current = 0;
  let cursor = TODAY_ISO;
  if (!isWin(cursor)) {
    cursor = addDays(cursor, -1);
  }
  while (isWin(cursor)) {
    current++;
    cursor = addDays(cursor, -1);
  }
  if (current > (state.bestStreak || 0)) {
    state.bestStreak = current;
    saveState();
  }
  return { current, best: state.bestStreak || 0 };
}

function getMascotSVG(streak) {
  if (streak >= 30) {
    return `<svg width="34" height="34" viewBox="0 0 24 24" fill="none"><path d="M12 2L14.8 7.5L21 8.5L16.5 13L17.6 19.2L12 16.3L6.4 19.2L7.5 13L3 8.5L9.2 7.5L12 2Z" fill="#10B981" stroke="#34D399" stroke-width="1.4"/></svg>`;
  }
  if (streak >= 7) {
    return `<svg width="34" height="34" viewBox="0 0 24 24" fill="none"><path d="M12 2C12 2 18 7.2 18 13a6 6 0 1 1-12 0c0-2.5 1.1-4.8 2.6-6.5.2 2.2 1.4 3.5 1.4 3.5S11 6.2 12 2Z" fill="#EA580C" stroke="#FBBF24" stroke-width="1.4"/></svg>`;
  }
  if (streak >= 1) {
    return `<svg width="34" height="34" viewBox="0 0 24 24" fill="none"><path d="M12 3C12 3 17 7.8 17 13a5 5 0 1 1-10 0c0-2.1 1-4.1 2.2-5.6.2 1.7 1.1 2.8 1.1 2.8S11.2 6.8 12 3Z" fill="#D97706"/></svg>`;
  }
  return `<svg width="34" height="34" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="7" stroke="#64748B" stroke-width="2" stroke-dasharray="3 3"/></svg>`;
}

function renderStreak() {
  const { current, best } = computeStreak();
  document.getElementById('streakCount').textContent = `${current} ${current === 1 ? 'dia' : 'dias'}`;
  document.getElementById('bestStreak').textContent = `${best} ${best === 1 ? 'dia' : 'dias'}`;
  document.getElementById('mascotBox').innerHTML = getMascotSVG(current);

  const badge = document.getElementById('streakBadge');
  const msg = document.getElementById('streakMsg');
  if (current >= 30) {
    badge.textContent = 'Consistência de Elite';
    msg.textContent = 'Um mês inteiro acima de 70%. Mantém o ritmo.';
  } else if (current >= 7) {
    badge.textContent = 'Em Fogo';
    msg.textContent = 'Mais de uma semana seguida de Wins.';
  } else if (current >= 1) {
    badge.textContent = 'Em Movimento';
    msg.textContent = 'Bom arranque! Fecha o dia de hoje para somar mais um.';
  } else {
    badge.textContent = 'Arranca hoje';
    msg.textContent = `Cumpre ≥${WIN_THRESHOLD}% do dia para acender a streak.`;
  }
}

// --- Tabs ---
document.querySelectorAll('.tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach((c) => c.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    if (btn.dataset.tab === 'calendar') {
      renderMonth();
      renderYearHeatmap();
    }
    if (btn.dataset.tab === 'stats') renderStats();
  });
});

// --- Barra Semanal ---
function renderWeekStrip() {
  const monday = getMonday(selectedISO);
  const el = document.getElementById('weekStrip');
  el.innerHTML = Array.from({ length: 7 }, (_, i) => {
    const iso = addDays(monday, i);
    const dt = fromISO(iso);
    const st = dayStats(iso);
    const winClass = isWin(iso) ? ' win' : '';
    const activeClass = iso === selectedISO ? ' active' : '';
    return `
      <button class="day-btn${activeClass}${winClass}" data-iso="${iso}" type="button">
        <span class="day-name">${WEEKDAYS[i]}</span>
        <span class="day-num mono">${dt.getDate()}/${dt.getMonth() + 1}</span>
        <span class="day-mini">${st.exists ? `${st.done}/${st.total}` : '—'}</span>
      </button>
    `;
  }).join('');

  el.querySelectorAll('.day-btn').forEach((b) => {
    b.addEventListener('click', () => {
      selectedISO = b.dataset.iso;
      ensureDay(selectedISO);
      renderAll();
    });
  });
}

document.getElementById('prevWeekBtn').addEventListener('click', () => {
  selectedISO = addDays(selectedISO, -7);
  renderAll();
});
document.getElementById('nextWeekBtn').addEventListener('click', () => {
  selectedISO = addDays(selectedISO, 7);
  renderAll();
});

// --- Focus Card ---
function renderFocus(items) {
  const next = items.find((i) => !i.done);
  const titleEl = document.getElementById('focusTitle');
  const timeEl = document.getElementById('focusTime');
  const catEl = document.getElementById('focusCategory');
  const btn = document.getElementById('focusDoneBtn');

  if (!next) {
    titleEl.textContent = 'Dia fechado! Todas as tarefas concluídas.';
    timeEl.textContent = 'WIN';
    catEl.style.display = 'none';
    btn.style.display = 'none';
    return;
  }

  titleEl.textContent = next.title;
  timeEl.textContent = next.time || '';
  catEl.textContent = next.category;
  catEl.style.display = 'inline-block';
  btn.style.display = 'inline-block';
  btn.onclick = () => {
    next.done = true;
    saveState();
    renderAll();
  };
}

// --- Checklist com Drag & Drop ---
function renderChecklist() {
  const items = ensureDay(selectedISO);
  const nextId = items.find((i) => !i.done)?.id;
  const st = dayStats(selectedISO);
  const dt = fromISO(selectedISO);

  document.getElementById('dayLabel').textContent = dt.toLocaleDateString('pt-PT', {
    weekday: 'long', day: '2-digit', month: 'long', year: 'numeric'
  });
  document.getElementById('dayScore').textContent = `${st.done} / ${st.total} (${st.pct}%)`;
  document.getElementById('dayProgressFill').style.width = `${st.pct}%`;

  renderFocus(items);

  const list = document.getElementById('checklist');
  list.innerHTML = '';

  items.forEach((item, index) => {
    const li = document.createElement('li');
    li.className = `check-item${item.done ? ' done' : ''}${item.id === nextId ? ' is-next' : ''}`;
    li.draggable = true;
    li.dataset.index = index;
    li.innerHTML = `
      <span class="drag-handle" title="Arrastar para reordenar">⋮⋮</span>
      <label class="check-left">
        <input type="checkbox" ${item.done ? 'checked' : ''} />
        <span class="check-time mono">${item.time || '--:--'}</span>
        <span class="check-title"></span>
      </label>
      <div class="check-right">
        <span class="tag">${item.category}</span>
        <button class="icon-btn del" type="button" title="Apagar">×</button>
      </div>
    `;
    li.querySelector('.check-title').textContent = item.title;

    li.querySelector('input[type="checkbox"]').addEventListener('change', () => {
      item.done = !item.done;
      saveState();
      renderAll();
    });

    li.querySelector('.del').addEventListener('click', () => {
      state.history[selectedISO] = items.filter((t) => t.id !== item.id);
      saveState();
      renderAll();
    });

    // Eventos Drag & Drop
    li.addEventListener('dragstart', () => {
      dragIndex = index;
      li.classList.add('dragging');
    });
    li.addEventListener('dragend', () => {
      li.classList.remove('dragging');
      document.querySelectorAll('.check-item').forEach((el) => el.classList.remove('drag-over'));
    });
    li.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (dragIndex !== index) li.classList.add('drag-over');
    });
    li.addEventListener('dragleave', () => li.classList.remove('drag-over'));
    li.addEventListener('drop', (e) => {
      e.preventDefault();
      li.classList.remove('drag-over');
      if (dragIndex === null || dragIndex === index) return;
      const moved = items.splice(dragIndex, 1)[0];
      items.splice(index, 0, moved);
      dragIndex = null;
      saveState();
      renderAll();
    });

    list.appendChild(li);
  });
}

// --- Adicionar Tarefa & Toolbar ---
document.getElementById('addTaskForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const title = document.getElementById('taskTitle').value.trim();
  if (!title) return;
  const items = ensureDay(selectedISO);
  items.push({
    id: `${selectedISO}-${Date.now()}`,
    time: document.getElementById('taskHour').value,
    title,
    category: document.getElementById('taskCategory').value,
    done: false,
  });
  document.getElementById('taskTitle').value = '';
  saveState();
  renderAll();
});

document.getElementById('resetDayBtn').addEventListener('click', () => {
  ensureDay(selectedISO).forEach((t) => (t.done = false));
  saveState();
  renderAll();
});

document.getElementById('saveTemplateBtn').addEventListener('click', () => {
  state.template = ensureDay(selectedISO).map(({ time, title, category }) => ({ time, title, category }));
  saveState();
  alert('Rotina atual guardada como base para os próximos dias!');
});

// --- Calendário Mensal ---
function renderMonth() {
  const firstDay = new Date(viewYear, viewMonth, 1);
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const startOffset = (firstDay.getDay() + 6) % 7;

  document.getElementById('monthTitle').textContent = firstDay.toLocaleDateString('pt-PT', {
    month: 'long', year: 'numeric'
  });

  const grid = document.getElementById('monthGrid');
  let html = '';
  for (let i = 0; i < startOffset; i++) {
    html += `<div class="cal-cell empty"></div>`;
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = toISO(new Date(viewYear, viewMonth, d));
    const st = dayStats(iso);
    let cls = 'cal-cell';
    if (iso === TODAY_ISO) cls += ' today';
    if (st.exists && st.pct >= WIN_THRESHOLD) cls += ' win';
    else if (st.exists && st.pct > 0) cls += ' partial';
    html += `
      <button type="button" class="${cls}" data-iso="${iso}">
        <span class="cal-num">${d}</span>
        <span class="cal-pct">${st.exists ? `${st.pct}%` : ''}</span>
      </button>
    `;
  }
  grid.innerHTML = html;
  grid.querySelectorAll('.cal-cell[data-iso]').forEach((cell) => {
    cell.addEventListener('click', () => {
      selectedISO = cell.dataset.iso;
      ensureDay(selectedISO);
      document.querySelector('.tab[data-tab="today"]').click();
      renderAll();
    });
  });
}

document.getElementById('prevMonthBtn').addEventListener('click', () => {
  viewMonth--;
  if (viewMonth < 0) { viewMonth = 11; viewYear--; }
  renderMonth();
});
document.getElementById('nextMonthBtn').addEventListener('click', () => {
  viewMonth++;
  if (viewMonth > 11) { viewMonth = 0; viewYear++; }
  renderMonth();
});
document.getElementById('todayJumpBtn').addEventListener('click', () => {
  const now = fromISO(TODAY_ISO);
  viewMonth = now.getMonth();
  viewYear = now.getFullYear();
  renderMonth();
});

// --- Mapa Anual (Heatmap) ---
function renderYearHeatmap() {
  document.getElementById('yearTitle').textContent = `Mapa Anual — ${viewYear}`;
  const start = new Date(viewYear, 0, 1);
  const end = new Date(viewYear, 11, 31);
  const pad = (start.getDay() + 6) % 7;

  let html = '';
  for (let p = 0; p < pad; p++) {
    html += `<div class="hm-cell" style="opacity:0;pointer-events:none"></div>`;
  }
  for (let dt = new Date(start); dt <= end; dt.setDate(dt.getDate() + 1)) {
    const iso = toISO(dt);
    const st = dayStats(iso);
    let lvl = '';
    if (st.exists && st.pct >= WIN_THRESHOLD) lvl = ' l3';
    else if (st.exists && st.pct >= 40) lvl = ' l2';
    else if (st.exists && st.pct > 0) lvl = ' l1';
    html += `<div class="hm-cell${lvl}" data-iso="${iso}" title="${iso}: ${st.exists ? st.pct + '%' : 'sem registo'}"></div>`;
  }
  const el = document.getElementById('yearHeatmap');
  el.innerHTML = html;
  el.querySelectorAll('.hm-cell[data-iso]').forEach((cell) => {
    cell.addEventListener('click', () => {
      selectedISO = cell.dataset.iso;
      ensureDay(selectedISO);
      document.querySelector('.tab[data-tab="today"]').click();
      renderAll();
    });
  });
}

// --- KPIs & Gráfico Semanal ---
function renderStats() {
  const monday = getMonday(selectedISO);
  let wins = 0;
  let losses = 0;
  let winDays = 0;
  const catMap = {};

  document.getElementById('weeklyChart').innerHTML = Array.from({ length: 7 }, (_, i) => {
    const iso = addDays(monday, i);
    const st = dayStats(iso);
    if (st.exists) {
      wins += st.done;
      losses += st.losses;
      if (st.pct >= WIN_THRESHOLD) winDays++;
      state.history[iso].forEach((t) => {
        if (!catMap[t.category]) catMap[t.category] = { done: 0, total: 0 };
        catMap[t.category].total++;
        if (t.done) catMap[t.category].done++;
      });
    }
    return `
      <div class="bar-col">
        <span class="bar-pct">${st.pct}%</span>
        <div class="bar-track">
          <div class="bar-fill${st.pct >= WIN_THRESHOLD ? ' win' : ''}" style="height: ${st.pct}%"></div>
        </div>
        <span class="bar-label mono">${WEEKDAYS[i]}</span>
      </div>
    `;
  }).join('');

  const total = wins + losses;
  const rate = total ? Math.round((wins / total) * 100) : 0;
  document.getElementById('kpiWins').textContent = wins;
  document.getElementById('kpiLosses').textContent = losses;
  document.getElementById('kpiRate').textContent = `${rate}%`;
  document.getElementById('kpiWinDays').textContent = `${winDays} / 7`;

  document.getElementById('categoryBreakdown').innerHTML = Object.entries(catMap)
    .map(([cat, data]) => {
      const pct = data.total ? Math.round((data.done / data.total) * 100) : 0;
      return `
        <div class="breakdown-row">
          <span class="mono">${cat}</span>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
          <span class="mono muted" style="text-align:right">${data.done}/${data.total}</span>
        </div>
      `;
    }).join('');
}

// --- Backup JSON ---
document.getElementById('exportBtn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `dailywin-backup-${TODAY_ISO}.json`;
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
      const imported = JSON.parse(reader.result);
      if (imported && imported.history) {
        state = imported;
        saveState();
        renderAll();
        renderStats();
      }
    } catch {
      alert('Ficheiro JSON inválido.');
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
