/* ============================================================
   js/storage.js — Persistencia local
   IndexedDB como almacenamiento principal, con fallback
   automático a localStorage si IndexedDB falla.
   Todo el estado vive en UN objeto (state) que se exporta como
   binding vivo: los módulos lo importan y mutan, y llaman save().
   ============================================================ */

import { bus, todayKey, uid } from './ui.js';

const DB_NAME = 'vida-dashboard';
const STORE = 'kv';
const KEY = 'state';
const LS_KEY = 'vida-dashboard-state';

/** Estado global de la app (se asigna en initStorage). */
export let state = null;

let useLocalStorage = false;
let saveTimer = null;

/* ---------- Estado por defecto ---------- */
function defaultState() {
  return {
    version: 1,
    settings: {
      theme: 'light',
      sound: false,
      pinHash: null,          // hash SHA-256 del PIN (null = sin PIN)
      userName: '',
      notifyEnabled: false,
      notifyTime: '20:00',    // hora del recordatorio diario
      googleClientId: '',     // FASE 2: Client ID de OAuth (Ajustes → Google)
      googleAutoBackup: true, // FASE 2: subir backup a Drive tras cada cambio
    },
    // FASE 2: cuenta de Google conectada (email vacío = sin conectar)
    google: { email: '', name: '' },
    // XP acumulada de por vida, por área (define etapas evolutivas)
    xp: { espiritual: 0, mental: 0, fisica: 0, economica: 0 },
    // Historial de XP: alimenta radar, tendencias y estado de ánimo
    xpHistory: [],            // {date, area, amount, reason}
    habits: [],               // {id, name, area, icon, goalId, days:[0-6], history:{fecha:true}, createdAt}
    goals: [],                // metas SMART {id, title, area, why, measure, deadline, done}
    projects: [],             // {id, title, area, status, goalId, deadline, milestones:[{id,title,done}], createdAt}
    journal: [],              // {id, date, mood(1-5), tags:[], text}
    notes: [],                // {id, title, category, text, updatedAt}
    reflections: [],          // espiritual: {id, date, text}
    learnings: [],            // mental: {id, date, text}
    readings: [],             // mental: {id, title, kind, total, progress, done}
    workouts: [],             // física: {id, date, type, minutes, notes}
    sleep: {},                // física: {fecha: horas}
    water: {},                // física: {fecha: vasos}
    bodyMetrics: [],          // física: {id, date, weight, note}
    finance: {
      categories: [           // presupuesto mensual por categoría
        { id: 'cat-comida', name: 'Comida', limit: 0 },
        { id: 'cat-transporte', name: 'Transporte', limit: 0 },
        { id: 'cat-ocio', name: 'Ocio', limit: 0 },
        { id: 'cat-otros', name: 'Otros', limit: 0 },
      ],
      transactions: [],       // {id, date, type:'in'|'out', amount, categoryId, note}
      savingsGoals: [],       // {id, name, target, saved, done}
      networth: [],           // {id, date, assets, debts}
    },
    reviews: [],              // {id, week, date, answers:{}, done}
    achievements: [],         // ids de logros desbloqueados
    accessories: { equipped: { head: null, bg: null } },
    meta: { createdAt: todayKey(), equilibriumSeen: false },
  };
}

/** Datos de ejemplo para que la app no arranque vacía. */
function seed(st) {
  const mk = (name, area, icon) => ({
    id: uid(), name, area, icon, goalId: null,
    days: [0, 1, 2, 3, 4, 5, 6], history: {}, createdAt: todayKey(),
  });
  st.habits = [
    mk('Meditar 10 minutos', 'espiritual', '🧘'),
    mk('Escribir 3 gratitudes', 'espiritual', '🙏'),
    mk('Estudiar 30 minutos', 'mental', '📚'),
    mk('Entrenar o caminar', 'fisica', '🏃'),
    mk('Registrar mis gastos', 'economica', '🧾'),
  ];
  st.notes = [{
    id: uid(), title: '¡Bienvenido a tu centro de vida! 🌱', category: 'General',
    text: 'Este es tu espacio. Ideas para empezar:\n\n• Marcá tus hábitos de hoy en el inicio y mirá cómo reacciona tu blob.\n• Creá una meta SMART y colgale hábitos y proyectos.\n• El blob evoluciona según el área donde más XP acumules... pero la forma más deseada (Equilibrio ✨) aparece cuando las 4 áreas están parejas.\n\nPodés editar o borrar esta nota cuando quieras.',
    updatedAt: todayKey(),
  }];
}

/* ---------- IndexedDB (con promesas) ---------- */
function openDB() {
  return new Promise((resolve, reject) => {
    const rq = indexedDB.open(DB_NAME, 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore(STORE);
    rq.onsuccess = () => resolve(rq.result);
    rq.onerror = () => reject(rq.error);
  });
}
async function idbGet(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const rq = db.transaction(STORE).objectStore(STORE).get(key);
    rq.onsuccess = () => resolve(rq.result);
    rq.onerror = () => reject(rq.error);
  });
}
async function idbSet(key, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/* ---------- Carga inicial ---------- */

/** Mezcla lo guardado sobre los defaults (tolera versiones viejas). */
function mergeWithDefaults(saved) {
  const base = defaultState();
  if (!saved) return base;
  const merged = { ...base, ...saved };
  merged.settings = { ...base.settings, ...(saved.settings || {}) };
  merged.google = { ...base.google, ...(saved.google || {}) };
  merged.xp = { ...base.xp, ...(saved.xp || {}) };
  merged.finance = { ...base.finance, ...(saved.finance || {}) };
  merged.accessories = { ...base.accessories, ...(saved.accessories || {}) };
  merged.meta = { ...base.meta, ...(saved.meta || {}) };
  return merged;
}

export async function initStorage() {
  let saved = null;
  try {
    saved = await idbGet(KEY);
  } catch (e) {
    // IndexedDB no disponible (modo privado, etc.) → localStorage
    console.warn('IndexedDB falló, usando localStorage:', e);
    useLocalStorage = true;
    try { saved = JSON.parse(localStorage.getItem(LS_KEY)); } catch { saved = null; }
  }
  const isNew = !saved;
  state = mergeWithDefaults(saved);
  if (isNew) seed(state);
  await persist();
  return state;
}

/* ---------- Guardado ---------- */
async function persist() {
  // structuredClone limpia cualquier referencia rara antes de guardar
  const snapshot = JSON.parse(JSON.stringify(state));
  if (useLocalStorage) {
    localStorage.setItem(LS_KEY, JSON.stringify(snapshot));
  } else {
    try { await idbSet(KEY, snapshot); }
    catch (e) {
      console.warn('Fallo al guardar en IndexedDB, paso a localStorage:', e);
      useLocalStorage = true;
      localStorage.setItem(LS_KEY, JSON.stringify(snapshot));
    }
  }
}

/** Guardado con debounce: llamalo tranquilo después de cada cambio. */
export function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(persist, 250);
  bus.emit('data-changed');
}

/* ---------- Export / Import ---------- */

export function exportJSON() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `vida-backup-${todayKey()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Importa un backup. Devuelve true si fue válido. */
export async function importJSON(text) {
  let data;
  try { data = JSON.parse(text); } catch { return false; }
  if (!data || typeof data !== 'object' || !data.xp || !data.settings) return false;
  state = mergeWithDefaults(data);
  await persist();
  return true;
}

/** Borra todo y arranca de cero (usado desde Ajustes). */
export async function resetAll() {
  state = defaultState();
  seed(state);
  await persist();
}
