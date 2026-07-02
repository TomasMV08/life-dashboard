/* ============================================================
   js/character.js — Render del blob por capas SVG
   Compone dinámicamente:
     fondo (accesorio bg) → capas 'back' (auras) → sombra →
     cuerpo + cara (según ánimo) + rasgos 'front' + sombrero →
     capas 'over' (moneda orbitando)
   Reacciona en tiempo real a los eventos del bus (xp, levelup...).
   ============================================================ */

import { state } from './storage.js';
import { bus, todayKey, $ } from './ui.js';
import {
  BODY_COLORS, EQUILIBRIO_GRADIENT, SHADOW, body, CHEEKS,
  EYES, MOUTHS, ZZZ, CELEBRATE_SPARKLES, FACE_BY_MOOD,
} from '../assets/blob/base.js';
import { TRAITS } from '../assets/blob/traits.js';
import { getAccessory } from '../assets/blob/accessories.js';
import { AREAS, areaStage, dominantInfo, daysSinceActivity } from './evolution.js';

/* Contenedores donde hay blobs montados (dashboard, sidebar...) */
const mounts = new Set();
let celebrateUntil = 0; // timestamp: mientras no pase, el ánimo es "celebrando"

/* ---------- Estado de ánimo ---------- */

/**
 * Calcula el ánimo actual:
 * - celebrando: acaba de completar algo (transitorio)
 * - durmiendo: 7+ días sin actividad
 * - cansado: 3+ días sin actividad
 * - feliz: hoy completó todos sus hábitos programados
 * - neutral: el resto
 * El ánimo del diario de hoy lo matiza sutilmente (baja un escalón).
 */
export function computeMood() {
  if (Date.now() < celebrateUntil) return 'celebrando';

  const inactive = daysSinceActivity();
  if (inactive >= 7) return 'durmiendo';
  if (inactive >= 3) return 'cansado';

  const today = todayKey();
  const dow = new Date().getDay();
  const scheduled = state.habits.filter((h) => (h.days || []).includes(dow));
  const doneCount = scheduled.filter((h) => h.history[today]).length;

  let mood = 'neutral';
  if (scheduled.length > 0 && doneCount === scheduled.length) mood = 'feliz';
  else if (doneCount > 0) mood = 'neutral';

  // Influencia sutil del diario: si hoy registré ánimo bajo, el blob lo refleja
  const entry = state.journal.find((j) => j.date === today);
  if (entry) {
    if (entry.mood <= 2 && mood === 'feliz') mood = 'neutral';
    else if (entry.mood <= 2 && mood === 'neutral') mood = 'cansado';
    else if (entry.mood === 5 && mood === 'neutral') mood = 'feliz';
  }
  return mood;
}

/* ---------- Composición del SVG ---------- */

/** Resuelve un rasgo (string u función que recibe colores del cuerpo). */
function traitSVG(trait, colors) {
  return typeof trait.svg === 'function' ? trait.svg(colors) : trait.svg;
}

/**
 * Construye el SVG completo del blob según el estado actual.
 * opts.mini: versión compacta (sin sparkles ni etiquetas).
 */
export function buildBlobSVG(opts = {}) {
  const mood = computeMood();
  const dom = dominantInfo();
  const colors = BODY_COLORS[dom.form] || BODY_COLORS.base;
  const face = FACE_BY_MOOD[mood];

  // Junta los rasgos desbloqueados de TODAS las áreas (se acumulan)
  const back = [], front = [], over = [];
  let headTrait = null; // slot cabeza: gana la prioridad más alta

  for (const area of AREAS) {
    const stage = areaStage(area.key);
    for (let i = 0; i < stage; i++) {
      const t = TRAITS[area.key][i];
      if (!t) continue;
      if (t.slot === 'head') {
        if (!headTrait || (t.priority || 0) > (headTrait.priority || 0)) headTrait = t;
        continue;
      }
      if (t.layer === 'back') back.push(traitSVG(t, colors));
      else if (t.layer === 'over') over.push(traitSVG(t, colors));
      else front.push(traitSVG(t, colors));
    }
  }

  // Accesorios equipados: el sombrero pisa el slot cabeza; el fondo va atrás
  const eq = state.accessories.equipped || {};
  const hatAcc = getAccessory(eq.head);
  const bgAcc = getAccessory(eq.bg);
  const headSVG = hatAcc ? hatAcc.svg : (headTrait ? traitSVG(headTrait, colors) : '');

  // Clases del svg raíz: ánimo + levitación + iridiscencia
  const levitate = dom.form === 'espiritual' || (areaStage('espiritual') >= 3);
  const classes = [
    'blob-svg', `mood-${mood}`,
    levitate ? 'levitate' : '',
    dom.form === 'equilibrio' ? 'has-equilibrio' : '',
  ].filter(Boolean).join(' ');

  const bodyGroupClass = dom.form === 'equilibrio' ? 'blob-body iridescent' : 'blob-body';

  return `
  <svg class="${classes}" viewBox="0 0 240 250" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Tu blob, estado: ${mood}">
    <defs>${EQUILIBRIO_GRADIENT}</defs>
    <g class="blob-float">
      ${bgAcc ? bgAcc.svg : ''}
      ${back.join('')}
      ${SHADOW}
      <g class="${bodyGroupClass}">
        ${body(colors)}
        <g class="blob-eyes">${EYES[face.eyes]}</g>
        ${CHEEKS}
        ${MOUTHS[face.mouth]}
        ${front.join('')}
        ${headSVG}
      </g>
      ${over.join('')}
      ${mood === 'durmiendo' ? ZZZ : ''}
      ${mood === 'celebrando' && !opts.mini ? CELEBRATE_SPARKLES : ''}
    </g>
  </svg>`;
}

