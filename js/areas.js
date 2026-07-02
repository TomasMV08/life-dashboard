/* ============================================================
   js/areas.js — Contenido específico de cada área de vida
   (además de sus hábitos, que renderiza habits.js):
   - Espiritual: reflexiones
   - Mental: lecturas/cursos con progreso + aprendizajes clave
   - Física: entrenamientos, sueño, hidratación y métricas
   La sección Económica completa vive en finance.js.
   ============================================================ */

import { state, save } from './storage.js';
import { $, esc, uid, todayKey, fmtDate, modal, confirmAsk, toast } from './ui.js';
import { addXP } from './evolution.js';
import { renderBodyChart } from './charts.js';

/* ============ ESPIRITUAL: Reflexiones ============ */

export function renderSpiritualExtras(el) {
  const items = [...state.reflections].sort((a, b) => b.date.localeCompare(a.date));
  el.innerHTML = `
    <div class="card">
      <div class="card-title"><h2>🕯️ Reflexiones</h2></div>
      <div style="display:flex;gap:0.5rem;margin-bottom:0.8rem">
        <input id="rf-text" type="text" placeholder="¿Qué te dejó pensando hoy?">
        <button class="btn small" id="rf-add">Guardar</button>
      </div>
      <div id="rf-list">
        ${items.slice(0, 10).map((r) => `
          <div style="display:flex;gap:0.5rem;padding:0.45rem 0;border-bottom:1px solid var(--border);font-size:0.88rem">
            <span style="color:var(--muted);flex-shrink:0">${fmtDate(r.date)}</span>
            <span style="flex:1">${esc(r.text)}</span>
            <button class="icon-btn" style="width:26px;height:26px;font-size:0.7rem" data-del="${r.id}">🗑️</button>
          </div>`).join('') || '<p class="empty-note">Todavía no escribiste reflexiones.</p>'}
      </div>
    </div>`;

  $('#rf-add', el).addEventListener('click', () => {
    const input = $('#rf-text', el);
    const text = input.value.trim();
    if (!text) return;
    state.reflections.push({ id: uid(), date: todayKey(), text });
    save();
    addXP('espiritual', 5, 'reflexión 🕯️');
    renderSpiritualExtras(el);
  });
  $('#rf-text', el).addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#rf-add', el).click(); });
  $('#rf-list', el).addEventListener('click', async (e) => {
    const del = e.target.closest('[data-del]');
    if (del && await confirmAsk('¿Borrar esta reflexión?')) {
      state.reflections = state.reflections.filter((r) => r.id !== del.dataset.del);
      save();
      renderSpiritualExtras(el);
    }
  });
}

/* ============ MENTAL: Lecturas/cursos + aprendizajes ============ */

