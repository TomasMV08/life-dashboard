/* ============================================================
   js/charts.js — Todos los gráficos (Chart.js vía CDN)
   Si Chart.js no cargó (sin internet y sin copia local),
   se muestra un aviso en lugar de romper la app.
   ============================================================ */

import { state } from './storage.js';
import { AREAS, xpByAreaLastDays, dailyXPSeries, balancePct } from './evolution.js';

/* Registro de instancias para destruirlas antes de redibujar
   (Chart.js explota si se crean dos veces sobre el mismo canvas). */
const instances = new Map();

function chartReady(canvas) {
  if (typeof window.Chart !== 'undefined') return true;
  if (canvas?.parentElement) {
    canvas.parentElement.innerHTML =
      '<p class="empty-note">📉 Los gráficos necesitan Chart.js (revisá tu conexión o descargalo local, ver README).</p>';
  }
  return false;
}

function mount(canvas, config) {
  if (!canvas || !chartReady(canvas)) return;
  instances.get(canvas)?.destroy();
  instances.set(canvas, new window.Chart(canvas, config));
}

/** Colores de texto/grilla según el tema actual. */
function themeColors() {
  const styles = getComputedStyle(document.documentElement);
  return {
    text: styles.getPropertyValue('--muted').trim() || '#888',
    grid: styles.getPropertyValue('--border').trim() || '#ddd',
  };
}

/* ---------- Radar de balance (dashboard) ---------- */

export function renderRadarChart(canvas) {
  const xp30 = xpByAreaLastDays(30);
  const t = themeColors();
  mount(canvas, {
    type: 'radar',
    data: {
      labels: AREAS.map((a) => `${a.emoji} ${a.name}`),
      datasets: [{
        label: 'XP últimos 30 días',
        data: AREAS.map((a) => xp30[a.key]),
        backgroundColor: 'rgba(124, 108, 240, 0.18)',
        borderColor: '#7c6cf0',
        borderWidth: 2,
        pointBackgroundColor: AREAS.map((a) => a.color),
        pointRadius: 5,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        r: {
          beginAtZero: true,
          suggestedMax: 50,
          ticks: { display: false },
          grid: { color: t.grid },
          angleLines: { color: t.grid },
          pointLabels: { color: t.text, font: { size: 12 } },
        },
      },
    },
  });
}

/* ---------- Tendencia 30/90 días por área ---------- */

export function renderTrendChart(canvas, days = 30) {
  const { labels, series } = dailyXPSeries(days);
  const t = themeColors();
  mount(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: AREAS.map((a) => ({
        label: a.name,
        data: series[a.key],
        borderColor: a.color,
        backgroundColor: a.color + '22',
        tension: 0.35,
        fill: false,
        pointRadius: days > 30 ? 0 : 2,
        borderWidth: 2,
      })),
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { labels: { color: t.text, boxWidth: 12 } } },
      scales: {
        x: { ticks: { color: t.text, maxTicksLimit: 10 }, grid: { display: false } },
        y: { beginAtZero: true, ticks: { color: t.text, precision: 0 }, grid: { color: t.grid } },
      },
    },
  });
}

/* ---------- Patrimonio neto (finanzas) ---------- */

export function renderNetworthChart(canvas) {
  const entries = [...state.finance.networth].sort((a, b) => a.date.localeCompare(b.date));
  const t = themeColors();
  if (!entries.length) {
    if (canvas?.parentElement) canvas.parentElement.innerHTML = '<p class="empty-note">Agregá tu primer registro de patrimonio para ver la evolución 📈</p>';
    return;
  }
  mount(canvas, {
    type: 'line',
    data: {
      labels: entries.map((e) => e.date),
      datasets: [{
        label: 'Patrimonio neto',
        data: entries.map((e) => e.assets - e.debts),
        borderColor: '#e0b23c',
        backgroundColor: 'rgba(224, 178, 60, 0.15)',
        tension: 0.3,
        fill: true,
        borderWidth: 2.5,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: t.text, maxTicksLimit: 8 }, grid: { display: false } },
        y: { ticks: { color: t.text }, grid: { color: t.grid } },
      },
    },
  });
}

/* ---------- Peso corporal (física) ---------- */

export function renderBodyChart(canvas) {
  const entries = [...state.bodyMetrics].sort((a, b) => a.date.localeCompare(b.date));
  const t = themeColors();
  if (!entries.length) {
    if (canvas?.parentElement) canvas.parentElement.innerHTML = '<p class="empty-note">Registrá tu peso para ver la curva de evolución ⚖️</p>';
    return;
  }
  mount(canvas, {
    type: 'line',
    data: {
      labels: entries.map((e) => e.date),
      datasets: [{
        label: 'Peso (kg)',
        data: entries.map((e) => e.weight),
        borderColor: '#58c98b',
        backgroundColor: 'rgba(88, 201, 139, 0.15)',
        tension: 0.3,
        fill: true,
        borderWidth: 2.5,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: t.text, maxTicksLimit: 8 }, grid: { display: false } },
        y: { ticks: { color: t.text }, grid: { color: t.grid } },
      },
    },
  });
}
