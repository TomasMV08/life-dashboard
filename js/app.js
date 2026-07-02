/* ============================================================
   js/app.js — Arranque, navegación y vistas principales
   (dashboard, páginas de área, logros y ajustes)
   ============================================================ */

import { initStorage, state, save, exportJSON, importJSON, resetAll } from './storage.js';
import { requireAuth, changePin } from './auth.js';
import { bus, $, esc, todayKey, toast, modal, confirmAsk } from './ui.js';
import {
  AREAS, areaByKey, levelInfo, areaStage, dominantInfo, balancePct,
  nextEvolutionHint, STAGE_THRESHOLDS,
} from './evolution.js';
import { mountBlob, initCharacter, moodCaption } from './character.js';
import { initGamification, ACHIEVEMENTS, isUnlocked } from './gamification.js';
import { todayChecklistHTML, bindHabitList, openHabitForm, habitRowHTML, habitsForToday } from './habits.js';
import { renderGoalsView } from './goals.js';
import { renderProjectsView, activeProjectsHTML, upcomingHTML } from './projects.js';
import { renderJournalView } from './journal.js';
import { renderNotesView } from './notes.js';
import { renderFinanceSection } from './finance.js';
import { renderSpiritualExtras, renderMentalExtras, renderPhysicalExtras } from './areas.js';
import { renderReviewView } from './review.js';
import { renderRadarChart, renderTrendChart } from './charts.js';
import { getStageNames } from '../assets/blob/traits.js';
import { ACCESSORIES } from '../assets/blob/accessories.js';
import { initGoogleSync, renderGoogleSettings, renderCalendarWidget } from './google-sync.js';

/* ---------- Frases motivacionales (una por día) ---------- */
const QUOTES = [
  ['No tenés que ser grande para empezar, pero tenés que empezar para ser grande.', 'Zig Ziglar'],
  ['Somos lo que hacemos repetidamente. La excelencia no es un acto, es un hábito.', 'Aristóteles'],
  ['El mejor momento para plantar un árbol fue hace 20 años. El segundo mejor es ahora.', 'Proverbio chino'],
  ['Cuida tu cuerpo: es el único lugar que tenés para vivir.', 'Jim Rohn'],
  ['La disciplina es el puente entre las metas y los logros.', 'Jim Rohn'],
  ['Un viaje de mil kilómetros empieza con un solo paso.', 'Lao Tsé'],
  ['No cuentes los días, hacé que los días cuenten.', 'Muhammad Ali'],
  ['La paz viene de adentro. No la busques afuera.', 'Buda'],
  ['Invertir en conocimiento paga el mejor interés.', 'Benjamin Franklin'],
  ['El éxito es la suma de pequeños esfuerzos repetidos día tras día.', 'Robert Collier'],
  ['Caé siete veces, levantate ocho.', 'Proverbio japonés'],
  ['Lo que no se mide, no se puede mejorar.', 'Peter Drucker'],
  ['La gratitud convierte lo que tenemos en suficiente.', 'Anónimo'],
  ['Tu futuro yo te está mirando a través de tus hábitos de hoy.', 'Anónimo'],
  ['El equilibrio no es algo que encontrás, es algo que creás.', 'Jana Kingsford'],
  ['Hacelo con miedo, pero hacelo.', 'Anónimo'],
];

function quoteOfTheDay() {
  const start = new Date(new Date().getFullYear(), 0, 0);
  const dayOfYear = Math.floor((Date.now() - start) / 86400000);
  return QUOTES[dayOfYear % QUOTES.length];
}

