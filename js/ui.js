/* ============================================================
   js/ui.js — Helpers de DOM, bus de eventos, toasts y modales
   ============================================================ */

/* ---------- Bus de eventos ----------
   Los módulos se comunican emitiendo eventos:
   bus.emit('xp', {area, amount}) → character.js reacciona, etc. */
export const bus = {
  _handlers: {},
  on(event, fn) {
    (this._handlers[event] ||= []).push(fn);
  },
  emit(event, data) {
    (this._handlers[event] || []).forEach((fn) => {
      try { fn(data); } catch (e) { console.error(`Error en handler de "${event}":`, e); }
    });
  },
};

/* ---------- Selectores cortos ---------- */
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* ---------- Utilidades varias ---------- */

/** Id único corto para entidades nuevas. */
export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/** Escapa texto del usuario antes de meterlo en HTML. */
export function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

/** Clave de fecha local yyyy-mm-dd (no usa UTC para evitar corrimientos). */
export function dateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
export const todayKey = () => dateKey(new Date());

/** Parsea una clave yyyy-mm-dd a Date local (mediodía, evita saltos DST). */
export function keyToDate(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

/** Formatea 'yyyy-mm-dd' → '2 jul 2026'. */
export function fmtDate(key) {
  if (!key) return '';
  return keyToDate(key).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Días de diferencia entre dos claves de fecha (b - a). */
export function daysBetween(aKey, bKey) {
  return Math.round((keyToDate(bKey) - keyToDate(aKey)) / 86400000);
}

/** Clave de semana ISO, ej '2026-W27' (para la revisión semanal). */
export function weekKey(d = new Date()) {
  const date = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  // Jueves de la misma semana define el año ISO
  date.setDate(date.getDate() + 3 - ((date.getDay() + 6) % 7));
  const week1 = new Date(date.getFullYear(), 0, 4);
  const week = 1 + Math.round(((date - week1) / 86400000 - 3 + ((week1.getDay() + 6) % 7)) / 7);
  return `${date.getFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** Formatea números como moneda (ajustá la moneda acá si querés). */
export function fmtMoney(n) {
  return (n ?? 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
}

/* ---------- Toasts ---------- */
export function toast(msg, type = '', ms = 3200) {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = msg;
  $('#toast-container').appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 350);
  }, ms);
}

/* ---------- Modales ---------- */

/**
 * Abre un modal. bodyHTML es el contenido; onMount recibe el elemento
 * del modal para enganchar eventos. Devuelve { close }.
 */
export function modal(title, bodyHTML, onMount) {
  const root = $('#modal-root');
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal" role="dialog" aria-label="${esc(title)}">
      <div class="modal-head">
        <h2>${title}</h2>
        <button class="icon-btn modal-close" aria-label="Cerrar">✕</button>
      </div>
      <div class="modal-body">${bodyHTML}</div>
    </div>`;
  root.appendChild(backdrop);

  const close = () => backdrop.remove();
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  $('.modal-close', backdrop).addEventListener('click', close);
  document.addEventListener('keydown', function escHandler(e) {
    if (e.key === 'Escape') { close(); document.removeEventListener('keydown', escHandler); }
  });

  if (onMount) onMount($('.modal', backdrop), close);
  return { close, el: $('.modal', backdrop) };
}

/** Confirmación simple. Devuelve Promise<boolean>. */
export function confirmAsk(msg, okLabel = 'Sí, seguro') {
  return new Promise((resolve) => {
    modal('¿Confirmás?', `
      <p style="margin-bottom:0.5rem">${msg}</p>
      <div class="modal-actions">
        <button class="btn ghost" data-act="no">Cancelar</button>
        <button class="btn danger" data-act="yes">${okLabel}</button>
      </div>`,
      (el, close) => {
        $('[data-act="yes"]', el).onclick = () => { close(); resolve(true); };
        $('[data-act="no"]', el).onclick = () => { close(); resolve(false); };
      });
  });
}
