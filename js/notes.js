/* ============================================================
   js/notes.js — Notas rápidas con categorías y búsqueda
   ============================================================ */

import { state, save } from './storage.js';
import { $, esc, uid, todayKey, fmtDate, modal, confirmAsk } from './ui.js';

let searchTerm = '';
let filterCat = '';

function allCategories() {
  return [...new Set(state.notes.map((n) => n.category).filter(Boolean))].sort();
}

export function renderNotesView(el) {
  const cats = allCategories();
  const filtered = state.notes
    .filter((n) => !filterCat || n.category === filterCat)
    .filter((n) => {
      if (!searchTerm) return true;
      const q = searchTerm.toLowerCase();
      return n.title.toLowerCase().includes(q) || n.text.toLowerCase().includes(q);
    })
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

  el.innerHTML = `
    <h1>🗒️ Notas</h1>
    <div class="toolbar" style="margin-top:1rem">
      <input id="nt-search" type="search" placeholder="🔍 Buscar en notas..." value="${esc(searchTerm)}">
      <select id="nt-cat">
        <option value="">Todas las categorías</option>
        ${cats.map((c) => `<option value="${esc(c)}" ${c === filterCat ? 'selected' : ''}>${esc(c)}</option>`).join('')}
      </select>
      <button class="btn" id="nt-new">+ Nueva nota</button>
    </div>
    <div class="grid-2" id="nt-list">
      ${filtered.length === 0 ? '<p class="empty-note">No hay notas que coincidan.</p>' : ''}
      ${filtered.map((n) => `
        <div class="card note-card" data-id="${n.id}">
          <div class="card-title">
            <h3 style="margin:0">${esc(n.title)}</h3>
            ${n.category ? `<span class="chip">${esc(n.category)}</span>` : ''}
          </div>
          <div class="note-text">${esc(n.text)}</div>
          <div style="font-size:0.7rem;color:var(--muted);margin-top:0.5rem">Actualizada: ${fmtDate(n.updatedAt)}</div>
        </div>`).join('')}
    </div>`;

  $('#nt-search', el).addEventListener('input', (e) => {
    searchTerm = e.target.value;
    // Re-renderizar solo la lista conservando el foco del buscador
    renderNotesView(el);
    const input = $('#nt-search', el);
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  });
  $('#nt-cat', el).addEventListener('change', (e) => {
    filterCat = e.target.value;
    renderNotesView(el);
  });
  $('#nt-new', el).addEventListener('click', () => openNoteForm(null, () => renderNotesView(el)));
  $('#nt-list', el).addEventListener('click', (e) => {
    const card = e.target.closest('.note-card');
    if (!card) return;
    const note = state.notes.find((n) => n.id === card.dataset.id);
    if (note) openNoteForm(note, () => renderNotesView(el));
  });
}

function openNoteForm(note = null, onSaved) {
  const isNew = !note;
  const n = note || { title: '', category: '', text: '' };

  modal(isNew ? 'Nueva nota' : 'Editar nota', `
    <div class="form-row">
      <label>Título</label>
      <input id="nf-title" type="text" value="${esc(n.title)}">
    </div>
    <div class="form-row">
      <label>Categoría</label>
      <input id="nf-cat" type="text" value="${esc(n.category)}" list="nf-cats" placeholder="Ej: Ideas, Recetas, Trabajo...">
      <datalist id="nf-cats">${allCategories().map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
    </div>
    <div class="form-row">
      <label>Contenido</label>
      <textarea id="nf-text" style="min-height:180px">${esc(n.text)}</textarea>
    </div>
    <div class="modal-actions">
      ${isNew ? '' : '<button class="btn danger" id="nf-delete">Borrar</button>'}
      <button class="btn" id="nf-save">Guardar</button>
    </div>`,
    (el, close) => {
      $('#nf-save', el).addEventListener('click', () => {
        const title = $('#nf-title', el).value.trim();
        if (!title) return;
        const data = {
          title,
          category: $('#nf-cat', el).value.trim(),
          text: $('#nf-text', el).value,
          updatedAt: todayKey(),
        };
        if (isNew) state.notes.push({ id: uid(), ...data });
        else Object.assign(note, data);
        save();
        close();
        onSaved?.();
      });
      $('#nf-delete', el)?.addEventListener('click', async () => {
        if (await confirmAsk('¿Borrar esta nota?')) {
          state.notes = state.notes.filter((x) => x.id !== note.id);
          save();
          close();
          onSaved?.();
        }
      });
    });
}
