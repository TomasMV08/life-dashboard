/* ============================================================
   js/projects.js — Proyectos personales en kanban
   Columnas: ideas / en curso / completado.
   Cada proyecto tiene hitos; completar un hito da XP al área,
   completar el proyecto da un bonus grande.
   ============================================================ */

import { state, save } from './storage.js';
import { bus, $, esc, uid, todayKey, fmtDate, daysBetween, modal, confirmAsk } from './ui.js';
import { addXP, AREAS, areaByKey } from './evolution.js';
import { isConnected as googleConnected, openEventModal } from './google-sync.js';

const XP_MILESTONE = 15;
const XP_PROJECT_DONE = 40;

const COLUMNS = [
  { key: 'idea', label: '💡 Ideas' },
  { key: 'doing', label: '🚧 En curso' },
  { key: 'done', label: '✅ Completado' },
];

/** % de avance según hitos completados. */
export function projectProgress(p) {
  if (!p.milestones?.length) return p.status === 'done' ? 100 : 0;
  const done = p.milestones.filter((m) => m.done).length;
  return Math.round((done / p.milestones.length) * 100);
}

function moveProject(id, status) {
  const p = state.projects.find((x) => x.id === id);
  if (!p || p.status === status) return;
  const wasDone = p.status === 'done';
  p.status = status;
  save();
  // Completar el proyecto da bonus (solo la primera vez)
  if (status === 'done' && !wasDone && !p.rewarded) {
    p.rewarded = true;
    save();
    addXP(p.area, XP_PROJECT_DONE, `proyecto “${p.title.slice(0, 18)}” 🚀`);
  }
}

/* ---------- Vista kanban ---------- */

export function renderProjectsView(el) {
  el.innerHTML = `
    <h1>📋 Proyectos</h1>
    <p style="color:var(--muted);font-size:0.9rem;margin-bottom:1rem">
      Arrastrá las tarjetas entre columnas (o usá las flechas). Completar hitos alimenta a tu blob.
    </p>
    <div class="toolbar"><button class="btn" id="proj-new">+ Nuevo proyecto</button></div>
    <div class="kanban" id="kanban">
      ${COLUMNS.map((col) => `
        <div class="kanban-col" data-col="${col.key}">
          <h3>${col.label} <span style="color:var(--muted)">${state.projects.filter((p) => p.status === col.key).length}</span></h3>
          ${state.projects.filter((p) => p.status === col.key).map(projectCardHTML).join('')}
        </div>`).join('')}
    </div>`;

  $('#proj-new', el).addEventListener('click', () => openProjectForm(null, () => renderProjectsView(el)));

  const kanban = $('#kanban', el);

  // Click: abrir detalle o mover con flechas
  kanban.addEventListener('click', (e) => {
    const arrow = e.target.closest('[data-move]');
    if (arrow) {
      e.stopPropagation();
      moveProject(arrow.dataset.id, arrow.dataset.move);
      renderProjectsView(el);
      return;
    }
    const card = e.target.closest('.project-card');
    if (card) {
      const p = state.projects.find((x) => x.id === card.dataset.id);
      if (p) openProjectDetail(p, () => renderProjectsView(el));
    }
  });

  // Drag & drop HTML5
  kanban.addEventListener('dragstart', (e) => {
    const card = e.target.closest('.project-card');
    if (!card) return;
    e.dataTransfer.setData('text/plain', card.dataset.id);
    card.classList.add('dragging');
  });
  kanban.addEventListener('dragend', (e) => {
    e.target.closest('.project-card')?.classList.remove('dragging');
  });
  kanban.addEventListener('dragover', (e) => {
    const col = e.target.closest('.kanban-col');
    if (col) { e.preventDefault(); col.classList.add('drag-over'); }
  });
  kanban.addEventListener('dragleave', (e) => {
    e.target.closest('.kanban-col')?.classList.remove('drag-over');
  });
  kanban.addEventListener('drop', (e) => {
    const col = e.target.closest('.kanban-col');
    if (!col) return;
    e.preventDefault();
    moveProject(e.dataTransfer.getData('text/plain'), col.dataset.col);
    renderProjectsView(el);
  });
}

function deadlineChip(p) {
  if (!p.deadline || p.status === 'done') return '';
  const days = daysBetween(todayKey(), p.deadline);
  const cls = days < 0 ? 'late' : days <= 5 ? 'soon' : '';
  const label = days < 0 ? `venció hace ${-days}d` : days === 0 ? '¡vence hoy!' : `faltan ${days}d`;
  return `<span class="pc-deadline ${cls}">📅 ${fmtDate(p.deadline)} · ${label}</span>`;
}

