/* ============================================================
   assets/blob/base.js — Piezas base del blob (SVG por capas)
   Sistema de coordenadas: viewBox 0 0 240 250.
   El cuerpo está centrado en x=120, cara alrededor de y=128.
   Cada pieza es un string SVG que character.js compone.
   ============================================================ */

/** Paletas de cuerpo según área dominante (o base/equilibrio). */
export const BODY_COLORS = {
  base:       { fill: '#8fe3c9', stroke: '#5cbfa0' },
  espiritual: { fill: '#b794f6', stroke: '#8e6fd8' },
  mental:     { fill: '#7cc4f8', stroke: '#549ad1' },
  fisica:     { fill: '#7ed491', stroke: '#54ab6b' },
  economica:  { fill: '#f2c14e', stroke: '#c79a2d' },
  equilibrio: { fill: 'url(#gradEquilibrio)', stroke: '#b8a6e0' },
};

/** Gradiente para la forma especial "equilibrio" (se inyecta en <defs>). */
export const EQUILIBRIO_GRADIENT = `
  <linearGradient id="gradEquilibrio" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%"  stop-color="#b794f6"/>
    <stop offset="35%" stop-color="#7cc4f8"/>
    <stop offset="70%" stop-color="#7ed491"/>
    <stop offset="100%" stop-color="#f2c14e"/>
  </linearGradient>`;

/** Sombra en el piso (fuera del grupo animado para que no "salte"). */
export const SHADOW = `<ellipse cx="120" cy="212" rx="58" ry="9" fill="#26263a" opacity="0.10"/>`;

/** Cuerpo: forma orgánica redondita + brillo superior. */
export function body({ fill, stroke }) {
  return `
    <path d="M 120 62 C 163 61 194 90 195 130 C 196 168 163 196 120 196
             C 77 196 44 168 45 130 C 46 90 77 63 120 62 Z"
          fill="${fill}" stroke="${stroke}" stroke-width="3"/>
    <ellipse cx="96" cy="93" rx="26" ry="13" fill="#ffffff" opacity="0.38"
             transform="rotate(-16 96 93)"/>`;
}

/** Mejillas rosadas (siempre presentes, es parte del encanto). */
export const CHEEKS = `
  <ellipse cx="71" cy="150" rx="11" ry="6.5" fill="#ff9db5" opacity="0.8"/>
  <ellipse cx="169" cy="150" rx="11" ry="6.5" fill="#ff9db5" opacity="0.8"/>`;

/* ------------------------------------------------------------
   OJOS por estado de ánimo.
   Se envuelven en <g class="blob-eyes"> para animar el parpadeo.
   ------------------------------------------------------------ */
export const EYES = {
  // Ojos grandes normales con doble brillo kawaii
  normal: `
    <circle cx="95" cy="126" r="11" fill="#2d2a33"/>
    <circle cx="145" cy="126" r="11" fill="#2d2a33"/>
    <circle cx="91" cy="122" r="4" fill="#ffffff"/>
    <circle cx="141" cy="122" r="4" fill="#ffffff"/>
    <circle cx="98.5" cy="130" r="1.8" fill="#ffffff" opacity="0.85"/>
    <circle cx="148.5" cy="130" r="1.8" fill="#ffffff" opacity="0.85"/>`,
  // Entrecerrados, cansado
  tired: `
    <path d="M 85 126 Q 95 132 105 126" stroke="#2d2a33" stroke-width="4.5" fill="none" stroke-linecap="round"/>
    <path d="M 135 126 Q 145 132 155 126" stroke="#2d2a33" stroke-width="4.5" fill="none" stroke-linecap="round"/>`,
  // Cerrados, durmiendo
  closed: `
    <path d="M 86 126 Q 95 133 104 126" stroke="#2d2a33" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M 136 126 Q 145 133 154 126" stroke="#2d2a33" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  // "> <" celebrando
  excited: `
    <path d="M 86 118 L 101 126 L 86 134" stroke="#2d2a33" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M 154 118 L 139 126 L 154 134" stroke="#2d2a33" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
};

/* ------------------------------------------------------------
   BOCAS por estado de ánimo.
   ------------------------------------------------------------ */
export const MOUTHS = {
  // Sonrisa abierta feliz con lengüita
  happy: `
    <path d="M 105 148 A 15 13 0 0 0 135 148 Z" fill="#66404e"/>
    <ellipse cx="120" cy="155" rx="6.5" ry="3.5" fill="#ff9db5"/>`,
  // Sonrisa chica tranquila
  neutral: `
    <path d="M 110 150 Q 120 158 130 150" stroke="#2d2a33" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  // Ondulada, bajón
  sad: `
    <path d="M 108 154 Q 114 149 120 154 Q 126 159 132 154" stroke="#2d2a33" stroke-width="3.5" fill="none" stroke-linecap="round"/>`,
  // Boquita "o" durmiendo
  sleepy: `
    <circle cx="120" cy="153" r="4" fill="#66404e"/>`,
  // Bien abierta celebrando
  cheer: `
    <path d="M 102 146 A 18 16 0 0 0 138 146 Z" fill="#66404e"/>
    <ellipse cx="120" cy="156" rx="8" ry="4.5" fill="#ff9db5"/>`,
};

/** Zzz flotantes para el estado durmiendo. */
export const ZZZ = `
  <g class="zzz" font-family="system-ui, sans-serif" font-weight="800" fill="#8a88a0">
    <text x="168" y="86" font-size="16">z</text>
    <text x="180" y="72" font-size="13">z</text>
    <text x="190" y="60" font-size="10">z</text>
  </g>`;

/** Sparkles de celebración (se agregan al celebrar). */
export const CELEBRATE_SPARKLES = `
  <g fill="#f6c453">
    <path class="sparkle" d="M 42 84 L 45 92 L 53 95 L 45 98 L 42 106 L 39 98 L 31 95 L 39 92 Z"/>
    <path class="sparkle" d="M 196 74 L 198.5 80.5 L 205 83 L 198.5 85.5 L 196 92 L 193.5 85.5 L 187 83 L 193.5 80.5 Z"/>
    <path class="sparkle" d="M 206 150 L 208 155 L 213 157 L 208 159 L 206 164 L 204 159 L 199 157 L 204 155 Z"/>
  </g>`;

/** Mapa ánimo → piezas de cara (character.js lo usa). */
export const FACE_BY_MOOD = {
  feliz:      { eyes: 'normal',  mouth: 'happy' },
  neutral:    { eyes: 'normal',  mouth: 'neutral' },
  cansado:    { eyes: 'tired',   mouth: 'sad' },
  durmiendo:  { eyes: 'closed',  mouth: 'sleepy' },
  celebrando: { eyes: 'excited', mouth: 'cheer' },
};