/* ---------- Navegación ---------- */
const NAV = [
  { route: 'inicio', icon: '🏠', label: 'Inicio' },
  { sep: 'Áreas de vida' },
  { route: 'area/espiritual', icon: '🧘', label: 'Espiritual' },
  { route: 'area/mental', icon: '🧠', label: 'Mental' },
  { route: 'area/fisica', icon: '💪', label: 'Física' },
  { route: 'area/economica', icon: '💰', label: 'Económica' },
  { sep: 'Organización' },
  { route: 'metas', icon: '🎯', label: 'Metas' },
  { route: 'proyectos', icon: '📋', label: 'Proyectos' },
  { route: 'revision', icon: '🪞', label: 'Revisión semanal' },
  { sep: 'Personal' },
  { route: 'diario', icon: '📔', label: 'Diario' },
  { route: 'notas', icon: '🗒️', label: 'Notas' },
  { route: 'logros', icon: '🏅', label: 'Logros y galería' },
  { route: 'ajustes', icon: '⚙️', label: 'Ajustes' },
];

function buildNav() {
  $('#nav-links').innerHTML = NAV.map((item) =>
    item.sep
      ? `<div class="nav-sep">${item.sep}</div>`
      : `<a href="#/${item.route}" data-route="${item.route}"><span>${item.icon}</span> ${item.label}</a>`
  ).join('');
}

function setActiveNav(route) {
  document.querySelectorAll('#nav-links a').forEach((a) => {
    a.classList.toggle('active', a.dataset.route === route);
  });
}

/* ---------- Router ---------- */
let trendDays = 30; // toggle 30/90 del gráfico de tendencia