function projectCardHTML(p) {
  const area = areaByKey(p.area);
  const progress = projectProgress(p);
  const colIdx = COLUMNS.findIndex((c) => c.key === p.status);
  return `
    <div class="project-card" draggable="true" data-id="${p.id}">
      <div class="pc-title">${esc(p.title)}</div>
      <div class="progress"><div style="width:${progress}%;background:var(${area.cssVar})"></div></div>
      <div class="pc-foot">
        <span class="chip area-${p.area}">${area.emoji}</span>
        <span style="font-size:0.72rem;color:var(--muted)">${progress}% · ${p.milestones?.filter((m) => m.done).length || 0}/${p.milestones?.length || 0} hitos</span>
        ${deadlineChip(p)}
        <span style="margin-left:auto;display:flex;gap:2px">
          ${colIdx > 0 ? `<button class="icon-btn" style="width:26px;height:26px;font-size:0.7rem" data-move="${COLUMNS[colIdx - 1].key}" data-id="${p.id}" title="Mover a ${COLUMNS[colIdx - 1].label}">◀</button>` : ''}
          ${colIdx < 2 ? `<button class="icon-btn" style="width:26px;height:26px;font-size:0.7rem" data-move="${COLUMNS[colIdx + 1].key}" data-id="${p.id}" title="Mover a ${COLUMNS[colIdx + 1].label}">▶</button>` : ''}
        </span>
      </div>
    </div>`;
}

/* ---------- Detalle: hitos ---------- */

function openProjectDetail(p, onChanged) {
  const goal = state.goals.find((g) => g.id === p.goalId);
  const area = areaByKey(p.area);

  const { close } = modal(`${area.emoji} ${esc(p.title)}`, '', () => {});
  const render = () => {
    const progress = projectProgress(p);
    const bodyEl = $('.modal-body', document);
    bodyEl.innerHTML = `
      ${goal ? `<p style="font-size:0.85rem;margin-bottom:0.6rem"><span class="chip goal-chip">🎯 ${esc(goal.title)}</span> ${goal.why ? `<span style="color:var(--muted)">· ${esc(goal.why)}</span>` : ''}</p>` : ''}
      ${p.description ? `<p style="font-size:0.9rem;margin-bottom:0.8rem">${esc(p.description)}</p>` : ''}
      <div class="progress big" style="margin-bottom:0.4rem"><div style="width:${progress}%;background:var(${area.cssVar})"></div></div>
      <p style="font-size:0.8rem;color:var(--muted);margin-bottom:0.8rem">${progress}% completado ${p.deadline ? `· vence ${fmtDate(p.deadline)}` : ''}</p>
      <h3>Hitos</h3>
      <div id="pd-milestones">
        ${(p.milestones || []).map((m) => `
          <div class="habit-item">
            <button class="habit-check ${m.done ? 'done' : ''}" data-ms="${m.id}">${m.done ? '✓' : '○'}</button>
            <div class="habit-name ${m.done ? 'done' : ''}">${esc(m.title)}</div>
            <button class="icon-btn" style="width:28px;height:28px;font-size:0.75rem" data-ms-del="${m.id}">🗑️</button>
          </div>`).join('') || '<p class="empty-note">Sin hitos todavía.</p>'}
      </div>
      <div style="display:flex;gap:0.5rem;margin-top:0.6rem">
        <input id="pd-new-ms" type="text" placeholder="Nuevo hito...">
        <button class="btn small" id="pd-add-ms">Agregar</button>
      </div>
      <div class="modal-actions">
        ${googleConnected() ? '<button class="btn ghost" id="pd-gcal" title="Crear un evento en tu Google Calendar">📅 Agendar</button>' : ''}
        <button class="btn ghost" id="pd-edit">✏️ Editar proyecto</button>
      </div>`;

    $('#pd-add-ms', bodyEl).addEventListener('click', () => {
      const input = $('#pd-new-ms', bodyEl);
      const title = input.value.trim();
      if (!title) return;
      (p.milestones ||= []).push({ id: uid(), title, done: false });
      save();
      render();
    });
    $('#pd-new-ms', bodyEl).addEventListener('keydown', (e) => {
      if (e.key === 'Enter') $('#pd-add-ms', bodyEl).click();
    });

    $('#pd-milestones', bodyEl).addEventListener('click', (e) => {
      const toggle = e.target.closest('[data-ms]');
      if (toggle) {
        const m = p.milestones.find((x) => x.id === toggle.dataset.ms);
        m.done = !m.done;
        save();
        if (m.done) addXP(p.area, XP_MILESTONE, 'hito completado');
        else addXP(p.area, -XP_MILESTONE, '');
        render();
        return;
      }
      const del = e.target.closest('[data-ms-del]');
      if (del) {
        p.milestones = p.milestones.filter((x) => x.id !== del.dataset.msDel);
        save();
        render();
      }
    });

    $('#pd-edit', bodyEl).addEventListener('click', () => {
      close();
      openProjectForm(p, onChanged);
    });

    // Fase 2: agendar el proyecto en Google Calendar
    $('#pd-gcal', bodyEl)?.addEventListener('click', () => {
      openEventModal({
        summary: `📋 ${p.title}`,
        description: p.description || `Proyecto de Mi Centro de Vida (${area.name})`,
        date: p.deadline || todayKey(),
      });
    });
  };
  render();
  // Al cerrar el modal con la X o el fondo, refrescar el kanban
  const backdrop = $('.modal-backdrop', document);
  backdrop?.addEventListener('click', (e) => { if (e.target === backdrop) onChanged?.(); });
}