export function renderMentalExtras(el) {
  const active = state.readings.filter((r) => !r.done);
  const finished = state.readings.filter((r) => r.done);
  const learnings = [...state.learnings].sort((a, b) => b.date.localeCompare(a.date));

  el.innerHTML = `
    <div class="grid-2">
      <div class="card">
        <div class="card-title"><h2>📚 Lecturas y cursos</h2><button class="btn small" id="rd-new">+ Agregar</button></div>
        <div id="rd-list">
          ${active.map(readingHTML).join('') || '<p class="empty-note">Nada en curso. ¡Empezá un libro o curso!</p>'}
          ${finished.length ? `<h3 style="margin-top:0.8rem">Terminados ✅</h3>${finished.map(readingHTML).join('')}` : ''}
        </div>
      </div>
      <div class="card">
        <div class="card-title"><h2>💡 Aprendizajes clave</h2></div>
        <div style="display:flex;gap:0.5rem;margin-bottom:0.8rem">
          <input id="lr-text" type="text" placeholder="¿Qué aprendiste hoy?">
          <button class="btn small" id="lr-add">Anotar</button>
        </div>
        <div id="lr-list">
          ${learnings.slice(0, 10).map((l) => `
            <div style="display:flex;gap:0.5rem;padding:0.45rem 0;border-bottom:1px solid var(--border);font-size:0.88rem">
              <span style="color:var(--muted);flex-shrink:0">${fmtDate(l.date)}</span>
              <span style="flex:1">${esc(l.text)}</span>
              <button class="icon-btn" style="width:26px;height:26px;font-size:0.7rem" data-del="${l.id}">🗑️</button>
            </div>`).join('') || '<p class="empty-note">Anotá tu primer aprendizaje 💡</p>'}
        </div>
      </div>
    </div>`;

  $('#rd-new', el).addEventListener('click', () => openReadingForm(null, () => renderMentalExtras(el)));
  $('#rd-list', el).addEventListener('click', (e) => {
    const plus = e.target.closest('[data-rd-plus]');
    if (plus) {
      const r = state.readings.find((x) => x.id === plus.dataset.rdPlus);
      const step = Math.max(1, Math.round(r.total * 0.05)); // avanza de a 5%
      r.progress = Math.min(r.total, r.progress + step);
      const finishedNow = !r.done && r.progress >= r.total;
      if (finishedNow) r.done = true;
      save();
      addXP('mental', 5, `avance en “${r.title.slice(0, 16)}”`);
      if (finishedNow) addXP('mental', 30, `¡“${r.title.slice(0, 16)}” terminado! 🎓`);
      renderMentalExtras(el);
      return;
    }
    const edit = e.target.closest('[data-rd-edit]');
    if (edit) {
      openReadingForm(state.readings.find((x) => x.id === edit.dataset.rdEdit), () => renderMentalExtras(el));
    }
  });

  $('#lr-add', el).addEventListener('click', () => {
    const input = $('#lr-text', el);
    const text = input.value.trim();
    if (!text) return;
    state.learnings.push({ id: uid(), date: todayKey(), text });
    save();
    addXP('mental', 5, 'aprendizaje 💡');
    renderMentalExtras(el);
  });
  $('#lr-text', el).addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#lr-add', el).click(); });
  $('#lr-list', el).addEventListener('click', async (e) => {
    const del = e.target.closest('[data-del]');
    if (del && await confirmAsk('¿Borrar este aprendizaje?')) {
      state.learnings = state.learnings.filter((l) => l.id !== del.dataset.del);
      save();
      renderMentalExtras(el);
    }
  });
}

function readingHTML(r) {
  const pct = r.total > 0 ? Math.min(100, Math.round((r.progress / r.total) * 100)) : 0;
  return `
    <div style="margin-bottom:0.8rem">
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.87rem;margin-bottom:0.25rem">
        <span>${r.kind === 'curso' ? '🎓' : '📖'} ${esc(r.title)}</span>
        <span style="display:flex;gap:0.25rem">
          ${r.done ? '' : `<button class="btn small ok" data-rd-plus="${r.id}" title="Avanzar 5%">+ Avance</button>`}
          <button class="icon-btn" style="width:26px;height:26px;font-size:0.7rem" data-rd-edit="${r.id}">✏️</button>
        </span>
      </div>
      <div class="progress"><div style="width:${pct}%;background:var(--c-mental)"></div></div>
      <div style="font-size:0.72rem;color:var(--muted);margin-top:0.2rem">${r.progress} / ${r.total} ${r.unit || 'páginas'} (${pct}%)</div>
    </div>`;
}