function route() {
  const hash = location.hash.replace(/^#\//, '') || 'inicio';
  const el = $('#view');
  el.scrollTop = 0;

  // Cerrar sidebar en mobile al navegar
  $('#sidebar').classList.remove('open');
  $('#sidebar-backdrop').classList.remove('show');

  setActiveNav(hash);

  if (hash.startsWith('area/')) {
    renderAreaPage(el, hash.split('/')[1]);
    return;
  }
  const views = {
    inicio: renderDashboard,
    metas: renderGoalsView,
    proyectos: renderProjectsView,
    revision: renderReviewView,
    diario: renderJournalView,
    notas: renderNotesView,
    logros: renderAchievementsView,
    ajustes: renderSettingsView,
  };
  (views[hash] || renderDashboard)(el);
}

/* ============================================================
   DASHBOARD
   ============================================================ */

function renderDashboard(el) {
  const info = levelInfo();
  const dom = dominantInfo();
  const balance = balancePct();
  const [quote, author] = quoteOfTheDay();
  const name = state.settings.userName;

  el.innerHTML = `
    <h1>¡Hola${name ? ', ' + esc(name) : ''}! 👋</h1>
    <p style="color:var(--muted);font-size:0.9rem;margin-bottom:1rem">
      ${new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })}
    </p>

    <div class="card">
      <div class="blob-hero">
        <div class="blob-stage">
          <div class="blob-holder" id="blob-main"></div>
          <div class="blob-caption">${moodCaption()}</div>
        </div>
        <div class="evo-panel">
          <div style="display:flex;align-items:center;gap:0.6rem;flex-wrap:wrap;margin-bottom:0.5rem">
            <h2 style="margin:0">Nivel ${info.level}</h2>
            <span class="chip">${info.total} XP total</span>
            ${dom.balanced
              ? '<span class="chip" style="background:linear-gradient(90deg,var(--c-espiritual-soft),var(--c-economica-soft));font-weight:700">✨ Forma Equilibrio</span>'
              : dom.form !== 'base' ? `<span class="chip area-${dom.form}">${areaByKey(dom.form).emoji} ${areaByKey(dom.form).name} dominante</span>` : ''}
          </div>
          <div class="progress big" style="margin-bottom:0.8rem" title="Progreso al nivel ${info.level + 1}">
            <div style="width:${info.pct}%"></div>
          </div>

          ${AREAS.map((a) => {
            const stage = areaStage(a.key);
            const xp = state.xp[a.key] || 0;
            const next = STAGE_THRESHOLDS[stage] ?? null;
            const prev = stage > 0 ? STAGE_THRESHOLDS[stage - 1] : 0;
            const pct = next ? Math.round(((xp - prev) / (next - prev)) * 100) : 100;
            const stars = '★'.repeat(stage) + '☆'.repeat(3 - stage);
            const stageName = stage > 0 ? getStageNames(a.key)[stage - 1] : 'sin evolución';
            return `
              <div class="evo-row">
                <span class="evo-name">${a.emoji} ${a.name}</span>
                <div class="progress" title="${xp} XP · ${stageName}">
                  <div style="width:${pct}%;background:var(${a.cssVar})"></div>
                </div>
                <span class="evo-stars" style="color:var(${a.cssVar})" title="Etapa ${stage}/3: ${stageName}">${stars}</span>
              </div>`;
          }).join('')}

          <div class="evo-hint">💡 ${nextEvolutionHint()}</div>
          <div class="balance-meter">
            <span>☯️ Cercanía al Equilibrio:</span>
            <div class="progress" style="flex:1"><div style="width:${balance}%;background:linear-gradient(90deg,#a78bfa,#55b3f3,#58c98b,#e0b23c)"></div></div>
            <b>${balance}%</b>
          </div>
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-title">
          <h2>✅ Hábitos de hoy</h2>
          <button class="btn small" id="dash-habit-new">+ Hábito</button>
        </div>
        <div id="today-habits">${todayChecklistHTML()}</div>
      </div>
      <div class="card">
        <div class="card-title"><h2>📡 Radar de balance (30 días)</h2></div>
        <div style="height:260px"><canvas id="radar-chart"></canvas></div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-title"><h2>🚧 Proyectos activos</h2><a href="#/proyectos" class="btn small ghost">Ver todos</a></div>
        ${activeProjectsHTML()}
      </div>
      <div class="card">
        <div class="card-title"><h2>📅 Próximos vencimientos</h2></div>
        ${upcomingHTML()}
        <div id="gcal-widget"></div>
      </div>
    </div>

    <div class="card">
      <div class="card-title">
        <h2>📈 Tendencia de XP por área</h2>
        <div style="display:flex;gap:0.4rem">
          <button class="btn small ${trendDays === 30 ? '' : 'ghost'}" data-days="30">30 días</button>
          <button class="btn small ${trendDays === 90 ? '' : 'ghost'}" data-days="90">90 días</button>
        </div>
      </div>
      <div style="height:260px"><canvas id="trend-chart"></canvas></div>
    </div>

    <div class="card quote-box">
      “${quote}”
      <div class="quote-author">— ${author}</div>
    </div>`;

  mountBlob($('#blob-main', el));
  renderRadarChart($('#radar-chart', el));
  renderTrendChart($('#trend-chart', el), trendDays);
  renderCalendarWidget($('#gcal-widget', el)); // Fase 2: eventos de Google

  bindHabitList($('#today-habits', el), () => {
    // Re-render suave de la checklist y el hero sin redibujar todo
    $('#today-habits', el).innerHTML = todayChecklistHTML();
    $('.blob-caption', el).textContent = moodCaption();
  });
  $('#dash-habit-new', el).addEventListener('click', () => openHabitForm(null, () => renderDashboard(el)));

  el.querySelectorAll('[data-days]').forEach((btn) => {
    btn.addEventListener('click', () => {
      trendDays = Number(btn.dataset.days);
      renderDashboard(el);
    });
  });
}

/* ============================================================
   PÁGINAS DE ÁREA
   ============================================================ */

function renderAreaPage(el, areaKey) {
  const area = areaByKey(areaKey);
  if (!area) { renderDashboard(el); return; }
  const stage = areaStage(areaKey);
  const xp = state.xp[areaKey] || 0;
  const stageNames = getStageNames(areaKey);
  const habits = state.habits.filter((h) => h.area === areaKey);

  el.innerHTML = `
    <h1>${area.emoji} ${area.name}</h1>
    <div style="display:flex;gap:0.4rem;flex-wrap:wrap;margin:0.4rem 0 1rem">
      <span class="chip area-${areaKey}">${xp} XP</span>
      <span class="chip area-${areaKey}">Etapa ${stage}/3${stage > 0 ? ` · ${stageNames[stage - 1]}` : ''}</span>
      ${stage < 3 ? `<span class="chip">Próxima: “${stageNames[stage]}” a los ${STAGE_THRESHOLDS[stage]} XP</span>` : '<span class="chip">🏆 ¡Evolución máxima!</span>'}
    </div>

    <div class="card">
      <div class="card-title">
        <h2>🔁 Hábitos de ${area.name.toLowerCase()}</h2>
        <button class="btn small" id="area-habit-new">+ Hábito</button>
      </div>
      <div id="area-habits">
        ${habits.map((h) => habitRowHTML(h, { showArea: false })).join('') || '<p class="empty-note">Sin hábitos en esta área todavía.</p>'}
      </div>
    </div>

    <div id="area-extras"></div>`;

  const rerender = () => renderAreaPage(el, areaKey);
  bindHabitList($('#area-habits', el), rerender);
  $('#area-habit-new', el).addEventListener('click', () => {
    openHabitForm({ name: '', area: areaKey, icon: area.emoji, days: [0, 1, 2, 3, 4, 5, 6], goalId: null }, rerender);
  });

  // Contenido específico del área
  const extras = $('#area-extras', el);
  if (areaKey === 'espiritual') renderSpiritualExtras(extras);
  else if (areaKey === 'mental') renderMentalExtras(extras);
  else if (areaKey === 'fisica') renderPhysicalExtras(extras);
  else if (areaKey === 'economica') renderFinanceSection(extras);
}

/* ============================================================
   LOGROS Y GALERÍA
   ============================================================ */

function renderAchievementsView(el) {
  const level = levelInfo().level;
  const eq = state.accessories.equipped;

  el.innerHTML = `
    <h1>🏅 Logros y galería</h1>

    <div class="card" style="margin-top:1rem">
      <div class="card-title"><h2>🎖️ Insignias (${state.achievements.length}/${ACHIEVEMENTS.length})</h2></div>
      <div class="badge-grid">
        ${ACHIEVEMENTS.map((a) => `
          <div class="badge-card ${isUnlocked(a.id) ? '' : 'locked'}">
            <div class="badge-emoji">${a.emoji}</div>
            <div class="badge-name">${a.name}</div>
            <div class="badge-desc">${a.desc}</div>
          </div>`).join('')}
      </div>
    </div>

    <div class="card">
      <div class="card-title"><h2>🎩 Accesorios del blob</h2><span class="chip">Nivel actual: ${level}</span></div>
      <p style="font-size:0.85rem;color:var(--muted);margin-bottom:0.8rem">
        Se desbloquean subiendo el nivel general. Equipá un sombrero y un fondo a la vez.
      </p>
      <div class="badge-grid" id="acc-grid">
        ${ACCESSORIES.map((ac) => {
          const unlocked = level >= ac.unlockLevel;
          const slot = ac.type === 'head' ? 'head' : 'bg';
          const equipped = eq[slot] === ac.id;
          return `
            <div class="badge-card ${unlocked ? '' : 'locked'}">
              <div class="badge-emoji">${ac.emoji}</div>
              <div class="badge-name">${ac.name}</div>
              <div class="badge-desc">${ac.type === 'head' ? 'Sombrero' : 'Fondo'} · Nivel ${ac.unlockLevel}</div>
              ${unlocked
                ? `<button class="btn small ${equipped ? '' : 'ghost'}" data-acc="${ac.id}" data-slot="${slot}">${equipped ? '✓ Equipado' : 'Equipar'}</button>`
                : `<div style="font-size:0.72rem;color:var(--muted);margin-top:0.5rem">🔒 Bloqueado</div>`}
            </div>`;
        }).join('')}
      </div>
    </div>`;

  $('#acc-grid', el).addEventListener('click', (e) => {
    const btn = e.target.closest('[data-acc]');
    if (!btn) return;
    const { acc, slot } = btn.dataset;
    // Equipar o des-equipar si ya lo tenía puesto
    state.accessories.equipped[slot] = state.accessories.equipped[slot] === acc ? null : acc;
    save();
    renderAchievementsView(el);
  });
}

/* ============================================================
   AJUSTES
   ============================================================ */

function renderSettingsView(el) {
  const s = state.settings;
  el.innerHTML = `
    <h1>⚙️ Ajustes</h1>

    <div class="card" style="margin-top:1rem">
      <h2>👤 Perfil</h2>
      <div class="form-row" style="max-width:300px">
        <label>Tu nombre</label>
        <input id="set-name" type="text" value="${esc(s.userName)}">
      </div>
      <button class="btn small" id="set-name-save">Guardar</button>
    </div>

    <div class="card">
      <h2>🔔 Recordatorio diario</h2>
      <p style="font-size:0.85rem;color:var(--muted);margin-bottom:0.6rem">
        Con la app abierta, te avisa a esta hora cuántos hábitos te faltan. (Notificaciones del navegador.)
      </p>
      <div style="display:flex;gap:0.6rem;align-items:center;flex-wrap:wrap">
        <label style="display:flex;align-items:center;gap:0.4rem;margin:0">
          <input type="checkbox" id="set-notify" ${s.notifyEnabled ? 'checked' : ''}> Activar
        </label>
        <input id="set-notify-time" type="time" value="${s.notifyTime}" style="width:auto">
        <span id="notify-status" style="font-size:0.8rem;color:var(--muted)"></span>
      </div>
    </div>

    <div class="card">
      <h2>🔒 PIN de acceso</h2>
      <div style="display:flex;gap:0.6rem;flex-wrap:wrap;max-width:420px">
        <input id="set-pin" type="password" inputmode="numeric" placeholder="${s.pinHash ? 'Nuevo PIN (vacío = quitarlo)' : 'Crear PIN (4+ dígitos)'}" style="flex:1">
        <button class="btn small" id="set-pin-save">Actualizar PIN</button>
      </div>
    </div>

    <div id="google-card"></div>

    <div class="card">
      <h2>💾 Backup manual (archivo)</h2>
      <p style="font-size:0.85rem;color:var(--muted);margin-bottom:0.6rem">
        Además del backup en Drive, podés exportar/importar un JSON a mano cuando quieras.
      </p>
      <div style="display:flex;gap:0.6rem;flex-wrap:wrap">
        <button class="btn" id="set-export">⬇️ Exportar JSON</button>
        <button class="btn ghost" id="set-import">⬆️ Importar JSON</button>
        <input id="set-import-file" type="file" accept=".json" class="hidden">
      </div>
    </div>

    <div class="card" style="border-color:var(--bad)">
      <h2 style="color:var(--bad)">☠️ Zona peligrosa</h2>
      <button class="btn danger" id="set-reset">Borrar TODO y empezar de cero</button>
    </div>`;

  renderGoogleSettings($('#google-card', el)); // Fase 2

  $('#set-name-save', el).addEventListener('click', () => {
    state.settings.userName = $('#set-name', el).value.trim();
    save();
    toast('Nombre guardado ✓');
  });

  /* --- notificaciones --- */
  const statusEl = $('#notify-status', el);
  $('#set-notify', el).addEventListener('change', async (e) => {
    if (e.target.checked) {
      if (!('Notification' in window)) {
        statusEl.textContent = 'Tu navegador no soporta notificaciones.';
        e.target.checked = false;
        return;
      }
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        statusEl.textContent = 'Permiso denegado por el navegador.';
        e.target.checked = false;
        return;
      }
      statusEl.textContent = '¡Listo! ✓';
    }
    state.settings.notifyEnabled = e.target.checked;
    save();
    scheduleReminder();
  });
  $('#set-notify-time', el).addEventListener('change', (e) => {
    state.settings.notifyTime = e.target.value || '20:00';
    save();
    scheduleReminder();
  });

  /* --- PIN --- */
  $('#set-pin-save', el).addEventListener('click', async () => {
    const pin = $('#set-pin', el).value.trim();
    if (pin && pin.length < 4) { toast('El PIN necesita 4+ dígitos', 'achievement'); return; }
    await changePin(pin || null);
    toast(pin ? 'PIN actualizado 🔒' : 'PIN eliminado');
    $('#set-pin', el).value = '';
  });

  /* --- backup --- */
  $('#set-export', el).addEventListener('click', exportJSON);
  $('#set-import', el).addEventListener('click', () => $('#set-import-file', el).click());
  $('#set-import-file', el).addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const ok = await confirmAsk('Importar reemplaza TODOS los datos actuales por los del archivo. ¿Seguimos?', 'Sí, importar');
    if (!ok) return;
    const text = await file.text();
    if (await importJSON(text)) {
      toast('✅ Datos importados. Recargando...');
      setTimeout(() => location.reload(), 900);
    } else {
      toast('❌ El archivo no parece un backup válido.', 'achievement');
    }
  });

  /* --- reset --- */
  $('#set-reset', el).addEventListener('click', async () => {
    if (await confirmAsk('Esto borra hábitos, XP, diario, finanzas... TODO. No hay vuelta atrás (salvo que tengas un backup).', 'Borrar todo')) {
      await resetAll();
      location.reload();
    }
  });
}

