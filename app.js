const STORAGE_KEY = 'wm_dailywin_v1';

const DAYS = [
  { key: 'seg', short: 'SEG', full: 'Segunda-feira' },
  { key: 'ter', short: 'TER', full: 'Terça-feira' },
  { key: 'qua', short: 'QUA', full: 'Quarta-feira' },
  { key: 'qui', short: 'QUI', full: 'Quinta-feira' },
  { key: 'sex', short: 'SEX', full: 'Sexta-feira' },
  { key: 'sab', short: 'SÁB', full: 'Sábado' },
  { key: 'dom', short: 'DOM', full: 'Domingo' },
];

function defaultDayTemplate() {
  return [
    { id: 1, time: '06:30', title: 'Acordar & hidratar (500 ml água)', category: 'Saúde', done: false },
    { id: 2, time: '06:45', title: 'Caminhada matinal (15–20 min)', category: 'Saúde', done: false },
    { id: 3, time: '07:15', title: 'Pequeno-almoço + suplementação', category: 'Nutrição', done: false },
    { id: 4, time: '08:00', title: 'Turno de trabalho / Negócio', category: 'Trabalho', done: false },
    { id: 5, time: '13:00', title: 'Almoço equilibrado', category: 'Nutrição', done: false },
    { id: 6, time: '13:30', title: 'Caminhada pós-almoço', category: 'Saúde', done: false },
    { id: 7, time: '18:00', title: 'Treino (Ginásio / Hyrox / Corrida / Futebol)', category: 'Treino', done: false },
    { id: 8, time: '22:30', title: 'Preparar sono & recuperação', category: 'Rotina', done: false },
  ].map((t, i) => ({ ...t, id: Date.now() + i }));
}

function getTodayKey() {
  const jsDay = new Date().getDay(); // 0=Dom, 1=Seg...
  return DAYS[(jsDay + 6) % 7].key;
}

let state = loadState();
let selectedDay = getTodayKey();

function loadState() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (raw && raw.days) return raw;
  } catch {}
  const days = {};
  DAYS.forEach((d) => {
    days[d.key] = defaultDayTemplate().map((t, idx) => ({ ...t, id: `${d.key}-${idx}-${Date.now()}` }));
  });
  return { days };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function dayStats(dayKey) {
  const items = state.days[dayKey] || [];
  const total = items.length;
  const done = items.filter((i) => i.done).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  return { total, done, losses: total - done, pct };
}

// --- Tabs ---
document.querySelectorAll('.tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach((c) => c.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    if (btn.dataset.tab === 'stats') renderStats();
  });
});

// --- Render Week Strip ---
function renderWeekStrip() {
  const el = document.getElementById('weekStrip');
  el.innerHTML = DAYS.map((d) => {
    const st = dayStats(d.key);
    return `
      <button class="day-btn${d.key === selectedDay ? ' active' : ''}" data-day="${d.key}" type="button">
        <span class="day-name">${d.short}</span>
        <span class="day-mini">${st.done}/${st.total}</span>
      </button>
    `;
  }).join('');

  el.querySelectorAll('.day-btn').forEach((b) => {
    b.addEventListener('click', () => {
      selectedDay = b.dataset.day;
      renderAll();
    });
  });
}

// --- Render Focus Card ---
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