function openReadingForm(reading, onSaved) {
  const isNew = !reading;
  const r = reading || { title: '', kind: 'libro', total: 100, progress: 0, unit: 'páginas' };
  modal(isNew ? 'Nueva lectura / curso' : 'Editar', `
    <div class="form-row"><label>Título</label><input id="rdf-title" type="text" value="${esc(r.title)}"></div>
    <div class="form-cols">
      <div class="form-row"><label>Tipo</label>
        <select id="rdf-kind">
          <option value="libro" ${r.kind === 'libro' ? 'selected' : ''}>📖 Libro</option>
          <option value="curso" ${r.kind === 'curso' ? 'selected' : ''}>🎓 Curso</option>
        </select>
      </div>
      <div class="form-row"><label>Unidad</label>
        <select id="rdf-unit">
          <option value="páginas" ${r.unit === 'páginas' ? 'selected' : ''}>Páginas</option>
          <option value="capítulos" ${r.unit === 'capítulos' ? 'selected' : ''}>Capítulos</option>
          <option value="lecciones" ${r.unit === 'lecciones' ? 'selected' : ''}>Lecciones</option>
          <option value="%" ${r.unit === '%' ? 'selected' : ''}>%</option>
        </select>
      </div>
    </div>
    <div class="form-cols">
      <div class="form-row"><label>Total</label><input id="rdf-total" type="number" min="1" value="${r.total}"></div>
      <div class="form-row"><label>Progreso actual</label><input id="rdf-progress" type="number" min="0" value="${r.progress}"></div>
    </div>
    <div class="modal-actions">
      ${isNew ? '' : '<button class="btn danger" id="rdf-delete">Borrar</button>'}
      <button class="btn" id="rdf-save">Guardar</button>
    </div>`,
    (el, close) => {
      $('#rdf-save', el).addEventListener('click', () => {
        const title = $('#rdf-title', el).value.trim();
        const total = Number($('#rdf-total', el).value);
        if (!title || !total) return;
        const progress = Math.min(total, Number($('#rdf-progress', el).value) || 0);
        const data = {
          title, total, progress,
          kind: $('#rdf-kind', el).value,
          unit: $('#rdf-unit', el).value,
          done: progress >= total,
        };
        if (isNew) state.readings.push({ id: uid(), ...data });
        else Object.assign(reading, data);
        save();
        close();
        onSaved?.();
      });
      $('#rdf-delete', el)?.addEventListener('click', async () => {
        if (await confirmAsk('¿Borrar esta lectura?')) {
          state.readings = state.readings.filter((x) => x.id !== reading.id);
          save();
          close();
          onSaved?.();
        }
      });
    });
}

/* ============ FÍSICA: entrenos, sueño, agua, métricas ============ */

