/* ============================================================
   js/evolution.js — Motor de XP, niveles y evolución
   - addXP(): la ÚNICA puerta de entrada de XP (todo pasa por acá)
   - Etapas evolutivas por área (0 a 3) según XP de por vida
   - Área dominante vs forma especial "equilibrio"
   - Nivel general del blob y desbloqueo de accesorios
   ============================================================ */

import { state, save } from './storage.js';
import { bus, todayKey, toast } from './ui.js';
import { getStageNames } from '../assets/blob/traits.js';
import { ACCESSORIES } from '../assets/blob/accessories.js';

/* ---------- Metadatos de las 4 áreas ---------- */
export const AREAS = [
  { key: 'espiritual', name: 'Espiritual', emoji: '🧘', cssVar: '--c-espiritual', color: '#a78bfa' },
  { key: 'mental',     name: 'Mental',     emoji: '🧠', cssVar: '--c-mental',     color: '#55b3f3' },
  { key: 'fisica',     name: 'Física',     emoji: '💪', cssVar: '--c-fisica',     color: '#58c98b' },
  { key: 'economica',  name: 'Económica',  emoji: '💰', cssVar: '--c-economica',  color: '#e0b23c' },
];
export const areaByKey = (key) => AREAS.find((a) => a.key === key);

/* ---------- Umbrales de etapa evolutiva por área ---------- */
// Etapa 1 con 100 XP, etapa 2 con 300, etapa 3 con 700
export const STAGE_THRESHOLDS = [100, 300, 700];

/** Etapa evolutiva (0-3) de un área según su XP de por vida. */
export function areaStage(areaKey) {
  const xp = state.xp[areaKey] || 0;
  let stage = 0;
  STAGE_THRESHOLDS.forEach((t, i) => { if (xp >= t) stage = i + 1; });
  return stage;
}

/* ---------- Nivel general ---------- */
// Curva: para el nivel L se necesita 40·L² de XP total.
// 0→lvl1, 40→lvl2, 160→lvl3, 360→lvl4, 640→lvl5...
export function levelInfo() {
  const total = Object.values(state.xp).reduce((a, b) => a + b, 0);
  const level = Math.floor(Math.sqrt(total / 40)) + 1;
  const currentFloor = 40 * (level - 1) ** 2;
  const nextAt = 40 * level ** 2;
  const pct = Math.round(((total - currentFloor) / (nextAt - currentFloor)) * 100);
  return { total, level, nextAt, pct: Math.min(100, Math.max(0, pct)) };
}

/* ---------- Dominancia y equilibrio ---------- */

/**
 * Decide la "forma" del blob:
 * - equilibrio: las 4 áreas con al menos 100 XP y la brecha máx-mín ≤ 30% del máx
 * - si no: el área con más XP (o 'base' si todavía no hay 100 XP en ninguna)
 */
export function dominantInfo() {
  const entries = AREAS.map((a) => [a.key, state.xp[a.key] || 0]);
  const max = Math.max(...entries.map(([, v]) => v));
  const min = Math.min(...entries.map(([, v]) => v));

  const allAwake = entries.every(([, v]) => v >= STAGE_THRESHOLDS[0]);
  const balanced = allAwake && max > 0 && (max - min) <= 0.3 * max;
  if (balanced) return { form: 'equilibrio', balanced: true };

  if (max < STAGE_THRESHOLDS[0]) return { form: 'base', balanced: false };
  const dominant = entries.find(([, v]) => v === max)[0];
  return { form: dominant, balanced: false };
}

/** Qué tan cerca estoy de la forma equilibrio (0-100). */
export function balancePct() {
  const values = AREAS.map((a) => state.xp[a.key] || 0);
  const max = Math.max(...values);
  if (max === 0) return 0;
  const min = Math.min(...values);
  // Componente 1: paridad entre áreas. Componente 2: que todas pasen 100 XP.
  const parity = 1 - (max - min) / max;
  const awake = values.filter((v) => v >= STAGE_THRESHOLDS[0]).length / AREAS.length;
  return Math.round(100 * (0.6 * parity + 0.4 * awake));
}

