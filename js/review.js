/* ============================================================
   js/review.js — Revisión semanal guiada
   Preguntas paso a paso + resumen de la semana.
   Completarla da bonus de XP a las 4 áreas (premia el hábito
   de reflexionar, sin desbalancear al blob).
   ============================================================ */

import { state, save } from './storage.js';
import { $, esc, uid, todayKey, weekKey } from './ui.js';
import { addXP, AREAS, xpByAreaLastDays } from './evolution.js';

const XP_REVIEW_PER_AREA = 12;

const QUESTIONS = [
  { key: 'worked', icon: '🌟', q: '¿Qué funcionó bien esta semana?', hint: 'Victorias grandes o chiquitas: todo cuenta.' },
  { key: 'failed', icon: '🪨', q: '¿Qué no funcionó o qué obstáculo apareció?', hint: 'Sin culpa: solo datos para ajustar.' },
  { key: 'neglected', icon: '⚖️', q: '¿Qué área descuidaste y por qué?', hint: 'Mirá el radar del dashboard si tenés dudas.', withArea: true },
  { key: 'grateful', icon: '🙏', q: '¿De qué estás agradecido esta semana?', hint: 'Al menos una cosa, la que sea.' },
  { key: 'priority', icon: '🎯', q: '¿Cuál es tu prioridad #1 para la próxima semana?', hint: 'Una sola. Si todo es prioridad, nada lo es.' },
];

export function renderReviewView(el) {
  const week = weekKey();
  const existing = state.reviews.find((r) => r.week === week);

  if (existing) {
    renderSummary(el, existing, true);
    return;
  }

  let step = 0;
  const answers = {};
  let neglectedArea = '';

  const renderStep = () => {
    if (step >= QUESTIONS.length) {
      finishReview(el, answers, neglectedArea, week);
      return;
    }
    const q = QUESTIONS[step];
    el.innerHTML = `
      <h1>🪞 Revisión semanal</h1>
      <p style="color:var(--muted);font-size:0.9rem;margin-bottom:1rem">Semana ${week.split('-W')[1]} · Un ratito para vos. Al final: +${XP_REVIEW_PER_AREA * 4} XP de bonus.</p>
      <div class="card review-step">
        <div class="review-progress">
          ${QUESTIONS.map((_, i) => `<span class="${i < step ? 'done' : ''}"></span>`).join('')}
        </div>
        <h2>${q.icon} ${q.q}</h2>
        <p style="font-size:0.82rem;color:var(--muted);margin-bottom:0.8rem">${q.hint}</p>
        ${q.withArea ? `
          <div class="form-row">
            <select id="rv-area">
              <option value="">Elegí el área (opcional)</option>
              ${AREAS.map((a) => `<option value="${a.key}">${a.emoji} ${a.name}</option>`).join('')}
            </select>
          </div>` : ''}
        <div class="form-row">
          <textarea id="rv-answer" style="min-height:110px" placeholder="Escribí acá...">${esc(answers[q.key] || '')}</textarea>
        </div>
        <div class="modal-actions" style="justify-content:space-between">
          <button class="btn ghost" id="rv-back" ${step === 0 ? 'disabled style="opacity:0.4"' : ''}>← Atrás</button>
          <button class="btn" id="rv-next">${step === QUESTIONS.length - 1 ? 'Ver resumen ✨' : 'Siguiente →'}</button>
        </div>
      </div>`;

    if (q.withArea) $('#rv-area', el).value = neglectedArea;

    $('#rv-next', el).addEventListener('click', () => {
      answers[q.key] = $('#rv-answer', el).value.trim();
      if (q.withArea) neglectedArea = $('#rv-area', el).value;
      step++;
      renderStep();
    });
    $('#rv-back', el).addEventListener('click', () => {
      if (step === 0) return;
      answers[q.key] = $('#rv-answer', el).value.trim();
      step--;
      renderStep();
    });
    $('#rv-answer', el).focus();
  };

  renderStep();
}

function finishReview(el, answers, neglectedArea, week) {
  const review = {
    id: uid(), week, date: todayKey(),
    answers, neglectedArea, done: true,
  };
  state.reviews.push(review);
  save();
  // Bonus parejo a las 4 áreas: reflexionar te acerca al Equilibrio
  AREAS.forEach((a) => addXP(a.key, XP_REVIEW_PER_AREA, 'revisión semanal 🪞'));
  renderSummary(el, review, false);
}

function renderSummary(el, review, alreadyDone) {
  const xpWeek = xpByAreaLastDays(7);
  const totalWeek = Object.values(xpWeek).reduce((a, b) => a + b, 0);
  const habitsDone = countHabitsThisWeek();

  el.innerHTML = `
    <h1>🪞 Revisión semanal</h1>
    ${alreadyDone
      ? `<p style="color:var(--ok);font-weight:600;margin-bottom:1rem">✅ Ya completaste la revisión de esta semana. ¡Nos vemos la próxima!</p>`
      : `<p style="color:var(--ok);font-weight:600;margin-bottom:1rem">🎉 ¡Revisión completada! Tu blob recibió +${XP_REVIEW_PER_AREA * 4} XP repartidos en las 4 áreas.</p>`}

    <div class="card">
      <h2>📊 Tu semana en números</h2>
      <div class="stat-row" style="margin-top:0.6rem">
        <div class="stat-box"><div class="stat-num">${totalWeek}</div><div class="stat-label">XP ganada</div></div>
        <div class="stat-box"><div class="stat-num">${habitsDone}</div><div class="stat-label">Hábitos completados</div></div>
        ${AREAS.map((a) => `<div class="stat-box"><div class="stat-num" style="color:var(${a.cssVar})">${xpWeek[a.key]}</div><div class="stat-label">${a.emoji} ${a.name}</div></div>`).join('')}
      </div>
    </div>

    <div class="card">
      <h2>📝 Tus respuestas</h2>
      ${QUESTIONS.map((q) => `
        <div style="margin-bottom:0.8rem">
          <b style="font-size:0.88rem">${q.icon} ${q.q}</b>
          <p style="font-size:0.88rem;color:var(--muted);white-space:pre-wrap;margin-top:0.2rem">${esc(review.answers[q.key] || '—')}</p>
          ${q.withArea && review.neglectedArea ? `<span class="chip area-${review.neglectedArea}">${AREAS.find((a) => a.key === review.neglectedArea)?.emoji || ''} área señalada</span>` : ''}
        </div>`).join('')}
    </div>

    ${state.reviews.length > 1 ? `
    <div class="card">
      <h2>🗂️ Revisiones anteriores</h2>
      ${[...state.reviews].reverse().slice(1, 6).map((r) => `
        <div style="display:flex;gap:0.6rem;padding:0.4rem 0;border-bottom:1px solid var(--border);font-size:0.86rem">
          <b style="flex-shrink:0">${r.week}</b>
          <span style="color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.answers?.priority || r.answers?.worked || '')}</span>
        </div>`).join('')}
    </div>` : ''}`;
}

function countHabitsThisWeek() {
  let count = 0;
  const d = new Date();
  for (let i = 0; i < 7; i++) {
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    for (const h of state.habits) if (h.history[key]) count++;
    d.setDate(d.getDate() - 1);
  }
  return count;
}