// --- Render Checklist ---
function renderChecklist() {
  const items = state.days[selectedDay] || [];
  const nextId = items.find((i) => !i.done)?.id;
  const st = dayStats(selectedDay);
  const dayMeta = DAYS.find((d) => d.key === selectedDay);

  document.getElementById('dayLabel').textContent = dayMeta.full;
  document.getElementById('dayScore').textContent = `${st.done} / ${st.total} (${st.pct}%)`;
  document.getElementById('dayProgressFill').style.width = `${st.pct}%`;

  renderFocus(items);

  const list = document.getElementById('checklist');
  list.innerHTML = '';

  items.forEach((item, index) => {
    const li = document.createElement('li');
    li.className = `check-item${item.done ? ' done' : ''}${item.id === nextId ? ' is-next' : ''}`;
    li.innerHTML = `
      <label class="check-left">
        <input type="checkbox" ${item.done ? 'checked' : ''} />
        <span class="check-time mono">${item.time || '--:--'}</span>
        <span class="check-title"></span>
      </label>
      <div class="check-right">
        <span class="tag">${item.category}</span>
        <button class="icon-btn up" type="button" title="Subir prioridade">↑</button>
        <button class="icon-btn down" type="button" title="Descer prioridade">↓</button>
        <button class="icon-btn del" type="button" title="Apagar">×</button>
      </div>
    `;
    li.querySelector('.check-title').textContent = item.title;

    li.querySelector('input[type="checkbox"]').addEventListener('change', () => {
      item.done = !item.done;
      saveState();
      renderAll();
    });

    li.querySelector('.up').addEventListener('click', () => {
      if (index === 0) return;
      [items[index - 1], items[index]] = [items[index], items[index - 1]];
      saveState();
      renderAll();
    });

    li.querySelector('.down').addEventListener('click', () => {
      if (index === items.length - 1) return;
      [items[index + 1], items[index]] = [items[index], items[index + 1]];
      saveState();
      renderAll();
    });

    li.querySelector('.del').addEventListener('click', () => {
      state.days[selectedDay] = items.filter((t) => t.id !== item.id);
      saveState();
      renderAll();
    });

    list.appendChild(li);
  });
}

// --- Add Task ---
document.getElementById('addTaskForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const title = document.getElementById('taskTitle').value.trim();
  if (!title) return;
  state.days[selectedDay].push({
    id: `${selectedDay}-${Date.now()}`,
    time: document.getElementById('taskHour').value,
    title,
    category: document.getElementById('taskCategory').value,
    done: false,
  });
  document.getElementById('taskTitle').value = '';
  saveState();
  renderAll();
});

// --- Toolbar Actions ---
document.getElementById('resetDayBtn').addEventListener('click', () => {
  state.days[selectedDay].forEach((t) => (t.done = false));
  saveState();
  renderAll();
});

document.getElementById('copyToWeekBtn').addEventListener('click', () => {
  const template = state.days[selectedDay];
  DAYS.forEach((d) => {
    if (d.key === selectedDay) return;
    state.days[d.key] = template.map((t, i) => ({
      ...t,
      id: `${d.key}-${i}-${Date.now()}`,
      done: false,
    }));
  });
  saveState();
  renderAll();
});

// --- KPIs & Chart ---
function renderStats() {
  let wins = 0;
  let losses = 0;
  let winDays = 0;
  const catMap = {};

  const chartEl = document.getElementById('weeklyChart');
  chartEl.innerHTML = DAYS.map((d) => {
    const st = dayStats(d.key);
    wins += st.done;
    losses += st.losses;
    if (st.total > 0 && st.pct >= 70) winDays++;

    (state.days[d.key] || []).forEach((t) => {
      if (!catMap[t.category]) catMap[t.category] = { done: 0, total: 0 };
      catMap[t.category].total++;
      if (t.done) catMap[t.category].done++;
    });

    return `
      <div class="bar-col">
        <span class="bar-pct">${st.pct}%</span>
        <div class="bar-track">
          <div class="bar-fill${st.pct >= 70 ? ' win' : ''}" style="height: ${st.pct}%"></div>
        </div>
        <span class="bar-label mono">${d.short}</span>
      </div>
    `;
  }).join('');

  const total = wins + losses;
  const rate = total ? Math.round((wins / total) * 100) : 0;

  document.getElementById('kpiWins').textContent = wins;
  document.getElementById('kpiLosses').textContent = losses;
  document.getElementById('kpiRate').textContent = `${rate}%`;
  document.getElementById('kpiWinDays').textContent = `${winDays} / 7`;

  const breakdown = document.getElementById('categoryBreakdown');
  breakdown.innerHTML = Object.entries(catMap)
    .map(([cat, data]) => {
      const pct = data.total ? Math.round((data.done / data.total) * 100) : 0;
      return `
        <div class="breakdown-row">
          <span class="mono">${cat}</span>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
          <span class="mono muted" style="text-align:right">${data.done}/${data.total}</span>
        </div>
      `;
    })
    .join('');
}

// --- Export / Import ---
document.getElementById('exportBtn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `dailywin-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById('importBtn').addEventListener('click', () => {
  document.getElementById('importFile').click();
});

document.getElementById('importFile').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const imported = JSON.parse(reader.result);
      if (imported && imported.days) {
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
  renderWeekStrip();
  renderChecklist();
}

renderAll();
