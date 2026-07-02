/* ============================================================
   js/gamification.js — Logros, confeti y sonidos
   - Catálogo de logros con condición test(state)
   - Confeti en canvas (sin librerías)
   - Sonidos generados con WebAudio (opcionales, sin archivos)
   ============================================================ */

import { state, save } from './storage.js';
import { bus, toast } from './ui.js';

/* ---------- Catálogo de logros ----------
   Para agregar uno: id único, emoji, nombre, descripción y test(). */
export const ACHIEVEMENTS = [
  { id: 'primer-paso', emoji: '👟', name: 'Primer paso', desc: 'Completaste tu primer hábito',
    test: (s) => s.xpHistory.some((h) => h.reason === 'hábito') },
  { id: 'racha-7', emoji: '🔥', name: 'Semana en llamas', desc: 'Racha de 7 días en un hábito',
    test: (s) => s.meta.bestStreakEver >= 7 },
  { id: 'racha-30', emoji: '🌋', name: 'Imparable', desc: 'Racha de 30 días en un hábito',
    test: (s) => s.meta.bestStreakEver >= 30 },
  { id: 'nivel-5', emoji: '⭐', name: 'Media estrella', desc: 'Blob nivel 5',
    test: (s) => Object.values(s.xp).reduce((a, b) => a + b, 0) >= 40 * 16 },
  { id: 'nivel-10', emoji: '🌟', name: 'Superestrella', desc: 'Blob nivel 10',
    test: (s) => Object.values(s.xp).reduce((a, b) => a + b, 0) >= 40 * 81 },
  { id: 'equilibrista', emoji: '☯️', name: 'Equilibrista', desc: 'Lograste la forma Equilibrio',
    test: (s) => s.meta.equilibriumSeen },
  { id: 'proyecto-hecho', emoji: '🚀', name: 'Lanzado', desc: 'Completaste un proyecto',
    test: (s) => s.projects.some((p) => p.status === 'done') },
  { id: 'meta-cumplida', emoji: '🎯', name: 'Al blanco', desc: 'Cumpliste una meta SMART',
    test: (s) => s.goals.some((g) => g.done) },
  { id: 'escritor', emoji: '✍️', name: 'Alma de escritor', desc: '10 entradas en el diario',
    test: (s) => s.journal.length >= 10 },
  { id: 'pensador', emoji: '💭', name: 'Pensador', desc: '10 reflexiones espirituales',
    test: (s) => s.reflections.length >= 10 },
  { id: 'raton-biblioteca', emoji: '🐭', name: 'Ratón de biblioteca', desc: 'Terminaste una lectura o curso',
    test: (s) => s.readings.some((r) => r.done) },
  { id: 'ahorrista', emoji: '🐷', name: 'Chanchito lleno', desc: 'Completaste una meta de ahorro',
    test: (s) => s.finance.savingsGoals.some((g) => g.done) },
  { id: 'constante', emoji: '📅', name: 'Constancia total', desc: '4 revisiones semanales hechas',
    test: (s) => s.reviews.length >= 4 },
  { id: 'hidratado', emoji: '💧', name: 'Hidratación pro', desc: 'Llegaste a 8 vasos de agua en un día',
    test: (s) => Object.values(s.water).some((v) => v >= 8) },
];

export const isUnlocked = (id) => state.achievements.includes(id);

/** Revisa todos los logros; desbloquea y festeja los nuevos. */
export function checkAchievements() {
  for (const a of ACHIEVEMENTS) {
    if (state.achievements.includes(a.id)) continue;
    let passed = false;
    try { passed = a.test(state); } catch { passed = false; }
    if (passed) {
      state.achievements.push(a.id);
      save();
      toast(`${a.emoji} ¡Logro desbloqueado! <b>${a.name}</b>`, 'achievement', 4200);
      confetti();
      playSound('achievement');
    }
  }
}

/* ---------- Confeti ---------- */
let confettiRunning = false;

export function confetti(count = 130) {
  const canvas = document.getElementById('confetti-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  canvas.width = innerWidth;
  canvas.height = innerHeight;

  const colors = ['#a78bfa', '#55b3f3', '#58c98b', '#e0b23c', '#ff6f9c', '#f6c453'];
  const parts = Array.from({ length: count }, () => ({
    x: Math.random() * canvas.width,
    y: -20 - Math.random() * canvas.height * 0.3,
    w: 6 + Math.random() * 6,
    h: 8 + Math.random() * 8,
    color: colors[(Math.random() * colors.length) | 0],
    vy: 2.2 + Math.random() * 3.4,
    vx: -1.6 + Math.random() * 3.2,
    rot: Math.random() * Math.PI,
    vr: -0.12 + Math.random() * 0.24,
  }));

  const started = Date.now();
  confettiRunning = true;

  (function frame() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = false;
    for (const p of parts) {
      p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      if (p.y < canvas.height + 30) alive = true;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    if (alive && Date.now() - started < 4500) requestAnimationFrame(frame);
    else { ctx.clearRect(0, 0, canvas.width, canvas.height); confettiRunning = false; }
  })();
}

/* ---------- Sonidos (WebAudio, sin archivos) ---------- */
let audioCtx = null;

const TUNES = {
  // Frecuencias en Hz, una nota cada ~90ms
  check:       [660, 880],
  achievement: [523, 659, 784, 1047],
  levelup:     [392, 523, 659, 784, 1047],
  evolution:   [523, 587, 659, 784, 880, 1047],
};

export function playSound(name) {
  if (!state?.settings?.sound) return;
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    const notes = TUNES[name] || TUNES.check;
    const t0 = audioCtx.currentTime;
    notes.forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t = t0 + i * 0.09;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  } catch { /* sin audio disponible, no pasa nada */ }
}

/* ---------- Enganche de eventos ---------- */
export function initGamification() {
  bus.on('habit-done', () => playSound('check'));
  bus.on('levelup', ({ level }) => {
    confetti();
    playSound('levelup');
    toast(`🎉 ¡Tu blob subió al <b>nivel ${level}</b>!`, 'achievement', 4500);
  });
  bus.on('evolution', ({ area, stage }) => {
    confetti(180);
    playSound('evolution');
    toast(`🧬 ¡Evolución! Nueva etapa <b>${stage}</b> desbloqueada en ${area}.`, 'achievement', 4500);
  });
  bus.on('equilibrium', () => {
    confetti(240);
    playSound('evolution');
    toast(`✨☯️ ¡FORMA EQUILIBRIO ALCANZADA! Tus 4 áreas están en armonía.`, 'achievement', 6000);
  });
  bus.on('accessory-unlocked', (ac) => {
    toast(`${ac.emoji} ¡Accesorio desbloqueado: <b>${ac.name}</b>! Equipalo en Logros.`, 'achievement', 5000);
  });
  bus.on('streak-milestone', ({ habit, streak }) => {
    confetti(160);
    playSound('levelup');
    toast(`🔥 ¡Racha de <b>${streak} días</b> en “${habit}”!`, 'achievement', 4500);
  });
  // Después de cada cambio de datos, revisar si cayó un logro nuevo
  bus.on('data-changed', () => {
    clearTimeout(initGamification._t);
    initGamification._t = setTimeout(checkAchievements, 300);
  });
}