/* ============================================================
   Recordatorio diario (notificaciones del navegador)
   ============================================================ */
let reminderTimer = null;

function scheduleReminder() {
  clearTimeout(reminderTimer);
  if (!state.settings.notifyEnabled) return;
  if (!('Notification' in window) || Notification.permission !== 'granted') return;

  const [h, m] = (state.settings.notifyTime || '20:00').split(':').map(Number);
  const now = new Date();
  const target = new Date();
  target.setHours(h, m, 0, 0);
  if (target <= now) target.setDate(target.getDate() + 1);

  reminderTimer = setTimeout(() => {
    const pending = habitsForToday().filter((hb) => !hb.history[todayKey()]).length;
    new Notification('🌱 Mi Centro de Vida', {
      body: pending > 0
        ? `Te quedan ${pending} hábito${pending > 1 ? 's' : ''} hoy. ¡Tu blob te espera! 💚`
        : '¡Completaste todo hoy! Tu blob está feliz 🎉',
    });
    scheduleReminder(); // re-programa para mañana
  }, target - now);
}

/* ============================================================
   Barra superior: tema, sonido, menú mobile
   ============================================================ */

function applyTheme() {
  document.documentElement.dataset.theme = state.settings.theme;
  $('#theme-toggle').textContent = state.settings.theme === 'dark' ? '☀️' : '🌙';
}

