/* ============================================================
   js/journal.js — Diario personal
   Entradas con fecha, ánimo (1-5) y etiquetas + calendario
   mensual para navegar. El ánimo de hoy matiza la expresión
   del blob (ver character.js).
   ============================================================ */

import { state, save } from './storage.js';
import { $, esc, uid, todayKey, dateKey, fmtDate, modal, confirmAsk } from './ui.js';
import { addXP } from './evolution.js';

const MOODS = ['😢', '😕', '😐', '🙂', '😄']; // 1..5
const XP_JOURNAL = 8; // por la primera entrada de cada día

let calMonth = null; // Date del mes visible en el calendario
let selectedDay = null;

export function renderJournalView(el) {
  calMonth ||= new Date();
  selectedDay ||= todayKey();

  el.innerHTML = `
    <h1>📔 Diario</h1>
    <div class="grid-2" style="margin-top:1rem">
      <div class="card">
        <div class="cal-header">
          <button class="icon-btn" id="cal-prev">◀</button>
          <h2 style="margin:0">${calMonth.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })}</h2>
          <button class="icon-btn" id="cal-next">▶</button>
        </div>
        <div class="cal-grid" id="cal-grid">${calendarHTML()}</div>
      </div>
      <div class="card" id="journal-day"></div>
    </div>`;

  $('#cal-prev', el).addEventListener('click', () => {
    calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1);
    renderJournalView(el);
  });
  $('#cal-next', el).addEventListener('click', () => {
    calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1);
    renderJournalView(el);
  });
  $('#cal-grid', el).addEventListener('click', (e) => {
    const day = e.target.closest('[data-date]');
    if (!day) return;
    selectedDay = day.dataset.date;
    renderJournalView(el);
  });

  renderDayPanel($('#journal-day', el), el);
}

/* ---------- Calendario mensual ---------- */

function calendarHTML() {
  const year = calMonth.getFullYear();
  const month = calMonth.getMonth();
  const firstDow = (new Date(year, month, 1).getDay() + 6) % 7; // lunes = 0
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = todayKey();

  let html = ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => `<div class="cal-dow">${d}</div>`).join('');
  for (let i = 0; i < firstDow; i++) html += '<div class="cal-day empty"></div>';

  for (let d = 1; d <= daysInMonth; d++) {
    const key = dateKey(new Date(year, month, d));
    const entries = state.journal.filter((j) => j.date === key);
    const mood = entries.length ? MOODS[(entries[entries.length - 1].mood || 3) - 1] : '';
    const classes = ['cal-day', key === today ? 'today' : '', key === selectedDay ? 'selected' : ''].filter(Boolean).join(' ');
    html += `<div class="${classes}" data-date="${key}">
      <span>${d}</span>${mood ? `<span class="cal-mood">${mood}</span>` : ''}
    </div>`;
  }
  return html;
}

/* ---------- Panel del día seleccionado ---------- */

function renderDayPanel(panel, viewEl) {
  const entries = state.journal.filter((j) => j.date === selectedDay);
  const isToday = selectedDay === todayKey();

  panel.innerHTML = `
    <div class="card-title">
      <h2>${isToday ? 'Hoy' : fmtDate(selectedDay)}</h2>
      <button class="btn small" id="jr-new">+ Nueva entrada</button>
    </div>
    ${entries.length === 0 ? `<p class="empty-note">${isToday ? '¿Cómo estuvo tu día? Escribí algo 💜' : 'Sin entradas este día.'}</p>` : ''}
    ${entries.map((entry) => `
      <div style="border-bottom:1px solid var(--border);padding:0.6rem 0" data-entry="${entry.id}">
        <div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:0.3rem">
          <span style="font-size:1.3rem">${MOODS[(entry.mood || 3) - 1]}</span>
          ${(entry.tags || []).map((t) => `<span class="chip">#${esc(t)}</span>`).join('')}
          <span style="margin-left:auto;display:flex;gap:0.25rem">
            <button class="icon-btn" style="width:28px;height:28px;font-size:0.75rem" data-edit="${entry.id}">✏️</button>
            <button class="icon-btn" style="width:28px;height:28px;font-size:0.75rem" data-del="${entry.id}">🗑️</button>
          </span>
        </div>
        <p style="font-size:0.9rem;white-space:pre-wrap">${esc(entry.text)}</p>
      </div>`).join('')}`;

  $('#jr-new', panel).addEventListener('click', () => openEntryForm(null, () => renderJournalView(viewEl)));

  panel.addEventListener('click', async (e) => {
    const editBtn = e.target.closest('[data-edit]');
    if (editBtn) {
      const entry = state.journal.find((j) => j.id === editBtn.dataset.edit);
      openEntryForm(entry, () => renderJournalView(viewEl));
      return;
    }
    const delBtn = e.target.closest('[data-del]');
    if (delBtn && await confirmAsk('¿Borrar esta entrada del diario?')) {
      state.journal = state.journal.filter((j) => j.id !== delBtn.dataset.del);
      save();
      renderJournalView(viewEl);
    }
  });
}

/* ---------- Alta / edición de entrada ---------- */

function openEntryForm(entry = null, onSaved) {
  const isNew = !entry;
  const j = entry || { date: selectedDay || todayKey(), mood: 3, tags: [], text: '' };

  modal(isNew ? 'Nueva entrada' : 'Editar entrada', `
    <div class="form-row">
      <label>¿Cómo te sentís?</label>
      <div class="mood-picker" id="jf-moods">
        ${MOODS.map((m, i) => `<button type="button" data-mood="${i + 1}" class="${j.mood === i + 1 ? 'sel' : ''}">${m}</button>`).join('')}
      </div>
    </div>
    <div class="form-row">
      <label>Fecha</label>
      <input id="jf-date" type="date" value="${j.date}">
    </div>
    <div class="form-row">
      <label>¿Qué pasó? ¿Qué sentiste?</label>
      <textarea id="jf-text" style="min-height:140px" placeholder="Escribí con libertad...">${esc(j.text)}</textarea>
    </div>
    <div class="form-row">
      <label>Etiquetas (separadas por coma)</label>
      <input id="jf-tags" type="text" value="${esc((j.tags || []).join(', '))}" placeholder="familia, trabajo, viaje">
    </div>
    <div class="modal-actions">
      <button class="btn" id="jf-save">${isNew ? 'Guardar entrada' : 'Guardar cambios'}</button>
    </div>`,
    (el, close) => {
      let mood = j.mood;
      $('#jf-moods', el).addEventListener('click', (e) => {
        const btn = e.target.closest('[data-mood]');
        if (!btn) return;
        mood = Number(btn.dataset.mood);
        el.querySelectorAll('#jf-moods button').forEach((b) => b.classList.toggle('sel', b === btn));
      });

      $('#jf-save', el).addEventListener('click', () => {
        const text = $('#jf-text', el).value.trim();
        if (!text) return;
        const date = $('#jf-date', el).value || todayKey();
        const tags = $('#jf-tags', el).value.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean);

        if (isNew) {
          // XP solo por la primera entrada del día (espiritual: autoconocimiento)
          const firstOfDay = !state.journal.some((x) => x.date === date);
          state.journal.push({ id: uid(), date, mood, tags, text });
          save();
          if (firstOfDay) addXP('espiritual', XP_JOURNAL, 'entrada de diario ✍️');
        } else {
          Object.assign(entry, { date, mood, tags, text });
          save();
        }
        selectedDay = date;
        close();
        onSaved?.();
      });
    });
}