/* ---------- Alta / edición ---------- */

export function openProjectForm(project = null, onSaved) {
  const isNew = !project;
  const p = project || { title: '', description: '', area: 'mental', status: 'idea', goalId: null, deadline: '' };

  modal(isNew ? 'Nuevo proyecto' : 'Editar proyecto', `
    <div class="form-row">
      <label>Título</label>
      <input id="pf-title" type="text" value="${esc(p.title)}" placeholder="Ej: Armar mi portfolio">
    </div>
    <div class="form-row">
      <label>Descripción</label>
      <textarea id="pf-desc" placeholder="¿De qué se trata?">${esc(p.description || '')}</textarea>
    </div>
    <div class="form-cols">
      <div class="form-row">
        <label>Área</label>
        <select id="pf-area">
          ${AREAS.map((a) => `<option value="${a.key}" ${a.key === p.area ? 'selected' : ''}>${a.emoji} ${a.name}</option>`).join('')}
        </select>
      </div>
      <div class="form-row">
        <label>Fecha límite</label>
        <input id="pf-deadline" type="date" value="${p.deadline || ''}">
      </div>
    </div>
    <div class="form-row">
      <label>Meta asociada</label>
      <select id="pf-goal">
        <option value="">— Sin meta —</option>
        ${state.goals.filter((g) => !g.done).map((g) => `<option value="${g.id}" ${g.id === p.goalId ? 'selected' : ''}>${esc(g.title)}</option>`).join('')}
      </select>
    </div>
    <div class="modal-actions">
      ${isNew ? '' : '<button class="btn danger" id="pf-delete">Borrar</button>'}
      <button class="btn" id="pf-save">${isNew ? 'Crear proyecto' : 'Guardar'}</button>
    </div>`,
    (el, close) => {
      $('#pf-save', el).addEventListener('click', () => {
        const title = $('#pf-title', el).value.trim();
        if (!title) return;
        const data = {
          title,
          description: $('#pf-desc', el).value.trim(),
          area: $('#pf-area', el).value,
          deadline: $('#pf-deadline', el).value || '',
          goalId: $('#pf-goal', el).value || null,
        };
        if (isNew) {
          state.projects.push({ id: uid(), status: 'idea', milestones: [], rewarded: false, createdAt: todayKey(), ...data });
        } else {
          Object.assign(project, data);
        }
        save();
        close();
        onSaved?.();
      });
      $('#pf-delete', el)?.addEventListener('click', async () => {
        if (await confirmAsk(`¿Borrar el proyecto “${esc(project.title)}”?`)) {
          state.projects = state.projects.filter((x) => x.id !== project.id);
          save();
          close();
          onSaved?.();
        }
      });
    });
}

/* ---------- Widget para el dashboard ---------- */

export function activeProjectsHTML() {
  const active = state.projects.filter((p) => p.status === 'doing');
  if (!active.length) return '<p class="empty-note">No hay proyectos en curso.</p>';
  return active.slice(0, 4).map((p) => {
    const area = areaByKey(p.area);
    const progress = projectProgress(p);
    return `
      <div style="margin-bottom:0.7rem">
        <div style="display:flex;justify-content:space-between;font-size:0.85rem;margin-bottom:0.25rem">
          <span>${area.emoji} ${esc(p.title)}</span><b>${progress}%</b>
        </div>
        <div class="progress"><div style="width:${progress}%;background:var(${area.cssVar})"></div></div>
      </div>`;
  }).join('');
}

/** Próximos vencimientos (proyectos y metas) para el dashboard. */
export function upcomingHTML() {
  const items = [];
  for (const p of state.projects) {
    if (p.deadline && p.status !== 'done') items.push({ date: p.deadline, label: `📋 ${p.title}` });
  }
  for (const g of state.goals) {
    if (g.deadline && !g.done) items.push({ date: g.deadline, label: `🎯 ${g.title}` });
  }
  items.sort((a, b) => a.date.localeCompare(b.date));
  if (!items.length) return '<p class="empty-note">Nada en el horizonte. En la Fase 2 acá también verás tu Google Calendar.</p>';
  return items.slice(0, 5).map((i) => {
    const days = daysBetween(todayKey(), i.date);
    const urgency = days < 0 ? 'style="color:var(--bad)"' : days <= 5 ? 'style="color:var(--warn)"' : '';
    return `<div style="display:flex;justify-content:space-between;font-size:0.86rem;padding:0.3rem 0" ${urgency}>
      <span>${esc(i.label)}</span><b>${days < 0 ? '¡vencido!' : days === 0 ? 'hoy' : `en ${days}d`}</b>
    </div>`;
  }).join('');
}
