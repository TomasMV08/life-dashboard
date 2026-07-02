/* ============================================================
   js/habits.js — Hábitos, rachas y checklist diaria
   Cada hábito pertenece a un área (alimenta esa parte del blob)
   y puede colgar de una meta SMART ("por qué hago esto").
   ============================================================ */

import { state, save } from './storage.js';
import { bus, $, esc, uid, todayKey, modal, confirmAsk } from './ui.js';
import { addXP, AREAS, areaByKey } from './evolution.js';
import { isConnected as googleConnected, openEventModal } from './google-sync.js';

const XP_PER_HABIT = 10;
const STREAK_BONUS = 20; // bonus extra cada 7 días de racha

const DOW_LABELS = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

/* ---------- Lógica ---------- */

export function isScheduledOn(habit, date) {
  return (habit.days || []).includes(date.getDay());
}

/**
 * Racha actual: días programados consecutivos cumplidos,
 * terminando hoy (o ayer si hoy todavía no lo marcaste).
 * Los días NO programados no cortan la racha.
 */
export function habitStreak(habit) {
  if (!habit.days?.length) return 0;
  let streak = 0;
  const d = new Date();
  // Si hoy está programado y no está hecho, la racha se cuenta desde ayer
  if (isScheduledOn(habit, d) && !habit.history[todayKey()]) d.setDate(d.getDate() - 1);

  for (let i = 0; i < 400; i++) {
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (key < (habit.createdAt || '0')) break;
    if (isScheduledOn(habit, d)) {
      if (habit.history[key]) streak++;
      else break;
    }
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

/** Marca/desmarca un hábito para hoy, con XP y festejo de rachas. */
export function toggleHabit(id) {
  const habit = state.habits.find((h) => h.id === id);
  if (!habit) return;
  const key = todayKey();
  const area = areaByKey(habit.area);

  if (habit.history[key]) {
    // Desmarcar: se descuenta el XP para que no se pueda "farmear"
    delete habit.history[key];
    addXP(habit.area, -XP_PER_HABIT, '');
    save();
  } else {
    habit.history[key] = true;
    save();
    bus.emit('habit-done', { habit });
    addXP(habit.area, XP_PER_HABIT, 'hábito');

    const streak = habitStreak(habit);
    // Registrar la mejor racha histórica (para logros)
    if (streak > (state.meta.bestStreakEver || 0)) {
      state.meta.bestStreakEver = streak;
      save();
    }
    // Cada 7 días seguidos: bonus + celebración del blob
    if (streak > 0 && streak % 7 === 0) {
      addXP(habit.area, STREAK_BONUS, `racha ${streak}d 🔥`);
      bus.emit('streak-milestone', { habit: habit.name, streak });
    }
  }
}

export function habitsForToday() {
  const dow = new Date().getDay();
  return state.habits.filter((h) => (h.days || []).includes(dow));
}

/* ---------- UI: fila de hábito ---------- */

function goalChipHTML(goalId) {
  const goal = state.goals.find((g) => g.id === goalId);
  if (!goal) return '';
  return `<span class="chip goal-chip" title="Por qué: ${esc(goal.why || goal.title)}">🎯 ${esc(goal.title)}</span>`;
}

export function habitRowHTML(habit, { showArea = true } = {}) {
  const done = !!habit.history[todayKey()];
  const streak = habitStreak(habit);
  const area = areaByKey(habit.area);
  const scheduledToday = (habit.days || []).includes(new Date().getDay());
  return `
    <div class="habit-item" data-id="${habit.id}">
      <button class="habit-check ${done ? 'done' : ''}" data-habit="${habit.id}"
              title="${done ? 'Desmarcar' : 'Completar'}" ${scheduledToday ? '' : 'disabled style="opacity:0.3"'}>
        ${done ? '✓' : (habit.icon || '·')}
      </button>
      <div class="habit-name ${done ? 'done' : ''}">
        ${esc(habit.name)}
        ${habit.goalId ? `<div class="habit-why">${goalChipHTML(habit.goalId)}</div>` : ''}
      </div>
      <div class="habit-meta">
        ${streak > 0 ? `<span class="streak-flame" title="Racha">🔥${streak}</span>` : ''}
        ${showArea ? `<span class="chip area-${habit.area}">${area.emoji}</span>` : ''}
        <button class="icon-btn small habit-edit" data-edit="${habit.id}" title="Editar" style="width:30px;height:30px;font-size:0.8rem">✏️</button>
      </div>
    </div>`;
}

/** Engancha los clicks de una lista de hábitos ya renderizada. */
export function bindHabitList(container, rerender) {
  container.addEventListener('click', (e) => {
    const checkBtn = e.target.closest('[data-habit]');
    if (checkBtn) {
      toggleHabit(checkBtn.dataset.habit);
      rerender?.();
      return;
    }
    const editBtn = e.target.closest('[data-edit]');
    if (editBtn) {
      const habit = state.habits.find((h) => h.id === editBtn.dataset.edit);
      openHabitForm(habit, rerender);
    }
  });
}

/* ---------- UI: checklist de hoy (para el dashboard) ---------- */

export function todayChecklistHTML() {
  const habits = habitsForToday();
  if (habits.length === 0) {
    return `<p class="empty-note">No hay hábitos programados para hoy. ¡Creá uno!</p>`;
  }
  const done = habits.filter((h) => h.history[todayKey()]).length;
  return `
    <div style="margin-bottom:0.6rem">
      <div class="progress"><div style="width:${Math.round((done / habits.length) * 100)}%"></div></div>
      <div style="font-size:0.78rem;color:var(--muted);margin-top:0.25rem">${done} de ${habits.length} completados</div>
    </div>
    ${habits.map((h) => habitRowHTML(h)).join('')}`;
}

/* ---------- UI: formulario de alta/edición ---------- */

export function openHabitForm(habit = null, onSaved) {
  // Un objeto sin id es solo un "prefill" (ej: crear desde una página de área)
  const isNew = !habit || !habit.id;
  const h = habit || { name: '', area: 'espiritual', icon: '✨', days: [0, 1, 2, 3, 4, 5, 6], goalId: null };
  const icons = ['✨', '🧘', '🙏', '📖', '📚', '🏃', '💧', '🥗', '😴', '🧾', '💰', '✍️', '🎯', '🎨'];

  modal(isNew ? 'Nuevo hábito' : 'Editar hábito', `
    <div class="form-row">
      <label>Nombre</label>
      <input id="hf-name" type="text" value="${esc(h.name)}" placeholder="Ej: Meditar 10 minutos">
    </div>
    <div class="form-cols">
      <div class="form-row">
        <label>Área de vida</label>
        <select id="hf-area">
          ${AREAS.map((a) => `<option value="${a.key}" ${a.key === h.area ? 'selected' : ''}>${a.emoji} ${a.name}</option>`).join('')}
        </select>
      </div>
      <div class="form-row">
        <label>Meta asociada (el "por qué")</label>
        <select id="hf-goal">
          <option value="">— Sin meta —</option>
          ${state.goals.filter((g) => !g.done).map((g) => `<option value="${g.id}" ${g.id === h.goalId ? 'selected' : ''}>${esc(g.title)}</option>`).join('')}
        </select>
      </div>
    </div>
    <div class="form-row">
      <label>Ícono</label>
      <div class="icon-row" id="hf-icons">
        ${icons.map((i) => `<button type="button" data-icon="${i}" class="${i === h.icon ? 'sel' : ''}">${i}</button>`).join('')}
      </div>
    </div>
    <div class="form-row">
      <label>Días de la semana</label>
      <div class="icon-row" id="hf-days">
        ${DOW_LABELS.map((label, i) => `<button type="button" data-day="${i}" class="${h.days.includes(i) ? 'sel' : ''}">${label}</button>`).join('')}
      </div>
    </div>
    <div class="modal-actions">
      ${googleConnected() ? '<button class="btn ghost" id="hf-gcal" title="Crear un recordatorio semanal en Google Calendar">📅 Calendar</button>' : ''}
      ${isNew ? '' : '<button class="btn danger" id="hf-delete">Borrar</button>'}
      <button class="btn" id="hf-save">${isNew ? 'Crear hábito' : 'Guardar'}</button>
    </div>`,
    (el, close) => {
      let icon = h.icon;
      const days = new Set(h.days);

      $('#hf-icons', el).addEventListener('click', (e) => {
        const btn = e.target.closest('[data-icon]');
        if (!btn) return;
        icon = btn.dataset.icon;
        el.querySelectorAll('#hf-icons button').forEach((b) => b.classList.toggle('sel', b === btn));
      });
      $('#hf-days', el).addEventListener('click', (e) => {
        const btn = e.target.closest('[data-day]');
        if (!btn) return;
        const d = Number(btn.dataset.day);
        days.has(d) ? days.delete(d) : days.add(d);
        btn.classList.toggle('sel');
      });

      $('#hf-save', el).addEventListener('click', () => {
        const name = $('#hf-name', el).value.trim();
        if (!name) return;
        if (days.size === 0) days.add(new Date().getDay());
        const data = {
          name,
          area: $('#hf-area', el).value,
          goalId: $('#hf-goal', el).value || null,
          icon,
          days: [...days].sort(),
        };
        if (isNew) {
          state.habits.push({ id: uid(), history: {}, createdAt: todayKey(), ...data });
        } else {
          Object.assign(habit, data);
        }
        save();
        close();
        onSaved?.();
      });

      // Fase 2: recordatorio semanal en Google Calendar con los días elegidos
      $('#hf-gcal', el)?.addEventListener('click', () => {
        const name = $('#hf-name', el).value.trim() || h.name || 'Mi hábito';
        openEventModal({
          summary: `${icon} ${name}`,
          description: 'Recordatorio de hábito — Mi Centro de Vida',
          date: todayKey(),
          time: '08:00',
          recurrenceDays: [...days].sort(),
        });
      });

      $('#hf-delete', el)?.addEventListener('click', async () => {
        if (await confirmAsk(`¿Borrar el hábito “${esc(habit.name)}” y su historial?`)) {
          state.habits = state.habits.filter((x) => x.id !== habit.id);
          save();
          close();
          onSaved?.();
        }
      });
    });
}
