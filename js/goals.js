/* ============================================================
   js/goals.js — Metas SMART
   Cada meta define el "por qué" que se muestra en las tarjetas
   de hábitos y proyectos que cuelgan de ella.
   ============================================================ */

import { state, save } from './storage.js';
import { $, esc, uid, todayKey, fmtDate, modal, confirmAsk } from './ui.js';
import { addXP, AREAS, areaByKey } from './evolution.js';

const XP_GOAL_DONE = 50;

/** Cuántos hábitos y proyectos cuelgan de una meta. */
function goalLinks(goalId) {
  return {
    habits: state.habits.filter((h) => h.goalId === goalId),
    projects: state.projects.filter((p) => p.goalId === goalId),
  };
}

/* ---------- Vista principal de metas ---------- */

export function renderGoalsView(el) {
  const active = state.goals.filter((g) => !g.done);
  const done = state.goals.filter((g) => g.done);

  el.innerHTML = `
    <h1>🎯 Metas SMART</h1>
    <p style="color:var(--muted);font-size:0.9rem;margin-bottom:1rem">
      Tus metas mayores. Colgá hábitos y proyectos de cada una para no perder de vista el <i>por qué</i>.
    </p>
    <div class="toolbar"><button class="btn" id="goal-new">+ Nueva meta</button></div>
    <div id="goals-list">
      ${active.length === 0 && done.length === 0 ? '<p class="empty-note">Todavía no hay metas. ¡Definí la primera!</p>' : ''}
      ${active.map(goalCardHTML).join('')}
      ${done.length ? `<h2 style="margin-top:1.5rem">✅ Cumplidas</h2>${done.map(goalCardHTML).join('')}` : ''}
    </div>`;

  $('#goal-new', el).addEventListener('click', () => openGoalForm(null, () => renderGoalsView(el)));

  // El listener vive en #goals-list, que se recrea en cada render:
  // no se acumulan handlers viejos.
  $('#goals-list', el).addEventListener('click', (e) => {
    const editBtn = e.target.closest('[data-goal-edit]');
    if (editBtn) {
      const goal = state.goals.find((g) => g.id === editBtn.dataset.goalEdit);
      openGoalForm(goal, () => renderGoalsView(el));
      return;
    }
    const doneBtn = e.target.closest('[data-goal-done]');
    if (doneBtn) {
      const goal = state.goals.find((g) => g.id === doneBtn.dataset.goalDone);
      if (goal && !goal.done) {
        goal.done = true;
        goal.doneAt = todayKey();
        save();
        addXP(goal.area, XP_GOAL_DONE, 'meta cumplida 🎯');
      }
      renderGoalsView(el);
    }
  });
}

function goalCardHTML(goal) {
  const area = areaByKey(goal.area);
  const links = goalLinks(goal.id);
  const overdue = !goal.done && goal.deadline && goal.deadline < todayKey();
  return `
    <div class="card" style="border-left:4px solid var(${area.cssVar})">
      <div class="card-title">
        <h2 style="${goal.done ? 'text-decoration:line-through;opacity:0.6' : ''}">${esc(goal.title)}</h2>
        <div style="display:flex;gap:0.4rem;flex-shrink:0">
          ${goal.done ? '' : `<button class="btn small ok" data-goal-done="${goal.id}">✓ Cumplida</button>`}
          <button class="btn small ghost" data-goal-edit="${goal.id}">✏️</button>
        </div>
      </div>
      ${goal.why ? `<p style="font-size:0.88rem;margin-bottom:0.5rem"><b>Por qué:</b> ${esc(goal.why)}</p>` : ''}
      ${goal.measure ? `<p style="font-size:0.85rem;color:var(--muted);margin-bottom:0.5rem"><b>Cómo lo mido:</b> ${esc(goal.measure)}</p>` : ''}
      <div style="display:flex;gap:0.4rem;flex-wrap:wrap;align-items:center">
        <span class="chip area-${goal.area}">${area.emoji} ${area.name}</span>
        ${goal.deadline ? `<span class="chip" style="${overdue ? 'color:var(--bad)' : ''}">📅 ${fmtDate(goal.deadline)}${overdue ? ' ⚠️ vencida' : ''}</span>` : ''}
        ${links.habits.length ? `<span class="chip">🔁 ${links.habits.length} hábito${links.habits.length > 1 ? 's' : ''}</span>` : ''}
        ${links.projects.length ? `<span class="chip">📋 ${links.projects.length} proyecto${links.projects.length > 1 ? 's' : ''}</span>` : ''}
      </div>
    </div>`;
}

/* ---------- Formulario SMART ---------- */

export function openGoalForm(goal = null, onSaved) {
  const isNew = !goal;
  const g = goal || { title: '', area: 'espiritual', why: '', measure: '', deadline: '' };

  modal(isNew ? 'Nueva meta SMART' : 'Editar meta', `
    <div class="form-row">
      <label>Meta (específica y alcanzable)</label>
      <input id="gf-title" type="text" value="${esc(g.title)}" placeholder="Ej: Correr 5K sin parar">
    </div>
    <div class="form-row">
      <label>¿Por qué la quiero? (relevante — se muestra en hábitos y proyectos)</label>
      <textarea id="gf-why" placeholder="Ej: Quiero tener energía para...">${esc(g.why)}</textarea>
    </div>
    <div class="form-row">
      <label>¿Cómo mido el avance? (medible)</label>
      <input id="gf-measure" type="text" value="${esc(g.measure)}" placeholder="Ej: km corridos por semana">
    </div>
    <div class="form-cols">
      <div class="form-row">
        <label>Área</label>
        <select id="gf-area">
          ${AREAS.map((a) => `<option value="${a.key}" ${a.key === g.area ? 'selected' : ''}>${a.emoji} ${a.name}</option>`).join('')}
        </select>
      </div>
      <div class="form-row">
        <label>Fecha límite (con plazo)</label>
        <input id="gf-deadline" type="date" value="${g.deadline || ''}">
      </div>
    </div>
    <div class="modal-actions">
      ${isNew ? '' : '<button class="btn danger" id="gf-delete">Borrar</button>'}
      <button class="btn" id="gf-save">${isNew ? 'Crear meta' : 'Guardar'}</button>
    </div>`,
    (el, close) => {
      $('#gf-save', el).addEventListener('click', () => {
        const title = $('#gf-title', el).value.trim();
        if (!title) return;
        const data = {
          title,
          why: $('#gf-why', el).value.trim(),
          measure: $('#gf-measure', el).value.trim(),
          area: $('#gf-area', el).value,
          deadline: $('#gf-deadline', el).value || '',
        };
        if (isNew) state.goals.push({ id: uid(), done: false, createdAt: todayKey(), ...data });
        else Object.assign(goal, data);
        save();
        close();
        onSaved?.();
      });

      $('#gf-delete', el)?.addEventListener('click', async () => {
        if (await confirmAsk('¿Borrar esta meta? Los hábitos y proyectos asociados quedan sueltos (no se borran).')) {
          state.habits.forEach((h) => { if (h.goalId === goal.id) h.goalId = null; });
          state.projects.forEach((p) => { if (p.goalId === goal.id) p.goalId = null; });
          state.goals = state.goals.filter((x) => x.id !== goal.id);
          save();
          close();
          onSaved?.();
        }
      });
    });
}