export function renderPhysicalExtras(el) {
  const today = todayKey();
  const water = state.water[today] || 0;
  const sleep = state.sleep[today] || '';
  const workouts = [...state.workouts].sort((a, b) => b.date.localeCompare(a.date));

  el.innerHTML = `
    <div class="grid-2">
      <div class="card">
        <div class="card-title"><h2>💧 Hidratación de hoy</h2></div>
        <div class="water-row" id="water-row">
          ${Array.from({ length: 8 }, (_, i) => `<button class="water-cup ${i < water ? 'full' : ''}" data-cup="${i + 1}">🥤</button>`).join('')}
          <span style="font-size:0.85rem;color:var(--muted);margin-left:0.5rem">${water}/8 vasos</span>
        </div>
      </div>
      <div class="card">
        <div class="card-title"><h2>😴 Sueño de anoche</h2></div>
        <div style="display:flex;gap:0.5rem;align-items:center">
          <input id="sleep-hours" type="number" min="0" max="24" step="0.5" value="${sleep}" placeholder="Horas" style="width:110px">
          <button class="btn small" id="sleep-save">Registrar</button>
          <span style="font-size:0.8rem;color:var(--muted)">${sleep ? (sleep >= 7 ? '¡Buen descanso! 😌' : 'Un poco corto 😪') : ''}</span>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-title"><h2>🏋️ Entrenamientos</h2><button class="btn small" id="wk-new">+ Registrar</button></div>
      <div id="wk-list">
        ${workouts.slice(0, 8).map((w) => `
          <div style="display:flex;gap:0.6rem;padding:0.45rem 0;border-bottom:1px solid var(--border);font-size:0.88rem;align-items:center">
            <span style="color:var(--muted);flex-shrink:0">${fmtDate(w.date)}</span>
            <b>${esc(w.type)}</b>
            <span>${w.minutes} min</span>
            <span style="flex:1;color:var(--muted)">${esc(w.notes || '')}</span>
            <button class="icon-btn" style="width:26px;height:26px;font-size:0.7rem" data-del="${w.id}">🗑️</button>
          </div>`).join('') || '<p class="empty-note">Registrá tu primer entrenamiento 💪</p>'}
      </div>
    </div>

    <div class="card">
      <div class="card-title"><h2>⚖️ Métricas corporales</h2><button class="btn small" id="bm-new">+ Registro</button></div>
      <div style="height:220px"><canvas id="bm-chart"></canvas></div>
    </div>`;

  renderBodyChart($('#bm-chart', el));

  /* --- agua --- */
  $('#water-row', el).addEventListener('click', (e) => {
    const cup = e.target.closest('[data-cup]');
    if (!cup) return;
    const n = Number(cup.dataset.cup);
    const prev = state.water[today] || 0;
    // Tocar el último vaso lleno lo vacía; si no, llena hasta ahí
    state.water[today] = (n === prev) ? n - 1 : n;
    save();
    if (state.water[today] >= 8 && prev < 8) {
      addXP('fisica', 5, 'hidratación completa 💧');
      toast('💧 ¡8 vasos! Hidratación completa', 'xp');
    }
    renderPhysicalExtras(el);
  });

  /* --- sueño --- */
  $('#sleep-save', el).addEventListener('click', () => {
    const hours = Number($('#sleep-hours', el).value);
    if (!hours || hours <= 0) return;
    const isFirst = !state.sleep[today];
    state.sleep[today] = hours;
    save();
    if (isFirst) addXP('fisica', 3, 'sueño registrado 😴');
    renderPhysicalExtras(el);
  });

  /* --- entrenamientos --- */
  $('#wk-new', el).addEventListener('click', () => {
    modal('Registrar entrenamiento', `
      <div class="form-cols">
        <div class="form-row"><label>Tipo</label><input id="wf-type" type="text" placeholder="Ej: Fuerza, correr, yoga" list="wf-types">
          <datalist id="wf-types"><option value="Fuerza"><option value="Cardio"><option value="Yoga"><option value="Caminata"><option value="Deporte"></datalist>
        </div>
        <div class="form-row"><label>Minutos</label><input id="wf-min" type="number" min="1" value="30"></div>
      </div>
      <div class="form-cols">
        <div class="form-row"><label>Fecha</label><input id="wf-date" type="date" value="${today}"></div>
        <div class="form-row"><label>Notas</label><input id="wf-notes" type="text" placeholder="Opcional"></div>
      </div>
      <div class="modal-actions"><button class="btn" id="wf-save">Guardar 💪</button></div>`,
      (m, close) => {
        $('#wf-save', m).addEventListener('click', () => {
          const type = $('#wf-type', m).value.trim();
          const minutes = Number($('#wf-min', m).value);
          if (!type || !minutes) return;
          state.workouts.push({
            id: uid(), type, minutes,
            date: $('#wf-date', m).value || today,
            notes: $('#wf-notes', m).value.trim(),
          });
          save();
          addXP('fisica', 12, `entrenamiento: ${type.slice(0, 14)} 🏋️`);
          close();
          renderPhysicalExtras(el);
        });
      });
  });
  $('#wk-list', el).addEventListener('click', async (e) => {
    const del = e.target.closest('[data-del]');
    if (del && await confirmAsk('¿Borrar este entrenamiento?')) {
      state.workouts = state.workouts.filter((w) => w.id !== del.dataset.del);
      save();
      renderPhysicalExtras(el);
    }
  });

  /* --- métricas corporales --- */
  $('#bm-new', el).addEventListener('click', () => {
    modal('Registro corporal', `
      <div class="form-cols">
        <div class="form-row"><label>Fecha</label><input id="bf-date" type="date" value="${today}"></div>
        <div class="form-row"><label>Peso (kg)</label><input id="bf-weight" type="number" min="1" step="0.1"></div>
      </div>
      <div class="form-row"><label>Nota (medidas, sensaciones...)</label><input id="bf-note" type="text"></div>
      <div class="modal-actions"><button class="btn" id="bf-save">Guardar</button></div>`,
      (m, close) => {
        $('#bf-save', m).addEventListener('click', () => {
          const weight = Number($('#bf-weight', m).value);
          if (!weight) return;
          state.bodyMetrics.push({
            id: uid(),
            date: $('#bf-date', m).value || today,
            weight,
            note: $('#bf-note', m).value.trim(),
          });
          save();
          addXP('fisica', 5, 'métricas al día ⚖️');
          close();
          renderPhysicalExtras(el);
        });
      });
  });
}