/* ---------- Pista de próxima evolución ---------- */
export function nextEvolutionHint() {
  // Busca el área más cercana a su próxima etapa
  let best = null;
  for (const a of AREAS) {
    const xp = state.xp[a.key] || 0;
    const stage = areaStage(a.key);
    if (stage >= 3) continue;
    const needed = STAGE_THRESHOLDS[stage] - xp;
    if (!best || needed < best.needed) {
      best = { area: a, needed, nextName: getStageNames(a.key)[stage] };
    }
  }
  if (!best) return '¡Tu blob alcanzó todas las evoluciones! 🏆';
  return `${best.area.emoji} A ${best.area.name} le faltan <b>${best.needed} XP</b> para desbloquear “${best.nextName}”.`;
}

/* ---------- La puerta de entrada del XP ---------- */

/**
 * Suma (o resta) XP a un área. Registra historial, detecta subidas
 * de nivel / etapa / equilibrio y emite eventos para que el blob,
 * los logros y la UI reaccionen al instante.
 */
export function addXP(areaKey, amount, reason = '') {
  if (!state.xp[areaKey] && state.xp[areaKey] !== 0) return;

  const before = {
    level: levelInfo().level,
    stage: areaStage(areaKey),
    form: dominantInfo().form,
  };

  state.xp[areaKey] = Math.max(0, (state.xp[areaKey] || 0) + amount);
  state.xpHistory.push({ date: todayKey(), area: areaKey, amount, reason });
  // El historial no crece infinito: conservamos ~1 año de entradas
  if (state.xpHistory.length > 8000) state.xpHistory.splice(0, state.xpHistory.length - 8000);

  const after = {
    level: levelInfo().level,
    stage: areaStage(areaKey),
    form: dominantInfo().form,
  };

  save();
  bus.emit('xp', { area: areaKey, amount, reason });

  if (amount > 0) {
    const area = areaByKey(areaKey);
    toast(`+${amount} XP ${area.emoji} ${area.name}${reason ? ' · ' + reason : ''}`, 'xp', 2200);
  }

  // ¿Subió el nivel general?
  if (after.level > before.level) {
    bus.emit('levelup', { level: after.level });
    // ¿Desbloqueó accesorios nuevos?
    ACCESSORIES.filter((ac) => ac.unlockLevel > 0 &&
      ac.unlockLevel <= after.level && ac.unlockLevel > before.level)
      .forEach((ac) => bus.emit('accessory-unlocked', ac));
  }
  // ¿Evolucionó el área?
  if (after.stage > before.stage) {
    bus.emit('evolution', { area: areaKey, stage: after.stage });
  }
  // ¿Alcanzó la forma equilibrio por primera vez?
  if (after.form === 'equilibrio' && before.form !== 'equilibrio') {
    bus.emit('equilibrium');
    if (!state.meta.equilibriumSeen) {
      state.meta.equilibriumSeen = true;
      save();
    }
  }
}

/* ---------- Consultas sobre el historial de XP ---------- */

/** XP ganada por área en los últimos N días (para radar y tendencias). */
export function xpByAreaLastDays(days) {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  const result = Object.fromEntries(AREAS.map((a) => [a.key, 0]));
  const cut = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(cutoff.getDate()).padStart(2, '0')}`;
  for (const h of state.xpHistory) {
    if (h.date >= cut && h.amount > 0) result[h.area] += h.amount;
  }
  return result;
}

/** Serie diaria de XP por área para los últimos N días (tendencias). */
export function dailyXPSeries(days) {
  const labels = [];
  const series = Object.fromEntries(AREAS.map((a) => [a.key, []]));
  const byDay = {};
  for (const h of state.xpHistory) {
    if (h.amount <= 0) continue;
    (byDay[h.date] ||= {})[h.area] = (byDay[h.date]?.[h.area] || 0) + h.amount;
  }
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    labels.push(d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }));
    AREAS.forEach((a) => series[a.key].push(byDay[key]?.[a.key] || 0));
  }
  return { labels, series };
}

/** Días desde la última actividad con XP (para el ánimo del blob). */
export function daysSinceActivity() {
  if (state.xpHistory.length === 0) return 0;
  const last = state.xpHistory[state.xpHistory.length - 1].date;
  const [y, m, d] = last.split('-').map(Number);
  const lastDate = new Date(y, m - 1, d, 12);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  return Math.max(0, Math.round((today - lastDate) / 86400000));
}