function bindTopbar() {
  $('#theme-toggle').addEventListener('click', () => {
    state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
    save();
    applyTheme();
    // Los gráficos toman colores del tema: redibujar la vista actual
    route();
  });

  const soundBtn = $('#sound-toggle');
  const paintSound = () => { soundBtn.textContent = state.settings.sound ? '🔊' : '🔇'; };
  paintSound();
  soundBtn.addEventListener('click', () => {
    state.settings.sound = !state.settings.sound;
    save();
    paintSound();
    toast(state.settings.sound ? '🔊 Sonidos activados' : '🔇 Sonidos silenciados');
  });

  const sidebar = $('#sidebar');
  const backdrop = $('#sidebar-backdrop');
  $('#nav-toggle').addEventListener('click', () => {
    sidebar.classList.toggle('open');
    backdrop.classList.toggle('show', sidebar.classList.contains('open'));
  });
  backdrop.addEventListener('click', () => {
    sidebar.classList.remove('open');
    backdrop.classList.remove('show');
  });
}

/* ============================================================
   ARRANQUE
   ============================================================ */

(async function init() {
  await initStorage();
  applyTheme();
  await requireAuth();

  $('#app').classList.remove('hidden');
  buildNav();
  initCharacter();
  initGamification();

  // Mini blob del sidebar, siempre visible
  mountBlob($('#mini-blob'), { mini: true });
  $('#mini-blob').addEventListener('click', () => { location.hash = '#/inicio'; });

  bindTopbar();
  initGoogleSync(); // Fase 2: OAuth + Calendar + Drive
  window.addEventListener('hashchange', route);
  route();
  scheduleReminder();
})();