/* ---------- Montaje y refresco ---------- */

/** Monta el blob dentro de un contenedor y lo registra para refrescos. */
export function mountBlob(container, opts = {}) {
  container.innerHTML = buildBlobSVG(opts);
  container._blobOpts = opts;
  mounts.add(container);
}

/** Redibuja todos los blobs montados (y limpia contenedores muertos). */
export function refreshBlobs() {
  for (const c of [...mounts]) {
    if (!document.body.contains(c)) { mounts.delete(c); continue; }
    c.innerHTML = buildBlobSVG(c._blobOpts || {});
  }
}

/** Descripción corta del estado actual (para el caption del dashboard). */
export function moodCaption() {
  const captions = {
    feliz: '¡Está feliz! Cumpliste tus hábitos de hoy 💚',
    neutral: 'Tranquilo. Marcá hábitos para animarlo ✨',
    cansado: 'Anda bajoneado... hace días que no lo alimentás con XP 🥺',
    durmiendo: 'Se quedó dormido esperándote... zzz 💤',
    celebrando: '¡ESTÁ FESTEJANDO! 🎉',
  };
  return captions[computeMood()] || '';
}

/* ---------- Reacciones en tiempo real ---------- */

/** Celebración transitoria: cambia el ánimo unos segundos y redibuja. */
export function celebrate(ms = 2600) {
  celebrateUntil = Date.now() + ms;
  refreshBlobs();
  setTimeout(refreshBlobs, ms + 60);
}

/** Saltito puntual sin cambiar el ánimo (marcar un hábito). */
export function jump() {
  for (const c of mounts) {
    const svg = c.querySelector('.blob-svg');
    if (!svg) continue;
    svg.classList.remove('jump');
    // Forzar reinicio de la animación CSS
    void svg.getBoundingClientRect();
    svg.classList.add('jump');
    setTimeout(() => svg.classList.remove('jump'), 950);
  }
}

/** Engancha las reacciones del blob a los eventos del bus. */
export function initCharacter() {
  bus.on('habit-done', () => { jump(); });
  bus.on('xp', ({ amount }) => { if (amount > 0) jump(); });
  bus.on('levelup', () => celebrate(3200));
  bus.on('evolution', () => celebrate(3600));
  bus.on('equilibrium', () => celebrate(4500));
  bus.on('streak-milestone', () => celebrate(3000));
  bus.on('data-changed', () => {
    // Refresco suave: el ánimo puede cambiar al marcar/desmarcar cosas
    clearTimeout(initCharacter._t);
    initCharacter._t = setTimeout(refreshBlobs, 150);
  });

  // Actualiza el chip de nivel del header en cada cambio
  bus.on('data-changed', updateLevelChip);
  updateLevelChip();
}

async function updateLevelChip() {
  const { levelInfo } = await import('./evolution.js');
  const info = levelInfo();
  const chip = $('#level-chip');
  if (!chip) return;
  chip.innerHTML = `
    <span>Nv ${info.level}</span>
    <div class="xp-mini-bar"><div style="width:${info.pct}%"></div></div>
    <span>${info.total} XP</span>`;
}
